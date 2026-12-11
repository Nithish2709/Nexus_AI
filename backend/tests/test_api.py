import io
import json
from typing import AsyncIterator, List

from fastapi.testclient import TestClient
from PIL import Image

from backend.config import Settings
from backend.main import create_app
from backend.providers.base import BaseProvider, ChatMessage, ProviderError, StreamChunk


class MockSuccessProvider(BaseProvider):
    def __init__(self, name: str, reply_prefix: str, capture_histories: list | None = None):
        self.name = name
        self.reply_prefix = reply_prefix
        self.capture_histories = capture_histories if capture_histories is not None else []

    def is_configured(self) -> bool:
        return True

    async def stream_chat(
        self,
        messages: List[ChatMessage],
        model: str,
        system_prompt: str,
        temperature: float = 0.4,
    ) -> AsyncIterator[StreamChunk]:
        self.capture_histories.append((model, [(m.role, m.content, len(m.images)) for m in messages]))
        text = (
            f"{self.reply_prefix}: {messages[-1].content}\n\n"
            'FOLLOWUPS: ["Tell me more?", "Compare options?"]'
        )
        for token in text.split(" "):
            yield StreamChunk(token=token + " ")
        yield StreamChunk(done=True)


class MockFailingProvider(BaseProvider):
    def __init__(self, name: str, status_code: int = 429):
        self.name = name
        self.status_code = status_code

    def is_configured(self) -> bool:
        return True

    async def stream_chat(
        self,
        messages: List[ChatMessage],
        model: str,
        system_prompt: str,
        temperature: float = 0.4,
    ) -> AsyncIterator[StreamChunk]:
        raise ProviderError("Simulated rate limit", provider=self.name, status_code=self.status_code)
        yield StreamChunk()  # pragma: no cover


def parse_sse(raw_text: str) -> list:
    events = []
    for block in raw_text.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = "message"
        data_line = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                data_line = line[5:].strip()
        if data_line:
            events.append((event_name, json.loads(data_line)))
    return events


def make_test_app(tmp_path):
    settings = Settings(
        _env_file=None,
        DATABASE_URL="",
        DATABASE_PATH=str(tmp_path / "test.db"),
        UPLOAD_DIR=str(tmp_path / "uploads"),
        MAX_UPLOAD_MB=5,
        GEMINI_API_KEY="test-gemini",
        GROQ_API_KEY="test-groq",
        OPENROUTER_API_KEY="test-openrouter",
    )
    return create_app(settings)


def make_png_bytes(size=(16, 16)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color=(20, 140, 160)).save(buf, format="PNG")
    return buf.getvalue()


def test_health_and_agents(tmp_path):
    app = make_test_app(tmp_path)
    client = TestClient(app)

    health = client.get("/api/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "ok"
    assert body["providers"]["groq"]["configured"] is True
    assert body["database"]["backend"] == "sqlite"
    assert body["database"]["connected"] is True

    agents_res = client.get("/api/agents")
    assert agents_res.status_code == 200
    agent_ids = [a["id"] for a in agents_res.json()["agents"]]
    assert set(agent_ids) == {"general", "coder", "researcher", "vision"}

    root_res = client.get("/")
    assert root_res.status_code == 200
    assert "Nexus AI" in root_res.text


def test_conversations_crud_and_persistence(tmp_path):
    app = make_test_app(tmp_path)
    client = TestClient(app)

    created = client.post("/api/conversations", json={"title": "Initial", "active_agent_id": "coder"})
    assert created.status_code == 201
    conv_id = created.json()["conversation"]["id"]

    renamed = client.patch(f"/api/conversations/{conv_id}", json={"title": "Renamed Thread"})
    assert renamed.status_code == 200
    assert renamed.json()["conversation"]["title"] == "Renamed Thread"

    listed = client.get("/api/conversations")
    assert len(listed.json()["conversations"]) == 1
    assert listed.json()["conversations"][0]["title"] == "Renamed Thread"

    deleted = client.delete(f"/api/conversations/{conv_id}")
    assert deleted.status_code == 200
    assert client.get(f"/api/conversations/{conv_id}").status_code == 404


def test_agent_history_isolation_and_fallback(tmp_path):
    app = make_test_app(tmp_path)
    captured_openrouter = []

    # General primary is groq (make it fail -> should fall back to openrouter)
    app.state.container.providers["groq"] = MockFailingProvider("groq", status_code=429)
    app.state.container.providers["openrouter"] = MockSuccessProvider(
        "openrouter", "OpenRouterReply", capture_histories=captured_openrouter
    )
    app.state.container.providers["gemini"] = MockSuccessProvider("gemini", "GeminiReply")

    client = TestClient(app)

    # 1. Chat with general agent
    res1 = client.post(
        "/api/chat/stream",
        json={"agent_id": "general", "message": "Hello General"},
    )
    assert res1.status_code == 200
    events1 = parse_sse(res1.text)
    meta1 = next(data for ev, data in events1 if ev == "meta" and data.get("provider") == "openrouter")
    assert meta1["fallback_used"] is True
    done1 = next(data for ev, data in events1 if ev == "done")
    conv_id = done1["conversation"]["id"]
    assert done1["conversation"]["title"] == "Hello General"
    assert done1["message"]["metadata"]["followups"] == ["Tell me more?", "Compare options?"]

    # 2. Switch to coder agent in same thread: coder should NOT receive General's history
    res2 = client.post(
        "/api/chat/stream",
        json={"conversation_id": conv_id, "agent_id": "coder", "message": "Write binary search"},
    )
    assert res2.status_code == 200
    # Verify history sent to coder only had 1 user message
    _, coder_history = captured_openrouter[-1]
    assert len(coder_history) == 1
    assert coder_history[0][1] == "Write binary search"

    # 3. Verify GET /api/conversations/{id}?agent_id=general only shows general messages
    gen_hist = client.get(f"/api/conversations/{conv_id}", params={"agent_id": "general"}).json()
    assert len(gen_hist["messages"]) == 2
    assert all(m["agent_id"] == "general" for m in gen_hist["messages"])


def test_upload_validation_and_vision_chat(tmp_path):
    app = make_test_app(tmp_path)
    captured_gemini = []
    app.state.container.providers["gemini"] = MockSuccessProvider(
        "gemini", "VisionSaw", capture_histories=captured_gemini
    )
    client = TestClient(app)

    # Reject invalid MIME / non-image
    bad_file = client.post(
        "/api/upload",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert bad_file.status_code == 400

    # Reject > 5 MB upload
    oversized = b"0" * (5 * 1024 * 1024 + 10)
    too_big = client.post(
        "/api/upload",
        files={"file": ("big.png", oversized, "image/png")},
    )
    assert too_big.status_code == 413

    # Valid PNG upload
    png_bytes = make_png_bytes()
    good = client.post(
        "/api/upload",
        files={"file": ("diagram.png", png_bytes, "image/png")},
    )
    assert good.status_code == 200
    image_id = good.json()["image_id"]

    # Retrieve image
    fetched = client.get(f"/api/upload/{image_id}")
    assert fetched.status_code == 200
    assert fetched.headers["content-type"] == "image/png"

    # Send to Vision Analyst
    vision_res = client.post(
        "/api/chat/stream",
        json={"agent_id": "vision", "message": "What color is this?", "image_ids": [image_id]},
    )
    assert vision_res.status_code == 200
    _, vision_history = captured_gemini[-1]
    assert vision_history[0][2] == 1  # 1 image attached


def test_transcribe_and_compare_mode(tmp_path):
    app = make_test_app(tmp_path)

    async def fake_transcribe(audio_bytes: bytes, filename: str, model=None) -> str:
        assert len(audio_bytes) > 0
        return "Compare React and Vue"

    app.state.container.stt_service.groq.transcribe_audio = fake_transcribe
    app.state.container.providers["groq"] = MockSuccessProvider("groq", "GroqAgent")
    app.state.container.providers["openrouter"] = MockSuccessProvider("openrouter", "OpenRouterAgent")

    client = TestClient(app)

    stt_res = client.post(
        "/api/transcribe",
        files={"file": ("voice.webm", b"fake-audio-bytes", "audio/webm")},
    )
    assert stt_res.status_code == 200
    assert stt_res.json()["text"] == "Compare React and Vue"

    cmp_res = client.post(
        "/api/chat/compare",
        json={"agent_ids": ["general", "researcher"], "message": "Compare React and Vue"},
    )
    assert cmp_res.status_code == 200
    events = parse_sse(cmp_res.text)
    agent_dones = {data["agent_id"] for ev, data in events if ev == "agent_done"}
    assert agent_dones == {"general", "researcher"}


def test_postgres_database_adapter(monkeypatch):
    from backend.db import database as db_mod

    executed_queries = []

    class FakeCursor:
        def __init__(self, rowcount=1):
            self.rowcount = rowcount

        def fetchone(self):
            return {"ok": 1}

        def fetchall(self):
            return []

    class FakePGConn:
        def execute(self, sql, params=()):
            executed_queries.append((sql, params))
            return FakeCursor()

        def commit(self):
            pass

        def rollback(self):
            pass

        def close(self):
            pass

    class FakePsycopg:
        @staticmethod
        def connect(dsn, row_factory=None):
            assert dsn.startswith("postgresql://")
            return FakePGConn()

    monkeypatch.setattr(db_mod, "psycopg", FakePsycopg)
    monkeypatch.setattr(db_mod, "dict_row", object())

    pg_db = db_mod.Database(database_url="postgres://user:pass@localhost:5432/nexus_ai")
    assert pg_db.is_postgres is True
    assert pg_db.backend_name == "postgresql"
    assert pg_db.ping() is True

    with pg_db.connection() as conn:
        conn.execute("SELECT * FROM conversations WHERE id = ?", ("conv-1",))

    assert any("SELECT * FROM conversations WHERE id = %s" in q for q, _ in executed_queries)


def test_model_selection_and_auto_switch_for_vision(tmp_path):
    app = make_test_app(tmp_path)
    captured_gemini = []
    captured_groq = []
    app.state.container.providers["groq"] = MockSuccessProvider(
        "groq", "GroqText", capture_histories=captured_groq
    )
    app.state.container.providers["gemini"] = MockSuccessProvider(
        "gemini", "GeminiVision", capture_histories=captured_gemini
    )
    app.state.container.providers["openrouter"] = MockFailingProvider("openrouter", status_code=429)

    client = TestClient(app)

    models_res = client.get("/api/models")
    assert models_res.status_code == 200
    models = models_res.json()["models"]
    assert len(models) >= 3
    assert any(m["supports_vision"] for m in models)

    # 1. Explicit text model override works for text prompt
    text_res = client.post(
        "/api/chat/stream",
        json={
            "agent_id": "researcher",
            "message": "Summarize SSE",
            "preferred_provider": "groq",
            "preferred_model": "llama-3.3-70b-versatile",
        },
    )
    assert text_res.status_code == 200
    events_text = parse_sse(text_res.text)
    done_text = next(d for ev, d in events_text if ev == "done")
    assert done_text["message"]["metadata"]["model"] == "llama-3.3-70b-versatile"
    assert done_text["message"]["metadata"]["fallback_used"] is False

    # 2. Selecting a text-only model while attaching an image auto-switches to a vision model
    up = client.post(
        "/api/upload",
        files={"file": ("ui.png", make_png_bytes(), "image/png")},
    )
    image_id = up.json()["image_id"]

    img_res = client.post(
        "/api/chat/stream",
        json={
            "agent_id": "general",
            "message": "Describe this UI",
            "image_ids": [image_id],
            "preferred_provider": "groq",
            "preferred_model": "llama-3.3-70b-versatile",
        },
    )
    assert img_res.status_code == 200
    events_img = parse_sse(img_res.text)
    done_img = next(d for ev, d in events_img if ev == "done")
    meta_img = done_img["message"]["metadata"]
    assert meta_img["provider"] == "gemini"
    assert meta_img["fallback_used"] is True
    assert meta_img["fallback_from"] == "llama-3.3-70b-versatile"
    assert "image" in (meta_img["fallback_reason"] or "").lower()

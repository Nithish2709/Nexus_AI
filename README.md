# Nexus AI — Multi-Agent Perplexity-Style Web Application

A full-stack multi-agent AI assistant built with **FastAPI**, **SQLite**, **React**, **Vite**, and **Tailwind CSS**, featuring a Perplexity-inspired research interface, isolated per-agent conversation contexts, side-by-side agent comparison, multimodal image analysis, and Groq Whisper voice transcription.

---

## Features

- **4 Specialized AI Agents** (extensible via config):
  - **General Assistant** — Broad Q&A and concise search-style answers.
  - **Coder** — Code generation, debugging, and architectural explanations.
  - **Researcher** — Structured research briefs with comparison tables and optional citation chips.
  - **Vision Analyst** — Multimodal image inspection (screenshots, diagrams, documents, photos) via Gemini.
- **Isolated Agent Contexts & Compare Mode**:
  - Switching agents keeps each agent's conversation history separate so contexts never mix.
  - **Compare Mode** lets you send one prompt to 2+ agents concurrently and compare streamed answers side by side.
- **Multimodal Input & Voice**:
  - **Image Upload**: Drag-and-drop, file picker, or clipboard paste (`PNG`, `JPG`, `WEBP` up to 5 MB, validated on both client and server).
  - **Voice Input (STT)**: Browser `MediaRecorder` capture transcribed with Groq Whisper.
  - **Voice Output (TTS)**: Optional text-to-speech toggle for agent responses.
- **Provider Abstraction & Automatic Fallback**:
  - Unified `BaseProvider` interface (`groq.py`, `openrouter.py`, `gemini.py`).
  - If a primary provider fails or hits rate limits, requests automatically fall back to the next configured provider.
- **Persistent Sidebar History**:
  - PostgreSQL (`DATABASE_URL`) or SQLite (`DATABASE_PATH`) backed threads grouped by `Today`, `Yesterday`, `Previous 7 days`, and `Older`, with auto-generated titles, inline rename, delete, and responsive mobile drawer.

---

## Tech Stack

- **Backend**: Python 3.12, FastAPI, Uvicorn, PostgreSQL (`psycopg`) / SQLite, `httpx`, `groq`, `google-genai`, `Pillow`
- **Frontend**: React 19, Vite, Tailwind CSS v4, `react-markdown`, `remark-gfm`, `rehype-highlight`, `lucide-react`

---

## Setup & Run Instructions

### 1. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and add at least one provider API key:

```bash
cp .env.example .env
```

Keys read from `.env`:
- `GROQ_API_KEY` — Fast Llama chat models + Whisper speech-to-text
- `GEMINI_API_KEY` — Gemini multimodal Vision Analyst + chat fallback
- `OPENROUTER_API_KEY` — OpenRouter free models + vision/chat fallback
- `DATABASE_URL` *(optional)* — PostgreSQL connection string (e.g., `postgresql://postgres:postgres@localhost:5432/nexus_ai`). When unset, the app uses local SQLite (`DATABASE_PATH`).

### 2. Backend Setup & Run
From the repository root:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
uvicorn backend.main:app --reload --port 8000
```

Backend API will be available at `http://127.0.0.1:8000` (interactive docs at `/docs`).

### 3. Frontend Setup & Run
In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

### 4. Production Build (Single-Server Mode)
Build the frontend bundle so FastAPI serves both the API and the UI from port `8000`:

```powershell
cd frontend
npm run build
cd ..
.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000
```

Then open `http://127.0.0.1:8000`.

### 5. Running Backend Tests

```powershell
.venv\Scripts\python.exe -m pytest backend\tests\test_api.py -v
```

---

## Architecture Note

```text
React + Vite UI  <── SSE / REST ──>  FastAPI Routes
                                          │
                                          ▼
                                     ChatService
                           ┌──────────────┼──────────────┐
                           ▼              ▼              ▼
                  SQLite Repository  VisionService   Provider Chain
                 (conv_id, agent_id) (PNG/JPG/WEBP)  Groq → OpenRouter → Gemini
```

1. **Agent-Scoped Context Isolation**: Every message row in SQLite stores `(conversation_id, agent_id)`. When building prompt history for an LLM call—or loading messages when the user switches agents—the repository queries strictly by both `conversation_id` and `agent_id`. Conversations stay unified in the sidebar while each agent keeps its own isolated context.
2. **Provider Abstraction & Fallback**: Each provider implements `BaseProvider.stream_chat()`. `ChatService` iterates through an agent's configured `ProviderRoute` list, skips unconfigured keys, and falls back to the next provider if a route errors or returns `429` before tokens begin streaming. The active provider/model and fallback status are emitted in SSE `meta` events and displayed in the UI.
3. **SSE Streaming & Compare Mode**: Single-agent requests stream via `POST /api/chat/stream`. Compare Mode (`POST /api/chat/compare`) runs selected agents concurrently via `asyncio` tasks feeding a shared queue, multiplexing `meta`, `token`, and `agent_done` events tagged by `agent_id`.

---

## How to Add a New Agent

All agents are defined declaratively in `backend/agents/registry.py` inside `build_agent_registry(settings)`:

1. Add a new `AgentDefinition(...)` entry to the `agents` list in `backend/agents/registry.py`:
   ```python
   AgentDefinition(
       id="planner",
       name="Project Planner",
       role="Roadmaps & Task Breakdown",
       description="Turns product ideas into milestones, risks, and sprint plans.",
       icon="sparkles",            # Supported UI icons: sparkles, code, book-open, eye
       accent="teal",              # Supported accents: teal, indigo, amber, emerald
       supports_vision=False,
       system_prompt="You are Project Planner..." + FOLLOWUP_INSTRUCTION,
       suggested_prompts=[
           "Break down an MVP launch into a 2-week sprint",
           "Identify key risks for migrating to microservices",
       ],
       routes=[
           ProviderRoute("groq", settings.groq_chat_model),
           ProviderRoute("openrouter", settings.openrouter_chat_model),
           ProviderRoute("gemini", settings.gemini_chat_model),
       ],
   )
   ```
2. Restart the backend server. The frontend dynamically fetches `/api/agents` on load, so the new agent automatically appears in the top navbar selector, input quick-switch, empty-state pills, and Compare Mode settings.

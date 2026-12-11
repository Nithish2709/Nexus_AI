import asyncio
import queue
import threading
from typing import AsyncIterator, List

from google import genai
from google.genai import types

from backend.config import Settings
from backend.providers.base import BaseProvider, ChatMessage, ProviderError, StreamChunk


class GeminiProvider(BaseProvider):
    """Google Gemini provider supporting multimodal Vision Analyst and text chat."""

    name = "gemini"

    def __init__(self, settings: Settings):
        self.settings = settings

    def is_configured(self) -> bool:
        return Settings.is_key_configured(self.settings.gemini_api_key)

    def _build_contents(self, messages: List[ChatMessage]) -> List[types.Content]:
        contents: List[types.Content] = []
        for msg in messages:
            role = "model" if msg.role == "assistant" else "user"
            parts: List[types.Part] = []
            if msg.content:
                parts.append(types.Part.from_text(text=msg.content))
            for img in msg.images:
                parts.append(types.Part.from_bytes(data=img.data, mime_type=img.mime_type))
            if not parts:
                parts.append(types.Part.from_text(text=""))
            contents.append(types.Content(role=role, parts=parts))
        return contents

    async def stream_chat(
        self,
        messages: List[ChatMessage],
        model: str,
        system_prompt: str,
        temperature: float = 0.4,
    ) -> AsyncIterator[StreamChunk]:
        if not self.is_configured():
            raise ProviderError(
                "GEMINI_API_KEY is not configured.",
                provider=self.name,
                status_code=401,
            )

        client = genai.Client(api_key=self.settings.gemini_api_key)
        contents = self._build_contents(messages)
        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=temperature,
        )

        token_queue: queue.Queue = queue.Queue()
        sentinel = object()

        def _worker() -> None:
            try:
                for chunk in client.models.generate_content_stream(
                    model=model,
                    contents=contents,
                    config=config,
                ):
                    text = getattr(chunk, "text", None)
                    if text:
                        token_queue.put(("token", text))
            except Exception as exc:
                token_queue.put(("error", exc))
            finally:
                token_queue.put(("done", sentinel))

        thread = threading.Thread(target=_worker, daemon=True)
        thread.start()

        while True:
            kind, value = await asyncio.to_thread(token_queue.get)
            if kind == "token":
                yield StreamChunk(token=value)
            elif kind == "error":
                msg = str(value)
                status = 429 if "429" in msg or "RESOURCE_EXHAUSTED" in msg else 502
                raise ProviderError(f"Gemini error: {msg}", provider=self.name, status_code=status)
            elif kind == "done":
                break

        yield StreamChunk(done=True)

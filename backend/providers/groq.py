import base64
from typing import AsyncIterator, List, Optional

import httpx
from groq import AsyncGroq, APIError, RateLimitError

from backend.config import Settings
from backend.providers.base import BaseProvider, ChatMessage, ProviderError, StreamChunk


class GroqProvider(BaseProvider):
    """Groq provider for ultra-fast Llama chat streaming and Whisper transcription."""

    name = "groq"

    def __init__(self, settings: Settings):
        self.settings = settings

    def is_configured(self) -> bool:
        return Settings.is_key_configured(self.settings.groq_api_key)

    def _client(self) -> AsyncGroq:
        return AsyncGroq(api_key=self.settings.groq_api_key, timeout=45.0)

    def _format_messages(self, messages: List[ChatMessage], system_prompt: str) -> List[dict]:
        formatted: List[dict] = [{"role": "system", "content": system_prompt}]
        for msg in messages:
            if msg.images:
                parts: List[dict] = [{"type": "text", "text": msg.content or "Analyze this image."}]
                for img in msg.images:
                    b64 = base64.b64encode(img.data).decode("ascii")
                    parts.append({
                        "type": "image_url",
                        "image_url": {"url": f"data:{img.mime_type};base64,{b64}"},
                    })
                formatted.append({"role": msg.role, "content": parts})
            else:
                formatted.append({"role": msg.role, "content": msg.content})
        return formatted

    async def stream_chat(
        self,
        messages: List[ChatMessage],
        model: str,
        system_prompt: str,
        temperature: float = 0.4,
    ) -> AsyncIterator[StreamChunk]:
        if not self.is_configured():
            raise ProviderError("GROQ_API_KEY is not configured.", provider=self.name, status_code=401)

        client = self._client()
        payload_messages = self._format_messages(messages, system_prompt)

        try:
            stream = await client.chat.completions.create(
                model=model,
                messages=payload_messages,
                temperature=temperature,
                stream=True,
            )
            async for chunk in stream:
                if not chunk.choices:
                    continue
                delta = chunk.choices[0].delta
                if delta and delta.content:
                    yield StreamChunk(token=delta.content)
            yield StreamChunk(done=True)
        except RateLimitError as exc:
            raise ProviderError(
                f"Groq rate limit reached: {exc}",
                provider=self.name,
                status_code=429,
            ) from exc
        except APIError as exc:
            raise ProviderError(
                f"Groq API error: {exc}",
                provider=self.name,
                status_code=getattr(exc, "status_code", 502),
            ) from exc
        except (httpx.HTTPError, TimeoutError, Exception) as exc:
            raise ProviderError(
                f"Groq request failed: {exc}",
                provider=self.name,
                status_code=502,
            ) from exc

    async def transcribe_audio(
        self,
        audio_bytes: bytes,
        filename: str,
        model: Optional[str] = None,
    ) -> str:
        if not self.is_configured():
            raise ProviderError("GROQ_API_KEY is not configured.", provider=self.name, status_code=401)

        client = self._client()
        whisper_model = model or self.settings.groq_whisper_model
        try:
            transcription = await client.audio.transcriptions.create(
                file=(filename, audio_bytes),
                model=whisper_model,
                response_format="json",
            )
            text = getattr(transcription, "text", None)
            if text is None and isinstance(transcription, dict):
                text = transcription.get("text", "")
            return (text or "").strip()
        except RateLimitError as exc:
            raise ProviderError(
                f"Groq Whisper rate limit reached: {exc}",
                provider=self.name,
                status_code=429,
            ) from exc
        except Exception as exc:
            raise ProviderError(
                f"Groq Whisper transcription failed: {exc}",
                provider=self.name,
                status_code=502,
            ) from exc

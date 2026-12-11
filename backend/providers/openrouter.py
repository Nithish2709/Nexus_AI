import base64
import json
from typing import AsyncIterator, List

import httpx

from backend.config import Settings
from backend.providers.base import BaseProvider, ChatMessage, ProviderError, StreamChunk


class OpenRouterProvider(BaseProvider):
    """OpenRouter OpenAI-compatible streaming provider."""

    name = "openrouter"
    BASE_URL = "https://openrouter.ai/api/v1/chat/completions"

    def __init__(self, settings: Settings):
        self.settings = settings

    def is_configured(self) -> bool:
        return Settings.is_key_configured(self.settings.openrouter_api_key)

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
            raise ProviderError(
                "OPENROUTER_API_KEY is not configured.",
                provider=self.name,
                status_code=401,
            )

        headers = {
            "Authorization": f"Bearer {self.settings.openrouter_api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:5173",
            "X-Title": "Nexus Multi-Agent AI",
        }
        payload = {
            "model": model,
            "messages": self._format_messages(messages, system_prompt),
            "temperature": temperature,
            "stream": True,
        }

        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=15.0)) as client:
                async with client.stream("POST", self.BASE_URL, headers=headers, json=payload) as resp:
                    if resp.status_code == 429:
                        body = await resp.aread()
                        raise ProviderError(
                            f"OpenRouter rate limit reached: {body.decode(errors='ignore')}",
                            provider=self.name,
                            status_code=429,
                        )
                    if resp.status_code >= 400:
                        body = await resp.aread()
                        raise ProviderError(
                            f"OpenRouter HTTP {resp.status_code}: {body.decode(errors='ignore')}",
                            provider=self.name,
                            status_code=resp.status_code,
                        )

                    async for line in resp.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        data_str = line[5:].strip()
                        if data_str == "[DONE]":
                            break
                        try:
                            event = json.loads(data_str)
                        except json.JSONDecodeError:
                            continue
                        if "error" in event:
                            err_msg = event["error"].get("message", "Unknown OpenRouter stream error")
                            raise ProviderError(err_msg, provider=self.name, status_code=502)
                        choices = event.get("choices") or []
                        if not choices:
                            continue
                        delta = choices[0].get("delta") or {}
                        token = delta.get("content")
                        if token:
                            yield StreamChunk(token=token)
            yield StreamChunk(done=True)
        except ProviderError:
            raise
        except httpx.HTTPError as exc:
            raise ProviderError(
                f"OpenRouter network error: {exc}",
                provider=self.name,
                status_code=502,
            ) from exc

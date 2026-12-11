from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, AsyncIterator, Dict, List, Optional


@dataclass
class ImagePayload:
    mime_type: str
    data: bytes
    filename: str = "image.png"


@dataclass
class ChatMessage:
    role: str  # "user" | "assistant" | "system"
    content: str
    images: List[ImagePayload] = field(default_factory=list)


@dataclass
class StreamChunk:
    token: str = ""
    citations: List[Dict[str, str]] = field(default_factory=list)
    done: bool = False


class ProviderError(Exception):
    """Raised when an LLM provider fails or is rate-limited."""

    def __init__(self, message: str, provider: str, status_code: Optional[int] = None, retryable: bool = True):
        super().__init__(message)
        self.provider = provider
        self.status_code = status_code
        self.retryable = retryable


class BaseProvider(ABC):
    """Common interface for all LLM providers."""

    name: str = "base"

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True when the provider has a valid API key configured."""

    @abstractmethod
    async def stream_chat(
        self,
        messages: List[ChatMessage],
        model: str,
        system_prompt: str,
        temperature: float = 0.4,
    ) -> AsyncIterator[StreamChunk]:
        """Yield streamed response chunks for the given conversation history."""
        if False:
            yield StreamChunk()

    async def status(self) -> Dict[str, Any]:
        return {
            "provider": self.name,
            "configured": self.is_configured(),
        }

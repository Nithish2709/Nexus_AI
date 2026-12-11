from pathlib import Path
from fastapi import HTTPException, UploadFile

from backend.providers.base import ProviderError
from backend.providers.groq import GroqProvider

ALLOWED_AUDIO_EXTENSIONS = {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".mp4", ".mpeg", ".mpga"}
MAX_AUDIO_BYTES = 25 * 1024 * 1024


class SpeechToTextService:
    """Validates browser audio recordings and transcribes them with Groq Whisper."""

    def __init__(self, groq_provider: GroqProvider):
        self.groq = groq_provider

    async def transcribe(self, file: UploadFile) -> dict:
        raw = await file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Audio recording is empty.")
        if len(raw) > MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail="Audio recording exceeds 25 MB limit.")

        filename = Path(file.filename or "recording.webm").name
        ext = Path(filename).suffix.lower()
        if ext and ext not in ALLOWED_AUDIO_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported audio format '{ext}'. Supported: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}",
            )
        if not ext:
            filename = f"{filename}.webm"

        try:
            text = await self.groq.transcribe_audio(audio_bytes=raw, filename=filename)
        except ProviderError as exc:
            status = exc.status_code or 502
            if status == 401:
                status = 503
            raise HTTPException(status_code=status, detail=str(exc)) from exc

        return {"text": text}

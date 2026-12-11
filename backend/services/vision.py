import io
import uuid
from pathlib import Path
from typing import Dict, List, Tuple

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

from backend.config import Settings
from backend.db.repository import Repository
from backend.providers.base import ImagePayload

ALLOWED_MIME_TYPES: Dict[str, str] = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
}

PIL_FORMAT_TO_MIME: Dict[str, Tuple[str, str]] = {
    "PNG": ("image/png", "png"),
    "JPEG": ("image/jpeg", "jpg"),
    "WEBP": ("image/webp", "webp"),
}


class VisionService:
    """Validates, stores, and loads uploaded images for multimodal agents."""

    def __init__(self, settings: Settings, repo: Repository):
        self.settings = settings
        self.repo = repo
        self.upload_dir = settings.resolved_upload_dir
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    async def save_upload(self, file: UploadFile) -> dict:
        content_type = (file.content_type or "").lower()
        if content_type and content_type not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=400,
                detail="Unsupported image format. Please upload a PNG, JPG, or WEBP image.",
            )

        raw = await file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Uploaded image file is empty.")

        if len(raw) > self.settings.max_upload_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Image exceeds the maximum allowed size of {self.settings.max_upload_mb} MB.",
            )

        try:
            with Image.open(io.BytesIO(raw)) as img:
                img.verify()
                pil_format = (img.format or "").upper()
        except (UnidentifiedImageError, Exception) as exc:
            raise HTTPException(
                status_code=400,
                detail="Invalid or corrupted image file. Allowed types: PNG, JPG, WEBP.",
            ) from exc

        if pil_format not in PIL_FORMAT_TO_MIME:
            raise HTTPException(
                status_code=400,
                detail="Unsupported image format. Allowed types: PNG, JPG, WEBP.",
            )

        canonical_mime, ext = PIL_FORMAT_TO_MIME[pil_format]
        image_id = str(uuid.uuid4())
        safe_name = Path(file.filename or f"upload.{ext}").name
        stored_path = self.upload_dir / f"{image_id}.{ext}"
        stored_path.write_bytes(raw)

        record = self.repo.save_uploaded_image(
            image_id=image_id,
            filename=safe_name,
            mime_type=canonical_mime,
            size_bytes=len(raw),
            file_path=str(stored_path),
        )
        return {
            "image_id": record["id"],
            "filename": record["filename"],
            "mime_type": record["mime_type"],
            "size_bytes": record["size_bytes"],
            "url": f"/api/upload/{record['id']}",
        }

    def load_image_payloads(self, image_ids: List[str]) -> List[ImagePayload]:
        if not image_ids:
            return []
        records = self.repo.get_uploaded_images(image_ids)
        payloads: List[ImagePayload] = []
        for rec in records:
            path = Path(rec["file_path"])
            if not path.exists():
                continue
            payloads.append(
                ImagePayload(
                    mime_type=rec["mime_type"],
                    data=path.read_bytes(),
                    filename=rec["filename"],
                )
            )
        return payloads

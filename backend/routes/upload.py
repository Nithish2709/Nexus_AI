from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from backend.dependencies import AppContainer, get_container

router = APIRouter(prefix="/api/upload", tags=["upload"])


@router.post("")
async def upload_image(
    file: UploadFile = File(...),
    container: AppContainer = Depends(get_container),
) -> dict:
    return await container.vision_service.save_upload(file)


@router.get("/{image_id}")
async def get_uploaded_image(
    image_id: str,
    container: AppContainer = Depends(get_container),
) -> FileResponse:
    records = container.repo.get_uploaded_images([image_id])
    if not records:
        raise HTTPException(status_code=404, detail="Image not found.")
    record = records[0]
    path = Path(record["file_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Image file missing on disk.")
    return FileResponse(path, media_type=record["mime_type"], filename=record["filename"])

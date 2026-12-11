from fastapi import APIRouter, Depends, File, UploadFile

from backend.dependencies import AppContainer, get_container

router = APIRouter(prefix="/api/transcribe", tags=["transcribe"])


@router.post("")
async def transcribe_audio(
    file: UploadFile = File(...),
    container: AppContainer = Depends(get_container),
) -> dict:
    return await container.stt_service.transcribe(file)

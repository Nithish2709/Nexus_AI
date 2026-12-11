from fastapi import APIRouter, Depends
from pydantic import BaseModel

from backend.dependencies import AppContainer, get_container
from backend.services.tts import prepare_speakable_text

router = APIRouter(prefix="/api", tags=["system"])


class TTSRequest(BaseModel):
    text: str


@router.get("/health")
async def health_check(container: AppContainer = Depends(get_container)) -> dict:
    provider_status = {
        name: {
            "configured": provider.is_configured(),
        }
        for name, provider in container.providers.items()
    }
    return {
        "status": "ok",
        "providers": provider_status,
        "whisper_configured": container.providers["groq"].is_configured(),
        "database": {
            "backend": container.db.backend_name,
            "connected": container.db.ping(),
        },
        "max_upload_mb": container.settings.max_upload_mb,
    }


@router.get("/agents")
async def list_agents(container: AppContainer = Depends(get_container)) -> dict:
    return {
        "agents": [agent.to_public_dict() for agent in container.agents.values()],
    }


@router.get("/models")
async def list_models(container: AppContainer = Depends(get_container)) -> dict:
    return {
        "models": [
            model.to_public_dict(
                configured=bool(
                    model.provider in container.providers
                    and container.providers[model.provider].is_configured()
                )
            )
            for model in container.models
        ],
    }


@router.post("/tts/prepare")
async def prepare_tts(payload: TTSRequest) -> dict:
    return {"speakable_text": prepare_speakable_text(payload.text)}

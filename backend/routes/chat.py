from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from backend.dependencies import AppContainer, get_container

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatStreamRequest(BaseModel):
    conversation_id: Optional[str] = None
    agent_id: str = Field(default="general")
    message: str = Field(default="")
    image_ids: List[str] = Field(default_factory=list)
    preferred_provider: Optional[str] = None
    preferred_model: Optional[str] = None


class ChatCompareRequest(BaseModel):
    conversation_id: Optional[str] = None
    agent_ids: List[str] = Field(..., min_length=2)
    message: str = Field(default="")
    image_ids: List[str] = Field(default_factory=list)
    preferred_provider: Optional[str] = None
    preferred_model: Optional[str] = None


@router.post("/stream")
async def stream_chat(
    payload: ChatStreamRequest,
    container: AppContainer = Depends(get_container),
) -> StreamingResponse:
    if not payload.message.strip() and not payload.image_ids:
        raise HTTPException(status_code=400, detail="Provide a message or at least one image.")
    if payload.agent_id not in container.agents:
        raise HTTPException(status_code=400, detail=f"Unknown agent '{payload.agent_id}'.")

    return StreamingResponse(
        container.chat_service.stream_single(
            conversation_id=payload.conversation_id,
            agent_id=payload.agent_id,
            message=payload.message.strip() or "Analyze the attached image(s).",
            image_ids=payload.image_ids,
            preferred_provider=payload.preferred_provider,
            preferred_model=payload.preferred_model,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/compare")
async def compare_chat(
    payload: ChatCompareRequest,
    container: AppContainer = Depends(get_container),
) -> StreamingResponse:
    if not payload.message.strip() and not payload.image_ids:
        raise HTTPException(status_code=400, detail="Provide a message or at least one image.")

    return StreamingResponse(
        container.chat_service.stream_compare(
            conversation_id=payload.conversation_id,
            agent_ids=payload.agent_ids,
            message=payload.message.strip() or "Analyze the attached image(s).",
            image_ids=payload.image_ids,
            preferred_provider=payload.preferred_provider,
            preferred_model=payload.preferred_model,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )

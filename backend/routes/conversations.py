from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from backend.dependencies import AppContainer, get_container

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


class CreateConversationRequest(BaseModel):
    title: str = Field(default="New thread", max_length=120)
    active_agent_id: str = Field(default="general")


class UpdateConversationRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=120)
    active_agent_id: Optional[str] = None


@router.get("")
async def list_conversations(container: AppContainer = Depends(get_container)) -> dict:
    return {"conversations": container.repo.list_conversations()}


@router.post("", status_code=201)
async def create_conversation(
    payload: CreateConversationRequest,
    container: AppContainer = Depends(get_container),
) -> dict:
    if payload.active_agent_id not in container.agents:
        raise HTTPException(status_code=400, detail=f"Unknown agent '{payload.active_agent_id}'.")
    conv = container.repo.create_conversation(
        title=payload.title,
        active_agent_id=payload.active_agent_id,
    )
    return {"conversation": conv}


@router.get("/{conversation_id}")
async def get_conversation(
    conversation_id: str,
    agent_id: Optional[str] = Query(default=None),
    container: AppContainer = Depends(get_container),
) -> dict:
    conv = container.repo.get_conversation(conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    messages = container.repo.get_messages(conversation_id=conversation_id, agent_id=agent_id)
    agent_counts = container.repo.get_agent_counts(conversation_id=conversation_id)
    return {
        "conversation": conv,
        "messages": messages,
        "agent_counts": agent_counts,
    }


@router.patch("/{conversation_id}")
async def update_conversation(
    conversation_id: str,
    payload: UpdateConversationRequest,
    container: AppContainer = Depends(get_container),
) -> dict:
    if payload.active_agent_id and payload.active_agent_id not in container.agents:
        raise HTTPException(status_code=400, detail=f"Unknown agent '{payload.active_agent_id}'.")
    updated = container.repo.update_conversation(
        conversation_id=conversation_id,
        title=payload.title,
        active_agent_id=payload.active_agent_id,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"conversation": updated}


@router.delete("/{conversation_id}")
async def delete_conversation(
    conversation_id: str,
    container: AppContainer = Depends(get_container),
) -> dict:
    deleted = container.repo.delete_conversation(conversation_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "id": conversation_id}

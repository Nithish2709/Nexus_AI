from dataclasses import dataclass
from typing import Dict

from fastapi import Request

from backend.agents.registry import (
    AgentDefinition,
    ModelOption,
    build_agent_registry,
    build_model_catalog,
)
from backend.config import Settings
from backend.db.database import Database
from backend.db.repository import Repository
from backend.providers.base import BaseProvider
from backend.providers.gemini import GeminiProvider
from backend.providers.groq import GroqProvider
from backend.providers.openrouter import OpenRouterProvider
from backend.services.chat import ChatService
from backend.services.stt import SpeechToTextService
from backend.services.vision import VisionService


@dataclass
class AppContainer:
    settings: Settings
    db: Database
    repo: Repository
    agents: Dict[str, AgentDefinition]
    models: list[ModelOption]
    providers: Dict[str, BaseProvider]
    vision_service: VisionService
    stt_service: SpeechToTextService
    chat_service: ChatService


def build_container(settings: Settings) -> AppContainer:
    db = Database(
        db_path=settings.resolved_db_path,
        database_url=settings.database_url,
    )
    repo = Repository(db)
    agents = build_agent_registry(settings)
    models = build_model_catalog(settings)

    groq_provider = GroqProvider(settings)
    openrouter_provider = OpenRouterProvider(settings)
    gemini_provider = GeminiProvider(settings)
    providers: Dict[str, BaseProvider] = {
        "groq": groq_provider,
        "openrouter": openrouter_provider,
        "gemini": gemini_provider,
    }

    vision_service = VisionService(settings=settings, repo=repo)
    stt_service = SpeechToTextService(groq_provider=groq_provider)
    chat_service = ChatService(
        repo=repo,
        vision_service=vision_service,
        providers=providers,
        agents=agents,
        models=models,
    )

    return AppContainer(
        settings=settings,
        db=db,
        repo=repo,
        agents=agents,
        models=models,
        providers=providers,
        vision_service=vision_service,
        stt_service=stt_service,
        chat_service=chat_service,
    )


def get_container(request: Request) -> AppContainer:
    return request.app.state.container

from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.config import PROJECT_ROOT, Settings, get_settings
from backend.dependencies import build_container
from backend.routes import chat, conversations, system, transcribe, upload


def create_app(settings: Optional[Settings] = None) -> FastAPI:
    resolved_settings = settings or get_settings()
    app = FastAPI(
        title="Nexus Multi-Agent AI API",
        version="1.0.0",
        description="Perplexity-style multi-agent AI backend with SSE streaming, vision, and Whisper STT.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.container = build_container(resolved_settings)

    app.include_router(system.router)
    app.include_router(conversations.router)
    app.include_router(upload.router)
    app.include_router(transcribe.router)
    app.include_router(chat.router)

    dist_dir = PROJECT_ROOT / "frontend" / "dist"
    if (dist_dir / "index.html").exists():
        app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="frontend")

    return app


app = create_app()

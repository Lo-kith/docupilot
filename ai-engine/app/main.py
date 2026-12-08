from contextlib import asynccontextmanager
import logging
from typing import AsyncIterator

from fastapi import FastAPI

from app.api.routes.health import router as health_router
from app.api.routes.internal import router as internal_router
from app.core.config import get_settings
from app.core.logging_config import configure_logging


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize logging and report startup configuration."""
    settings = get_settings()
    configure_logging(settings.log_level)
    logger = logging.getLogger(__name__)
    logger.info(
        "Starting %s v%s (env=%s, ollama_url=%s, default_llm=%s)",
        settings.app_name,
        settings.app_version,
        settings.environment,
        settings.ollama_base_url,
        settings.ollama_llm_model,
    )
    yield
    logger.info("Shutting down %s", settings.app_name)


def create_app() -> FastAPI:
    """Create and configure the FastAPI AI Engine application."""
    settings = get_settings()
    configure_logging(settings.log_level)

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Document extraction, embedding, RAG retrieval, and maintenance validation engine.",
        lifespan=lifespan,
    )

    app.include_router(health_router)
    app.include_router(internal_router)
    return app


app = create_app()

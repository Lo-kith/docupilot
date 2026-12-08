import logging

from fastapi import APIRouter

from app.core.config import get_settings
from app.schemas.health import EngineHealthResponse, OllamaStatusResponse
from app.services.ollama_client import OllamaClient

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Health & Diagnostics"])


@router.get("/health", response_model=EngineHealthResponse)
async def check_engine_health() -> EngineHealthResponse:
    """Return AI Engine health status along with live Ollama connectivity diagnostics."""
    settings = get_settings()
    ollama_client = OllamaClient(settings=settings)
    ollama_status = await ollama_client.check_status()

    overall_status = "ok" if ollama_status.reachable else "degraded"
    logger.info(
        "AI Engine health check completed (status=%s, ollama_reachable=%s)",
        overall_status,
        ollama_status.reachable,
    )

    return EngineHealthResponse(
        service="docupilot-ai-engine",
        status=overall_status,
        version=settings.app_version,
        environment=settings.environment,
        ollama=ollama_status,
    )


@router.get("/ollama/status", response_model=OllamaStatusResponse)
async def get_ollama_status() -> OllamaStatusResponse:
    """Inspect local Ollama connectivity and installed models without downloading any model."""
    ollama_client = OllamaClient()
    return await ollama_client.check_status()

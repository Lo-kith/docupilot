from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas.health import OllamaModelInfo, OllamaStatusResponse


def test_health_reports_degraded_when_ollama_unreachable() -> None:
    """AI Engine /health stays responsive and reports degraded when Ollama is offline."""
    mocked_status = OllamaStatusResponse(
        reachable=False,
        base_url="http://localhost:11434",
        configured_llm_model="llama3.2:3b",
        configured_embedding_model="nomic-embed-text",
        available_models=[],
        configured_llm_installed=False,
        detail="Ollama is not reachable at http://localhost:11434.",
    )

    app = create_app()
    with patch("app.api.routes.health.OllamaClient.check_status", new=AsyncMock(return_value=mocked_status)):
        client = TestClient(app)
        response = client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "docupilot-ai-engine"
    assert body["status"] == "degraded"
    assert body["ollama"]["reachable"] is False


def test_health_reports_ok_when_ollama_reachable() -> None:
    """AI Engine /health reports ok and lists available models when Ollama is reachable."""
    mocked_status = OllamaStatusResponse(
        reachable=True,
        base_url="http://localhost:11434",
        configured_llm_model="llama3.2:3b",
        configured_embedding_model="nomic-embed-text",
        available_models=[OllamaModelInfo(name="llama3.2:3b", size_bytes=2019377376)],
        configured_llm_installed=True,
        detail="Connected to Ollama with 1 local model(s).",
    )

    app = create_app()
    with patch("app.api.routes.health.OllamaClient.check_status", new=AsyncMock(return_value=mocked_status)):
        client = TestClient(app)
        response = client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["ollama"]["reachable"] is True
    assert body["ollama"]["configured_llm_installed"] is True
    assert body["ollama"]["available_models"][0]["name"] == "llama3.2:3b"

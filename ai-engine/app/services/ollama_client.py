import logging
from typing import Any

import httpx

from app.core.config import Settings, get_settings
from app.schemas.health import OllamaModelInfo, OllamaStatusResponse

logger = logging.getLogger(__name__)


class OllamaClientError(Exception):
    """Base exception raised for Ollama integration failures."""


class OllamaUnavailableError(OllamaClientError):
    """Raised when the local Ollama server cannot be reached."""


class OllamaModelNotFoundError(OllamaClientError):
    """Raised when the requested Ollama model is not installed locally."""


class OllamaClient:
    """Async HTTP client for interacting with a local Ollama instance.

    This client intentionally never triggers model downloads (/api/pull).
    It inspects installed models via /api/tags and performs chat/embedding
    inference only against models already available on the host.
    """

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self.base_url = self.settings.ollama_base_url.rstrip("/")
        self.timeout_seconds = self.settings.ollama_timeout_seconds

    async def list_available_models(self) -> list[OllamaModelInfo]:
        """Fetch models currently installed in the local Ollama instance."""
        endpoint = f"{self.base_url}/api/tags"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(endpoint)
                response.raise_for_status()
                payload = response.json()
        except httpx.HTTPError as exc:
            logger.warning("Failed to query Ollama /api/tags at %s: %s", endpoint, exc)
            raise OllamaUnavailableError(
                f"Ollama is not reachable at {self.base_url}. Ensure Ollama is running."
            ) from exc

        raw_models: list[dict[str, Any]] = payload.get("models", [])
        models = [
            OllamaModelInfo(
                name=str(item.get("name", "")),
                size_bytes=item.get("size"),
                modified_at=item.get("modified_at"),
            )
            for item in raw_models
            if item.get("name")
        ]
        logger.debug("Discovered %d installed Ollama model(s)", len(models))
        return models

    async def check_status(self) -> OllamaStatusResponse:
        """Check Ollama reachability and verify whether configured models exist locally."""
        configured_llm = self.settings.ollama_llm_model
        configured_embed = self.settings.ollama_embedding_model

        try:
            available_models = await self.list_available_models()
        except OllamaUnavailableError as exc:
            return OllamaStatusResponse(
                reachable=False,
                base_url=self.base_url,
                configured_llm_model=configured_llm,
                configured_embedding_model=configured_embed,
                available_models=[],
                configured_llm_installed=False,
                detail=str(exc),
            )

        installed_names = {model.name for model in available_models}
        llm_installed = configured_llm in installed_names or f"{configured_llm}:latest" in installed_names

        detail = (
            f"Connected to Ollama with {len(available_models)} local model(s)."
            if llm_installed
            else (
                f"Connected to Ollama, but configured LLM '{configured_llm}' was not found locally. "
                "Pull or select an installed model in Settings before running inference."
            )
        )

        return OllamaStatusResponse(
            reachable=True,
            base_url=self.base_url,
            configured_llm_model=configured_llm,
            configured_embedding_model=configured_embed,
            available_models=available_models,
            configured_llm_installed=llm_installed,
            detail=detail,
        )

    async def generate_chat_completion(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.1,
    ) -> dict[str, Any]:
        """Send a non-streaming chat completion request to Ollama /api/chat."""
        target_model = model or self.settings.ollama_llm_model
        endpoint = f"{self.base_url}/api/chat"
        request_payload = {
            "model": target_model,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": temperature,
            },
        }

        logger.info("Sending Ollama chat completion request (model=%s)", target_model)
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(endpoint, json=request_payload)
                if response.status_code == 404:
                    raise OllamaModelNotFoundError(
                        f"Ollama model '{target_model}' is not installed locally."
                    )
                response.raise_for_status()
                return response.json()
        except OllamaModelNotFoundError:
            raise
        except httpx.HTTPError as exc:
            logger.error("Ollama chat request failed (model=%s): %s", target_model, exc)
            raise OllamaUnavailableError(
                f"Unable to complete chat request with Ollama at {self.base_url}: {exc}"
            ) from exc

    async def generate_embedding(
        self,
        text: str,
        model: str | None = None,
    ) -> list[float]:
        """Generate a vector embedding for a single text string using Ollama /api/embeddings."""
        target_model = model or self.settings.ollama_embedding_model
        endpoint = f"{self.base_url}/api/embeddings"
        request_payload = {
            "model": target_model,
            "prompt": text,
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(endpoint, json=request_payload)
                if response.status_code == 404:
                    raise OllamaModelNotFoundError(
                        f"Ollama embedding model '{target_model}' is not installed locally."
                    )
                response.raise_for_status()
                data = response.json()
                embedding = data.get("embedding", [])
                if not isinstance(embedding, list):
                    raise OllamaClientError("Invalid embedding payload returned by Ollama.")
                return embedding
        except OllamaClientError:
            raise
        except httpx.HTTPError as exc:
            logger.error("Ollama embedding request failed (model=%s): %s", target_model, exc)
            raise OllamaUnavailableError(
                f"Unable to generate embedding with Ollama at {self.base_url}: {exc}"
            ) from exc

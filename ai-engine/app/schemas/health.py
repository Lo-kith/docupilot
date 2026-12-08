from pydantic import BaseModel, Field


class OllamaModelInfo(BaseModel):
    """Metadata describing a locally available Ollama model."""

    name: str
    size_bytes: int | None = None
    modified_at: str | None = None


class OllamaStatusResponse(BaseModel):
    """Connectivity and model availability status for the local Ollama instance."""

    reachable: bool
    base_url: str
    configured_llm_model: str
    configured_embedding_model: str
    available_models: list[OllamaModelInfo] = Field(default_factory=list)
    configured_llm_installed: bool = False
    detail: str


class EngineHealthResponse(BaseModel):
    """Health check response returned by the FastAPI AI Engine."""

    service: str
    status: str
    version: str
    environment: str
    ollama: OllamaStatusResponse

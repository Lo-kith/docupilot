from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings for the DocuPilot AI Engine."""

    app_name: str = "DocuPilot AI Engine"
    app_version: str = "0.1.0"
    environment: str = "development"
    ai_engine_host: str = "0.0.0.0"
    ai_engine_port: int = 8000
    log_level: str = "INFO"

    # Ollama connection configuration (no models are auto-downloaded by the service)
    ollama_base_url: str = "http://localhost:11434"
    ollama_llm_model: str = "llama3.2:3b"
    ollama_embedding_model: str = "nomic-embed-text"
    ollama_timeout_seconds: float = 60.0

    # Minimum cosine similarity for a retrieved chunk to count as evidence.
    # Short queries and narrow documents (e.g. resumes) often score ~0.15-0.25,
    # so keep this configurable instead of hard-coding a strict cutoff.
    min_relevance_score: float = 0.15

    # Local storage and vector DB paths
    chroma_persist_dir: str = "../storage/chroma"
    storage_root: str = "../storage"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()

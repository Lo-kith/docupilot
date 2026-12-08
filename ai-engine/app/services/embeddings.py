import logging
from functools import lru_cache
from typing import Literal

from sentence_transformers import SentenceTransformer

from app.services.ollama_client import OllamaClient

logger = logging.getLogger(__name__)


class EmbeddingError(Exception):
    """Raised when vector embeddings cannot be generated."""


@lru_cache(maxsize=2)
def _load_sentence_transformer(model_name: str) -> SentenceTransformer:
    """Lazy-load and cache a local SentenceTransformer model."""
    logger.info("Loading SentenceTransformer embedding model: %s", model_name)
    return SentenceTransformer(model_name)


class EmbeddingService:
    """Unified embedding service supporting Sentence Transformers and Ollama."""

    def __init__(self) -> None:
        self.ollama_client = OllamaClient()

    async def embed_texts(
        self,
        texts: list[str],
        provider: Literal["sentence_transformers", "ollama"] = "sentence_transformers",
        model_name: str = "all-MiniLM-L6-v2",
    ) -> list[list[float]]:
        """Generate vector embeddings for a batch of text chunks."""
        if not texts:
            return []

        if provider == "ollama":
            logger.info("Generating %d embedding(s) via Ollama model '%s'", len(texts), model_name)
            vectors: list[list[float]] = []
            for text in texts:
                vector = await self.ollama_client.generate_embedding(text=text, model=model_name)
                vectors.append(vector)
            return vectors

        try:
            model = _load_sentence_transformer(model_name)
            encoded = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
            return [row.tolist() for row in encoded]
        except Exception as exc:
            logger.error("SentenceTransformer embedding failed (model=%s): %s", model_name, exc)
            raise EmbeddingError(
                f"Failed to generate embeddings with model '{model_name}': {exc}"
            ) from exc

    async def embed_query(
        self,
        query: str,
        provider: Literal["sentence_transformers", "ollama"] = "sentence_transformers",
        model_name: str = "all-MiniLM-L6-v2",
    ) -> list[float]:
        """Generate a single embedding vector for a search or RAG query."""
        vectors = await self.embed_texts([query], provider=provider, model_name=model_name)
        return vectors[0]

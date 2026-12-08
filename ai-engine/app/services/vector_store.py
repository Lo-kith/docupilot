import logging
import re
from pathlib import Path
from typing import Any

import chromadb

from app.core.config import get_settings
from app.schemas.documents import DocumentChunk, SearchResultItem

logger = logging.getLogger(__name__)


def sanitize_collection_name(raw_name: str) -> str:
    """Normalize a collection identifier to satisfy ChromaDB naming constraints."""
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", raw_name).strip("_-")
    if len(cleaned) < 3:
        cleaned = f"kb_{cleaned}".ljust(3, "0")
    return cleaned[:60]


def _serialize_metadata(chunk: DocumentChunk) -> dict[str, str | int | float | bool]:
    """Build ChromaDB-compatible metadata without None values."""
    meta: dict[str, str | int | float | bool] = {
        "chunk_id": chunk.chunk_id,
        "document_id": chunk.document_id,
        "filename": chunk.filename,
        "document_type": chunk.document_type,
    }
    if chunk.page_number is not None:
        meta["page_number"] = int(chunk.page_number)
    if chunk.sheet_name is not None:
        meta["sheet_name"] = str(chunk.sheet_name)
    if chunk.row_number is not None:
        meta["row_number"] = int(chunk.row_number)
    if chunk.row_end is not None:
        meta["row_end"] = int(chunk.row_end)
    return meta


class VectorStoreService:
    """Persistent ChromaDB vector store for knowledge base indexing and retrieval."""

    def __init__(self) -> None:
        settings = get_settings()
        persist_path = Path(settings.chroma_persist_dir).resolve()
        persist_path.mkdir(parents=True, exist_ok=True)
        self.client = chromadb.PersistentClient(path=str(persist_path))
        logger.debug("Initialized ChromaDB PersistentClient at %s", persist_path)

    def _get_or_create_collection(self, collection_name: str) -> chromadb.Collection:
        safe_name = sanitize_collection_name(collection_name)
        return self.client.get_or_create_collection(
            name=safe_name,
            metadata={"hnsw:space": "cosine"},
        )

    def upsert_document_chunks(
        self,
        collection_name: str,
        document_id: str,
        chunks: list[DocumentChunk],
        embeddings: list[list[float]],
    ) -> int:
        """Replace existing vectors for a document and insert fresh chunks."""
        collection = self._get_or_create_collection(collection_name)
        self.delete_document_chunks(collection_name=collection_name, document_id=document_id)

        if not chunks:
            return 0

        batch_size = 100
        for start in range(0, len(chunks), batch_size):
            batch_chunks = chunks[start : start + batch_size]
            batch_embeddings = embeddings[start : start + batch_size]
            collection.add(
                ids=[c.chunk_id for c in batch_chunks],
                documents=[c.content for c in batch_chunks],
                embeddings=batch_embeddings,
                metadatas=[_serialize_metadata(c) for c in batch_chunks],
            )

        logger.info(
            "Indexed %d chunk(s) for document %s in collection %s",
            len(chunks),
            document_id,
            collection_name,
        )
        return len(chunks)

    def delete_document_chunks(self, collection_name: str, document_id: str) -> None:
        """Delete all vectors belonging to a document inside a collection."""
        safe_name = sanitize_collection_name(collection_name)
        try:
            collection = self.client.get_collection(name=safe_name)
            collection.delete(where={"document_id": document_id})
        except Exception:
            # Collection may not exist yet on first upload
            return

    def delete_collection(self, collection_name: str) -> None:
        """Remove an entire ChromaDB collection when deleted in the backend."""
        safe_name = sanitize_collection_name(collection_name)
        try:
            self.client.delete_collection(name=safe_name)
        except Exception:
            return

    def list_chunks(
        self,
        collection_name: str,
        document_id: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """Inspect stored chunks and provenance metadata in a collection."""
        safe_name = sanitize_collection_name(collection_name)
        try:
            collection = self.client.get_collection(name=safe_name)
        except Exception:
            return []

        query_kwargs: dict[str, Any] = {
            "limit": limit,
            "include": ["documents", "metadatas"],
        }
        if document_id:
            query_kwargs["where"] = {"document_id": document_id}

        raw = collection.get(**query_kwargs)
        ids = raw.get("ids") or []
        docs = raw.get("documents") or []
        metas = raw.get("metadatas") or []

        items: list[dict[str, Any]] = []
        for idx, chunk_id in enumerate(ids):
            meta = metas[idx] if idx < len(metas) and metas[idx] else {}
            content = docs[idx] if idx < len(docs) and docs[idx] else ""
            items.append(
                {
                    "chunk_id": chunk_id,
                    "content": content,
                    **meta,
                }
            )
        return items

    def search(
        self,
        collection_name: str,
        query_embedding: list[float],
        top_k: int = 6,
        document_ids: list[str] | None = None,
    ) -> list[SearchResultItem]:
        """Query ChromaDB by embedding similarity and return provenance-rich chunks."""
        safe_name = sanitize_collection_name(collection_name)
        try:
            collection = self.client.get_collection(name=safe_name)
        except Exception:
            return []

        if collection.count() == 0:
            return []

        query_kwargs: dict[str, Any] = {
            "query_embeddings": [query_embedding],
            "n_results": min(top_k, collection.count()),
            "include": ["documents", "metadatas", "distances"],
        }
        if document_ids:
            query_kwargs["where"] = {"document_id": {"$in": document_ids}}

        raw = collection.query(**query_kwargs)
        ids = (raw.get("ids") or [[]])[0]
        docs = (raw.get("documents") or [[]])[0]
        metas = (raw.get("metadatas") or [[]])[0]
        distances = (raw.get("distances") or [[]])[0]

        results: list[SearchResultItem] = []
        for idx, chunk_id in enumerate(ids):
            meta = metas[idx] if idx < len(metas) and metas[idx] else {}
            distance = float(distances[idx]) if idx < len(distances) else 1.0
            similarity = max(0.0, min(1.0, round(1.0 - distance, 4)))
            results.append(
                SearchResultItem(
                    chunk_id=str(chunk_id),
                    document_id=str(meta.get("document_id", "")),
                    filename=str(meta.get("filename", "Unknown")),
                    document_type=str(meta.get("document_type", "PDF")),
                    content=str(docs[idx]) if idx < len(docs) else "",
                    score=similarity,
                    page_number=meta.get("page_number"),
                    sheet_name=meta.get("sheet_name"),
                    row_number=meta.get("row_number"),
                    row_end=meta.get("row_end"),
                )
            )
        return results

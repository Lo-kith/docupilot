import json
import logging
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException

from app.schemas.documents import (
    ChatRequest,
    ChatResponse,
    DocumentChunk,
    ExtractionRequest,
    ExtractionResponse,
    IndexDocumentRequest,
    IndexDocumentResponse,
    SearchRequest,
    SearchResponse,
    ValidationRequest,
    ValidationResponse,
)
from app.services.embeddings import EmbeddingError, EmbeddingService
from app.services.extractor import DocumentExtractionError, extract_and_save_document
from app.services.llm_service import GroundedRagService
from app.services.validator import MaintenanceValidationService
from app.services.vector_store import VectorStoreService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/internal", tags=["Internal Pipeline"])


@router.post("/extract", response_model=ExtractionResponse)
async def extract_document_endpoint(payload: ExtractionRequest) -> ExtractionResponse:
    """Validate, extract text/tables/rows, and chunk a PDF or XLSX document."""
    try:
        return extract_and_save_document(
            document_id=payload.document_id,
            filename=payload.filename,
            file_path_str=payload.file_path,
            document_type=payload.document_type,
        )
    except DocumentExtractionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected extraction error for document %s", payload.document_id)
        raise HTTPException(status_code=500, detail=f"Extraction failed: {exc}") from exc


@router.post("/index", response_model=IndexDocumentResponse)
async def index_document_endpoint(payload: IndexDocumentRequest) -> IndexDocumentResponse:
    """Generate embeddings for processed chunks and store them in ChromaDB."""
    processed_path = Path(payload.processed_path)
    if not processed_path.exists():
        raise HTTPException(status_code=404, detail="Processed document file not found.")

    raw = json.loads(processed_path.read_text(encoding="utf-8"))
    chunks = [DocumentChunk(**item) for item in raw.get("chunks", [])]
    if not chunks:
        return IndexDocumentResponse(
            collection_name=payload.collection_name,
            document_id=payload.document_id,
            indexed_chunks=0,
            embedding_provider=payload.embedding_provider,
            embedding_model=payload.embedding_model,
        )

    embedding_service = EmbeddingService()
    vector_store = VectorStoreService()

    try:
        vectors = await embedding_service.embed_texts(
            texts=[chunk.content for chunk in chunks],
            provider=payload.embedding_provider,
            model_name=payload.embedding_model,
        )
    except EmbeddingError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    indexed_count = vector_store.upsert_document_chunks(
        collection_name=payload.collection_name,
        document_id=payload.document_id,
        chunks=chunks,
        embeddings=vectors,
    )

    return IndexDocumentResponse(
        collection_name=payload.collection_name,
        document_id=payload.document_id,
        indexed_chunks=indexed_count,
        embedding_provider=payload.embedding_provider,
        embedding_model=payload.embedding_model,
    )


@router.delete("/index/{collection_name}/document/{document_id}")
async def delete_indexed_document(collection_name: str, document_id: str) -> dict[str, Any]:
    """Remove a document's vectors from a ChromaDB collection."""
    vector_store = VectorStoreService()
    vector_store.delete_document_chunks(collection_name=collection_name, document_id=document_id)
    return {"deleted": True, "collection_name": collection_name, "document_id": document_id}


@router.delete("/index/{collection_name}")
async def delete_collection_endpoint(collection_name: str) -> dict[str, Any]:
    """Delete an entire ChromaDB collection."""
    vector_store = VectorStoreService()
    vector_store.delete_collection(collection_name=collection_name)
    return {"deleted": True, "collection_name": collection_name}


@router.get("/collections/{collection_name}/chunks")
async def list_collection_chunks(
    collection_name: str,
    document_id: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    """Inspect indexed chunks and metadata stored in ChromaDB."""
    vector_store = VectorStoreService()
    chunks = vector_store.list_chunks(
        collection_name=collection_name,
        document_id=document_id,
        limit=min(limit, 200),
    )
    return {"collection_name": collection_name, "count": len(chunks), "chunks": chunks}


@router.post("/search", response_model=SearchResponse)
async def semantic_search_endpoint(payload: SearchRequest) -> SearchResponse:
    """Run semantic similarity search against a ChromaDB collection."""
    embedding_service = EmbeddingService()
    vector_store = VectorStoreService()

    try:
        query_vector = await embedding_service.embed_query(
            query=payload.query,
            provider=payload.embedding_provider,
            model_name=payload.embedding_model,
        )
    except EmbeddingError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    results = vector_store.search(
        collection_name=payload.collection_name,
        query_embedding=query_vector,
        top_k=payload.top_k,
        document_ids=payload.document_ids,
    )
    return SearchResponse(collection_name=payload.collection_name, query=payload.query, results=results)


@router.post("/chat", response_model=ChatResponse)
async def rag_chat_endpoint(payload: ChatRequest) -> ChatResponse:
    """Retrieve grounded passages from ChromaDB and synthesize an Ollama RAG response."""
    embedding_service = EmbeddingService()
    vector_store = VectorStoreService()
    rag_service = GroundedRagService()

    try:
        query_vector = await embedding_service.embed_query(
            query=payload.question,
            provider=payload.embedding_provider,
            model_name=payload.embedding_model,
        )
    except EmbeddingError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    retrieved = vector_store.search(
        collection_name=payload.collection_name,
        query_embedding=query_vector,
        top_k=payload.top_k,
        document_ids=payload.document_ids,
    )

    result = await rag_service.answer_question(
        question=payload.question,
        retrieved_chunks=retrieved,
        history=payload.history,
        llm_model=payload.llm_model,
    )
    return ChatResponse(**result)


@router.post("/validate", response_model=ValidationResponse)
async def validate_maintenance_endpoint(payload: ValidationRequest) -> ValidationResponse:
    """Compare technical manual requirements against Excel maintenance register records."""
    validator = MaintenanceValidationService()
    try:
        return await validator.validate_documents(
            manual_document_id=payload.manual_document_id,
            manual_processed_path=payload.manual_processed_path,
            register_document_id=payload.register_document_id,
            register_processed_path=payload.register_processed_path,
            llm_model=payload.llm_model,
            use_llm_enrichment=payload.use_llm_enrichment,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Validation run failed")
        raise HTTPException(status_code=500, detail=f"Validation failed: {exc}") from exc

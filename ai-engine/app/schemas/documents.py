from typing import Any, Literal
from pydantic import BaseModel, Field


class ExtractedPage(BaseModel):
    """Normalized text and tables extracted from a single PDF page."""

    page_number: int
    text: str
    tables: list[list[list[str]]] = Field(default_factory=list)


class ExtractedRow(BaseModel):
    """Single normalized row extracted from an Excel worksheet."""

    sheet_name: str
    row_number: int
    values: dict[str, Any]
    summary_text: str


class ExtractedSheet(BaseModel):
    """Normalized worksheet extracted from an Excel workbook."""

    sheet_name: str
    headers: list[str]
    row_count: int
    rows: list[ExtractedRow] = Field(default_factory=list)


class DocumentChunk(BaseModel):
    """Chunk with full provenance metadata for vector indexing and citations."""

    chunk_id: str
    document_id: str
    filename: str
    document_type: Literal["PDF", "XLSX"]
    content: str
    page_number: int | None = None
    sheet_name: str | None = None
    row_number: int | None = None
    row_end: int | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class ExtractionRequest(BaseModel):
    """Internal API request to extract and chunk an uploaded file."""

    document_id: str
    filename: str
    file_path: str
    document_type: Literal["PDF", "XLSX"]


class ExtractionResponse(BaseModel):
    """Structured output returned after document extraction and chunking."""

    document_id: str
    document_type: Literal["PDF", "XLSX"]
    processed_path: str
    page_count: int = 0
    sheet_count: int = 0
    row_count: int = 0
    chunk_count: int = 0
    summary: str
    preview_chunks: list[DocumentChunk] = Field(default_factory=list)


class IndexDocumentRequest(BaseModel):
    """Internal request to embed and index processed chunks into a ChromaDB collection."""

    collection_name: str
    document_id: str
    processed_path: str
    embedding_provider: Literal["sentence_transformers", "ollama"] = "sentence_transformers"
    embedding_model: str = "all-MiniLM-L6-v2"


class IndexDocumentResponse(BaseModel):
    """Result returned after indexing a document into ChromaDB."""

    collection_name: str
    document_id: str
    indexed_chunks: int
    embedding_provider: str
    embedding_model: str


class SearchRequest(BaseModel):
    """Semantic search request against a ChromaDB collection."""

    collection_name: str
    query: str
    top_k: int = Field(default=6, ge=1, le=20)
    document_ids: list[str] | None = None
    embedding_provider: Literal["sentence_transformers", "ollama"] = "sentence_transformers"
    embedding_model: str = "all-MiniLM-L6-v2"


class SearchResultItem(BaseModel):
    """Single retrieved chunk with similarity score and source provenance."""

    chunk_id: str
    document_id: str
    filename: str
    document_type: str
    content: str
    score: float
    page_number: int | None = None
    sheet_name: str | None = None
    row_number: int | None = None
    row_end: int | None = None


class SearchResponse(BaseModel):
    """Response payload for semantic search queries."""

    collection_name: str
    query: str
    results: list[SearchResultItem] = Field(default_factory=list)


class ChatMessageInput(BaseModel):
    """Prior conversation message used for context-aware RAG replies."""

    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    """Internal RAG chat request sent from the Express backend."""

    collection_name: str
    question: str
    history: list[ChatMessageInput] = Field(default_factory=list)
    document_ids: list[str] | None = None
    llm_model: str | None = None
    embedding_provider: Literal["sentence_transformers", "ollama"] = "sentence_transformers"
    embedding_model: str = "all-MiniLM-L6-v2"
    top_k: int = Field(default=6, ge=1, le=15)


class CitationItem(BaseModel):
    """Source citation referencing an exact PDF page or Excel sheet/row."""

    source_index: int
    chunk_id: str
    document_id: str
    filename: str
    document_type: str
    page_number: int | None = None
    sheet_name: str | None = None
    row_number: int | None = None
    row_end: int | None = None
    score: float
    excerpt: str


class RetrievalInfo(BaseModel):
    """Diagnostics explaining retrieval confidence and model execution."""

    found_in_documents: bool
    confidence: Literal["high", "medium", "low", "none"]
    retrieved_count: int
    relevant_count: int = 0
    top_score: float | None = None
    llm_model: str
    ollama_used: bool


class ChatResponse(BaseModel):
    """Grounded RAG answer with citations and retrieval diagnostics."""

    answer: str
    citations: list[CitationItem] = Field(default_factory=list)
    retrieval_info: RetrievalInfo


class ValidationRequest(BaseModel):
    """Internal request to compare a technical manual against an Excel maintenance register."""

    manual_document_id: str
    manual_processed_path: str
    register_document_id: str
    register_processed_path: str
    llm_model: str | None = None
    use_llm_enrichment: bool = True


class ValidationFindingResult(BaseModel):
    """Single maintenance compliance discrepancy detected by the validator."""

    category: Literal[
        "MISSING_MAINTENANCE",
        "OVERDUE_INSPECTION",
        "INCORRECT_VALUE",
        "CONFLICTING_RECORD",
        "MISSING_EVIDENCE",
    ]
    severity: Literal["HIGH", "MEDIUM", "LOW"]
    asset_name: str
    requirement_text: str
    actual_record_text: str
    difference_text: str
    source_reference: dict[str, Any]
    ai_explanation: str


class ValidationResponse(BaseModel):
    """Aggregated result of a manual-vs-register compliance validation run."""

    manual_document_id: str
    register_document_id: str
    total_requirements_checked: int
    total_records_checked: int
    findings: list[ValidationFindingResult] = Field(default_factory=list)
    summary: dict[str, Any] = Field(default_factory=dict)

import logging
from typing import Any

from app.core.config import get_settings
from app.schemas.documents import (
    ChatMessageInput,
    CitationItem,
    RetrievalInfo,
    SearchResultItem,
)
from app.services.ollama_client import (
    OllamaClient,
    OllamaModelNotFoundError,
    OllamaUnavailableError,
)

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are DocuPilot AI, an enterprise industrial maintenance assistant.
Answer the user's question strictly using ONLY the provided document excerpts.
Rules:
1. Do NOT invent facts, numbers, equipment IDs, dates, or citations.
2. Cite sources inline using [Source N] matching the provided excerpts.
3. If the provided excerpts do not contain enough evidence to answer the question, reply clearly:
   "I could not find sufficient information in the uploaded documents to answer this question."
4. When asked for a name, email, phone, location, or other contact/profile detail, return the exact
   value found in the excerpts (do not answer with the assistant's own name).
5. Keep answers concise, technical, and actionable for maintenance engineers."""


def _format_source_header(index: int, item: SearchResultItem) -> str:
    if item.document_type == "PDF" and item.page_number is not None:
        return f"[Source {index}: {item.filename} | Page {item.page_number}]"
    if item.document_type == "XLSX" and item.sheet_name is not None:
        row_label = (
            f"Row {item.row_number}"
            if item.row_end is None or item.row_end == item.row_number
            else f"Rows {item.row_number}-{item.row_end}"
        )
        return f"[Source {index}: {item.filename} | Sheet '{item.sheet_name}', {row_label}]"
    return f"[Source {index}: {item.filename}]"


def _compute_confidence(
    results: list[SearchResultItem], min_score: float
) -> tuple[bool, str, float | None]:
    if not results:
        return False, "none", None
    top_score = max(item.score for item in results)
    if top_score < min_score:
        return False, "none", top_score
    if top_score >= 0.65:
        return True, "high", top_score
    if top_score >= 0.4:
        return True, "medium", top_score
    return True, "low", top_score


class GroundedRagService:
    """Orchestrates grounded RAG answering over retrieved document chunks via Ollama."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.ollama_client = OllamaClient(settings=self.settings)

    async def answer_question(
        self,
        question: str,
        retrieved_chunks: list[SearchResultItem],
        history: list[ChatMessageInput],
        llm_model: str | None = None,
    ) -> dict[str, Any]:
        """Generate a citation-backed response using only retrieved passages."""
        target_model = llm_model or self.settings.ollama_llm_model
        min_score = self.settings.min_relevance_score
        relevant_chunks = [c for c in retrieved_chunks if c.score >= min_score]
        found, confidence, top_score = _compute_confidence(retrieved_chunks, min_score)

        if not found or not relevant_chunks:
            return {
                "answer": (
                    "I could not find relevant information in the selected knowledge base documents "
                    "to answer this question. Try rephrasing the question, or verify that the relevant "
                    "documents are indexed in this collection."
                ),
                "citations": [],
                "retrieval_info": RetrievalInfo(
                    found_in_documents=False,
                    confidence="none",
                    retrieved_count=len(retrieved_chunks),
                    relevant_count=len(relevant_chunks),
                    top_score=top_score,
                    llm_model=target_model,
                    ollama_used=False,
                ),
            }

        # The query is on-topic, so pass the full retrieved passage set to the model.
        # Narrow documents (e.g. a resume) often place key facts such as a name or
        # contact detail in a chunk that scores just below the threshold for short
        # identity questions like "name" or "who are you".
        context_chunks = retrieved_chunks

        citations = [
            CitationItem(
                source_index=idx,
                chunk_id=item.chunk_id,
                document_id=item.document_id,
                filename=item.filename,
                document_type=item.document_type,
                page_number=item.page_number,
                sheet_name=item.sheet_name,
                row_number=item.row_number,
                row_end=item.row_end,
                score=item.score,
                excerpt=item.content[:400],
            )
            for idx, item in enumerate(context_chunks, start=1)
        ]

        context_blocks = [
            f"{_format_source_header(idx, chunk)}\n{chunk.content}"
            for idx, chunk in enumerate(context_chunks, start=1)
        ]
        context_text = "\n\n---\n\n".join(context_blocks)

        messages: list[dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]
        for prior in history[-6:]:
            messages.append({"role": prior.role, "content": prior.content})

        messages.append(
            {
                "role": "user",
                "content": (
                    f"Document Excerpts:\n{context_text}\n\n"
                    f"Question: {question}\n\n"
                    "Provide a grounded answer citing [Source N] for every factual claim."
                ),
            }
        )

        try:
            completion = await self.ollama_client.generate_chat_completion(
                messages=messages,
                model=target_model,
                temperature=0.1,
            )
            answer_text = str(completion.get("message", {}).get("content", "")).strip()
            if not answer_text:
                answer_text = (
                    "Ollama returned an empty response. Review the retrieved source passages below."
                )

            return {
                "answer": answer_text,
                "citations": citations,
                "retrieval_info": RetrievalInfo(
                    found_in_documents=True,
                    confidence=confidence,  # type: ignore[arg-type]
                    retrieved_count=len(retrieved_chunks),
                    relevant_count=len(relevant_chunks),
                    top_score=top_score,
                    llm_model=target_model,
                    ollama_used=True,
                ),
            }
        except (OllamaUnavailableError, OllamaModelNotFoundError) as exc:
            logger.warning("Ollama unavailable during RAG chat (%s): %s", target_model, exc)
            fallback_summary = "\n".join(
                f"- {_format_source_header(c.source_index, item)} {item.content[:220]}..."
                for c, item in zip(citations[:3], context_chunks[:3])
            )
            return {
                "answer": (
                    f"Relevant document passages were retrieved, but local Ollama inference could not run ({exc}). "
                    "Start Ollama or select an installed model in Settings to synthesize a full natural-language answer.\n\n"
                    f"Top retrieved evidence:\n{fallback_summary}"
                ),
                "citations": citations,
                "retrieval_info": RetrievalInfo(
                    found_in_documents=True,
                    confidence=confidence,  # type: ignore[arg-type]
                    retrieved_count=len(retrieved_chunks),
                    relevant_count=len(relevant_chunks),
                    top_score=top_score,
                    llm_model=target_model,
                    ollama_used=False,
                ),
            }

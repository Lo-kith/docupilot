import logging
import re

from app.schemas.documents import DocumentChunk, ExtractedPage, ExtractedSheet

logger = logging.getLogger(__name__)


def _split_text_with_overlap(text: str, chunk_size: int = 900, overlap: int = 150) -> list[str]:
    """Split text into bounded chunks preferring paragraph or sentence boundaries."""
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    text_length = len(cleaned)

    while start < text_length:
        end = min(start + chunk_size, text_length)
        if end < text_length:
            # Prefer breaking on newline or sentence end within the latter half of the chunk
            search_window = cleaned[start + (chunk_size // 2) : end]
            newline_pos = search_window.rfind("\n")
            period_pos = search_window.rfind(". ")
            best_offset = max(newline_pos, period_pos)
            if best_offset != -1:
                end = start + (chunk_size // 2) + best_offset + 1

        segment = cleaned[start:end].strip()
        if segment:
            chunks.append(segment)

        if end >= text_length:
            break
        start = max(end - overlap, start + 1)

    return chunks


def chunk_pdf_pages(
    document_id: str,
    filename: str,
    pages: list[ExtractedPage],
    chunk_size: int = 900,
    chunk_overlap: int = 150,
) -> list[DocumentChunk]:
    """Split extracted PDF pages into chunks while preserving exact page provenance."""
    all_chunks: list[DocumentChunk] = []

    for page in pages:
        segments = _split_text_with_overlap(page.text, chunk_size=chunk_size, overlap=chunk_overlap)
        for segment_index, segment in enumerate(segments, start=1):
            chunk_id = f"{document_id}_p{page.page_number}_c{segment_index}"
            all_chunks.append(
                DocumentChunk(
                    chunk_id=chunk_id,
                    document_id=document_id,
                    filename=filename,
                    document_type="PDF",
                    content=segment,
                    page_number=page.page_number,
                    metadata={
                        "document_id": document_id,
                        "filename": filename,
                        "document_type": "PDF",
                        "page_number": page.page_number,
                        "chunk_id": chunk_id,
                    },
                )
            )

    logger.debug("Created %d PDF chunks for document %s", len(all_chunks), document_id)
    return all_chunks


def _sanitize_identifier(raw: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]+", "_", raw).strip("_") or "sheet"


def chunk_excel_sheets(
    document_id: str,
    filename: str,
    sheets: list[ExtractedSheet],
    rows_per_chunk: int = 1,
) -> list[DocumentChunk]:
    """Convert extracted Excel rows into traceable chunks with exact sheet and row metadata.

    Using rows_per_chunk=1 by default guarantees exact single-row citations in RAG responses
    and crisp row-level matching during maintenance validation.
    """
    all_chunks: list[DocumentChunk] = []

    for sheet in sheets:
        safe_sheet = _sanitize_identifier(sheet.sheet_name)
        rows = sheet.rows

        for idx in range(0, len(rows), rows_per_chunk):
            group = rows[idx : idx + rows_per_chunk]
            if not group:
                continue

            row_start = group[0].row_number
            row_end = group[-1].row_number
            row_lines = [f"[Row {row.row_number}] {row.summary_text}" for row in group]
            content = (
                f"Worksheet: {sheet.sheet_name}\n"
                f"Columns: {', '.join(sheet.headers)}\n"
                + "\n".join(row_lines)
            )

            chunk_id = f"{document_id}_{safe_sheet}_r{row_start}_{row_end}"
            all_chunks.append(
                DocumentChunk(
                    chunk_id=chunk_id,
                    document_id=document_id,
                    filename=filename,
                    document_type="XLSX",
                    content=content,
                    sheet_name=sheet.sheet_name,
                    row_number=row_start,
                    row_end=row_end,
                    metadata={
                        "document_id": document_id,
                        "filename": filename,
                        "document_type": "XLSX",
                        "sheet_name": sheet.sheet_name,
                        "row_number": row_start,
                        "row_end": row_end,
                        "chunk_id": chunk_id,
                    },
                )
            )

    logger.debug("Created %d Excel chunks for document %s", len(all_chunks), document_id)
    return all_chunks

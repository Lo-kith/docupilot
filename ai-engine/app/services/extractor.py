import json
import logging
from pathlib import Path
from typing import Any, Literal

import fitz  # PyMuPDF
from openpyxl import load_workbook

from app.core.config import get_settings
from app.schemas.documents import (
    DocumentChunk,
    ExtractedPage,
    ExtractedRow,
    ExtractedSheet,
    ExtractionResponse,
)
from app.services.chunker import chunk_excel_sheets, chunk_pdf_pages

logger = logging.getLogger(__name__)

MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024  # 50 MB


class DocumentExtractionError(Exception):
    """Raised when a document cannot be validated or extracted safely."""


def validate_document_file(file_path: Path, document_type: Literal["PDF", "XLSX"]) -> None:
    """Verify file existence, allowed extension, and size before parsing."""
    if not file_path.exists() or not file_path.is_file():
        raise DocumentExtractionError(f"Uploaded file was not found at {file_path}")

    file_size = file_path.stat().st_size
    if file_size == 0:
        raise DocumentExtractionError("Uploaded file is empty (0 bytes).")
    if file_size > MAX_FILE_SIZE_BYTES:
        raise DocumentExtractionError("Uploaded file exceeds the 50 MB processing limit.")

    suffix = file_path.suffix.lower()
    if document_type == "PDF" and suffix != ".pdf":
        raise DocumentExtractionError(f"Expected a .pdf file but received '{suffix}'.")
    if document_type == "XLSX" and suffix != ".xlsx":
        raise DocumentExtractionError(
            f"Expected a macro-free .xlsx workbook but received '{suffix}'."
        )


def _normalize_whitespace(raw_text: str) -> str:
    """Normalize line breaks and excessive spaces without losing tabular structure."""
    lines = [line.strip() for line in raw_text.splitlines()]
    non_empty_lines = [line for line in lines if line]
    return "\n".join(non_empty_lines)


def _format_table_as_text(table_rows: list[list[str]]) -> str:
    """Format an extracted PDF table as readable pipe-delimited rows."""
    formatted_lines: list[str] = []
    for row in table_rows:
        cleaned_cells = [cell.replace("\n", " ").strip() for cell in row]
        if any(cleaned_cells):
            formatted_lines.append(" | ".join(cleaned_cells))
    return "\n".join(formatted_lines)


def extract_pdf(file_path: Path) -> list[ExtractedPage]:
    """Extract text and tables from each page of a PDF file using PyMuPDF."""
    pages: list[ExtractedPage] = []
    logger.info("Extracting PDF document: %s", file_path.name)

    with fitz.open(str(file_path)) as pdf_document:
        for page_index, page in enumerate(pdf_document, start=1):
            raw_text = page.get_text("text") or ""
            extracted_tables: list[list[list[str]]] = []

            try:
                table_finder = page.find_tables()
                for table in table_finder.tables:
                    raw_rows = table.extract()
                    normalized_rows = [
                        [str(cell).strip() if cell is not None else "" for cell in row]
                        for row in raw_rows
                        if row
                    ]
                    if normalized_rows:
                        extracted_tables.append(normalized_rows)
            except Exception as exc:
                logger.debug("Table extraction fallback on page %d: %s", page_index, exc)

            combined_parts = [_normalize_whitespace(raw_text)]
            for idx, table_rows in enumerate(extracted_tables, start=1):
                table_text = _format_table_as_text(table_rows)
                if table_text:
                    combined_parts.append(f"[Table {idx}]\n{table_text}")

            normalized_text = "\n\n".join(part for part in combined_parts if part)
            pages.append(
                ExtractedPage(
                    page_number=page_index,
                    text=normalized_text,
                    tables=extracted_tables,
                )
            )

    logger.info("Extracted %d page(s) from PDF %s", len(pages), file_path.name)
    return pages


def _stringify_cell(value: Any) -> str:
    """Convert Excel cell value into a clean string without executing formulas/macros."""
    if value is None:
        return ""
    return str(value).strip()


def extract_excel(file_path: Path) -> list[ExtractedSheet]:
    """Extract sheets, headers, and rows from an XLSX workbook safely (read_only, data_only)."""
    sheets: list[ExtractedSheet] = []
    logger.info("Extracting Excel workbook: %s", file_path.name)

    workbook = load_workbook(filename=str(file_path), read_only=True, data_only=True)
    try:
        for sheet_name in workbook.sheetnames:
            worksheet = workbook[sheet_name]
            raw_rows = list(worksheet.iter_rows(values_only=True))
            if not raw_rows:
                continue

            # Find first non-empty row as header row
            header_row_idx = 0
            headers: list[str] = []
            for idx, row_values in enumerate(raw_rows):
                cleaned = [_stringify_cell(cell) for cell in row_values]
                if any(cleaned):
                    header_row_idx = idx
                    headers = [
                        col if col else f"Column_{col_idx + 1}"
                        for col_idx, col in enumerate(cleaned)
                    ]
                    break

            if not headers:
                continue

            extracted_rows: list[ExtractedRow] = []
            for row_offset, row_values in enumerate(raw_rows[header_row_idx + 1 :], start=header_row_idx + 2):
                cleaned_values = [_stringify_cell(cell) for cell in row_values]
                if not any(cleaned_values):
                    continue

                row_dict: dict[str, Any] = {}
                summary_pairs: list[str] = []
                for col_idx, header in enumerate(headers):
                    cell_text = cleaned_values[col_idx] if col_idx < len(cleaned_values) else ""
                    row_dict[header] = cell_text
                    if cell_text:
                        summary_pairs.append(f"{header}: {cell_text}")

                extracted_rows.append(
                    ExtractedRow(
                        sheet_name=sheet_name,
                        row_number=row_offset,
                        values=row_dict,
                        summary_text="; ".join(summary_pairs),
                    )
                )

            sheets.append(
                ExtractedSheet(
                    sheet_name=sheet_name,
                    headers=headers,
                    row_count=len(extracted_rows),
                    rows=extracted_rows,
                )
            )
    finally:
        workbook.close()

    logger.info("Extracted %d sheet(s) from Excel %s", len(sheets), file_path.name)
    return sheets


def extract_and_save_document(
    document_id: str,
    filename: str,
    file_path_str: str,
    document_type: Literal["PDF", "XLSX"],
) -> ExtractionResponse:
    """Run full extraction + chunking pipeline and persist normalized JSON to storage/processed."""
    settings = get_settings()
    source_path = Path(file_path_str)
    validate_document_file(source_path, document_type)

    processed_dir = Path(settings.storage_root).resolve() / "processed"
    processed_dir.mkdir(parents=True, exist_ok=True)
    processed_path = processed_dir / f"{document_id}.json"

    pages: list[ExtractedPage] = []
    sheets: list[ExtractedSheet] = []
    chunks: list[DocumentChunk] = []

    if document_type == "PDF":
        pages = extract_pdf(source_path)
        chunks = chunk_pdf_pages(document_id=document_id, filename=filename, pages=pages)
        total_chars = sum(len(p.text) for p in pages)
        summary = f"Extracted {len(pages)} PDF page(s) and {len(chunks)} searchable chunk(s) ({total_chars} chars)."
        total_rows = 0
    else:
        sheets = extract_excel(source_path)
        chunks = chunk_excel_sheets(document_id=document_id, filename=filename, sheets=sheets)
        total_rows = sum(s.row_count for s in sheets)
        summary = f"Extracted {len(sheets)} worksheet(s), {total_rows} row(s), and {len(chunks)} searchable chunk(s)."

    processed_payload = {
        "document_id": document_id,
        "filename": filename,
        "document_type": document_type,
        "page_count": len(pages),
        "sheet_count": len(sheets),
        "row_count": total_rows,
        "chunk_count": len(chunks),
        "summary": summary,
        "pages": [page.model_dump() for page in pages],
        "sheets": [sheet.model_dump() for sheet in sheets],
        "chunks": [chunk.model_dump() for chunk in chunks],
    }

    processed_path.write_text(json.dumps(processed_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("Saved normalized extraction artifact to %s", processed_path)

    return ExtractionResponse(
        document_id=document_id,
        document_type=document_type,
        processed_path=str(processed_path),
        page_count=len(pages),
        sheet_count=len(sheets),
        row_count=total_rows,
        chunk_count=len(chunks),
        summary=summary,
        preview_chunks=chunks[:8],
    )

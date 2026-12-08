import json
from pathlib import Path
from unittest.mock import AsyncMock, patch

import fitz
import openpyxl
import pytest

from app.schemas.documents import SearchResultItem
from app.services.extractor import extract_and_save_document
from app.services.llm_service import GroundedRagService
from app.services.ollama_client import OllamaUnavailableError
from app.services.validator import MaintenanceValidationService


def _create_sample_pdf(path: Path) -> None:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        "Industrial Motor Maintenance Manual\n"
        "1. Inspect the drive motor every 500 operating hours and record inspector sign-off.\n"
        "2. Replace hydraulic filter every 1000 operating hours.\n",
    )
    doc.save(str(path))
    doc.close()


def _create_sample_xlsx(path: Path) -> None:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "MaintenanceLog"
    ws.append(["Asset", "Task", "Operating Hours", "Status", "Inspector Evidence"])
    ws.append(["Drive Motor M-101", "Routine Inspection", 700, "Completed", ""])
    wb.save(str(path))


def test_pdf_and_excel_extraction_and_validation(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify real PDF + XLSX extraction, provenance metadata, and maintenance validation."""
    monkeypatch.setenv("STORAGE_ROOT", str(tmp_path))
    from app.core.config import get_settings

    get_settings.cache_clear()

    pdf_path = tmp_path / "manual.pdf"
    xlsx_path = tmp_path / "register.xlsx"
    _create_sample_pdf(pdf_path)
    _create_sample_xlsx(xlsx_path)

    pdf_result = extract_and_save_document(
        document_id="doc_pdf_test",
        filename="manual.pdf",
        file_path_str=str(pdf_path),
        document_type="PDF",
    )
    assert pdf_result.page_count == 1
    assert pdf_result.chunk_count >= 1
    assert pdf_result.preview_chunks[0].page_number == 1

    xlsx_result = extract_and_save_document(
        document_id="doc_xlsx_test",
        filename="register.xlsx",
        file_path_str=str(xlsx_path),
        document_type="XLSX",
    )
    assert xlsx_result.sheet_count == 1
    assert xlsx_result.row_count == 1
    assert xlsx_result.preview_chunks[0].sheet_name == "MaintenanceLog"
    assert xlsx_result.preview_chunks[0].row_number == 2

    # Run validation comparing the extracted manual vs register
    import asyncio

    validator = MaintenanceValidationService()
    validation = asyncio.run(
        validator.validate_documents(
            manual_document_id="doc_pdf_test",
            manual_processed_path=pdf_result.processed_path,
            register_document_id="doc_xlsx_test",
            register_processed_path=xlsx_result.processed_path,
            use_llm_enrichment=False,
        )
    )

    categories = {f.category for f in validation.findings}
    assert "OVERDUE_INSPECTION" in categories
    assert "MISSING_EVIDENCE" in categories
    assert "MISSING_MAINTENANCE" in categories  # hydraulic filter is missing in register

    overdue = next(f for f in validation.findings if f.category == "OVERDUE_INSPECTION")
    assert "200 hours overdue" in overdue.difference_text
    assert overdue.source_reference["manual"]["pageNumber"] == 1
    assert overdue.source_reference["register"]["sheetName"] == "MaintenanceLog"
    assert overdue.source_reference["register"]["rowNumber"] == 2

    # Verify saved processed JSON is valid
    saved_json = json.loads(Path(pdf_result.processed_path).read_text(encoding="utf-8"))
    assert saved_json["document_id"] == "doc_pdf_test"


def test_grounded_rag_returns_not_found_when_no_evidence() -> None:
    """RAG service refuses to invent facts when retrieved chunks fall below threshold."""
    import asyncio

    rag = GroundedRagService()
    low_score_chunks = [
        SearchResultItem(
            chunk_id="c1",
            document_id="d1",
            filename="manual.pdf",
            document_type="PDF",
            content="Unrelated cover page",
            score=0.05,
            page_number=1,
        )
    ]

    reply = asyncio.run(
        rag.answer_question(
            question="What is the nuclear reactor core temperature?",
            retrieved_chunks=low_score_chunks,
            history=[],
        )
    )
    assert reply["retrieval_info"].found_in_documents is False
    assert reply["retrieval_info"].relevant_count == 0
    assert reply["retrieval_info"].retrieved_count == 1
    assert reply["citations"] == []


def test_grounded_rag_accepts_borderline_relevance_by_default() -> None:
    """The default 0.15 threshold answers borderline chunks (e.g. short queries)."""
    import asyncio

    rag = GroundedRagService()
    borderline_chunks = [
        SearchResultItem(
            chunk_id="c3",
            document_id="d2",
            filename="resume.pdf",
            document_type="PDF",
            content="Frontend Developer with React and TypeScript experience.",
            score=0.20,
            page_number=1,
        )
    ]

    with patch.object(
        rag.ollama_client,
        "generate_chat_completion",
        new=AsyncMock(return_value={"message": {"content": "Frontend Developer [Source 1]"}}),
    ):
        reply = asyncio.run(
            rag.answer_question(
                question="role",
                retrieved_chunks=borderline_chunks,
                history=[],
            )
        )

    assert reply["retrieval_info"].found_in_documents is True
    assert reply["retrieval_info"].relevant_count == 1
    assert reply["retrieval_info"].ollama_used is True
    assert len(reply["citations"]) == 1


def test_grounded_rag_surfaces_citations_when_ollama_offline() -> None:
    """When Ollama is offline, RAG still returns grounded citations and explicit diagnostic."""
    import asyncio

    rag = GroundedRagService()
    relevant_chunks = [
        SearchResultItem(
            chunk_id="c2",
            document_id="d1",
            filename="manual.pdf",
            document_type="PDF",
            content="Inspect motor bearings every 500 operating hours.",
            score=0.82,
            page_number=4,
        )
    ]

    with patch.object(
        rag.ollama_client,
        "generate_chat_completion",
        new=AsyncMock(side_effect=OllamaUnavailableError("Ollama offline")),
    ):
        reply = asyncio.run(
            rag.answer_question(
                question="How often should motor bearings be inspected?",
                retrieved_chunks=relevant_chunks,
                history=[],
            )
        )

    assert reply["retrieval_info"].found_in_documents is True
    assert reply["retrieval_info"].ollama_used is False
    assert len(reply["citations"]) == 1
    assert reply["citations"][0].page_number == 4

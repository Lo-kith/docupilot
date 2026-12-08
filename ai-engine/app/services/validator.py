import json
import logging
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.schemas.documents import ValidationFindingResult, ValidationResponse
from app.services.ollama_client import OllamaClient, OllamaClientError

logger = logging.getLogger(__name__)

HOURS_INTERVAL_PATTERN = re.compile(
    r"(?:every|interval(?:\s+of)?|at|max(?:imum)?)\s*(\d{2,6})\s*(?:operating\s*)?(?:hours?|hrs?)",
    re.IGNORECASE,
)
DAYS_INTERVAL_PATTERN = re.compile(
    r"(?:every|interval(?:\s+of)?)\s*(\d{1,4})\s*(?:days?|months?|weeks?)",
    re.IGNORECASE,
)
EQUIPMENT_KEYWORDS = [
    "motor",
    "bearing",
    "pump",
    "compressor",
    "gearbox",
    "filter",
    "valve",
    "belt",
    "turbine",
    "conveyor",
    "hydraulic",
    "seal",
    "coolant",
    "lubrication",
    "alignment",
    "sensor",
    "coupling",
    "fan",
    "boiler",
    "chiller",
]


@dataclass
class ManualRequirement:
    """Structured maintenance rule parsed from a technical PDF manual."""

    asset_keyword: str
    requirement_text: str
    max_hours: int | None
    interval_label: str | None
    page_number: int | None
    filename: str
    requires_evidence: bool


def _load_processed_json(processed_path: str) -> dict[str, Any]:
    path = Path(processed_path)
    if not path.exists():
        raise FileNotFoundError(f"Processed artifact not found at {processed_path}")
    return json.loads(path.read_text(encoding="utf-8"))


def _extract_manual_requirements(manual_data: dict[str, Any]) -> list[ManualRequirement]:
    """Extract maintenance inspection and interval rules from PDF pages/chunks."""
    requirements: list[ManualRequirement] = []
    filename = str(manual_data.get("filename", "Manual.pdf"))
    pages = manual_data.get("pages", [])

    for page in pages:
        page_num = page.get("page_number")
        text = str(page.get("text", ""))
        for raw_line in text.splitlines():
            line = raw_line.strip()
            if len(line) < 12:
                continue

            lower = line.lower()
            has_action = any(
                verb in lower
                for verb in (
                    "inspect",
                    "check",
                    "replace",
                    "lubricate",
                    "calibrate",
                    "clean",
                    "service",
                    "verify",
                    "test",
                    "must",
                    "every",
                    "interval",
                )
            )
            if not has_action:
                continue

            hours_match = HOURS_INTERVAL_PATTERN.search(line)
            days_match = DAYS_INTERVAL_PATTERN.search(line)
            matched_asset = next((kw for kw in EQUIPMENT_KEYWORDS if kw in lower), "")
            if not matched_asset and not hours_match and not days_match:
                continue

            max_hours = int(hours_match.group(1)) if hours_match else None
            interval_label = (
                f"{max_hours} operating hours"
                if max_hours is not None
                else (days_match.group(0) if days_match else None)
            )
            requires_evidence = any(
                token in lower
                for token in ("sign-off", "signed", "evidence", "certificate", "report", "inspector", "log")
            )

            requirements.append(
                ManualRequirement(
                    asset_keyword=matched_asset or "equipment",
                    requirement_text=line[:320],
                    max_hours=max_hours,
                    interval_label=interval_label,
                    page_number=page_num,
                    filename=filename,
                    requires_evidence=requires_evidence,
                )
            )

    # Deduplicate similar requirements by asset + max_hours + prefix
    seen: set[tuple[str, int | None, str]] = set()
    unique: list[ManualRequirement] = []
    for req in requirements:
        key = (req.asset_keyword, req.max_hours, req.requirement_text[:60].lower())
        if key not in seen:
            seen.add(key)
            unique.append(req)
    return unique[:50]


def _extract_numeric_hours(row_values: dict[str, Any], summary_text: str) -> int | None:
    """Find operating-hour readings in an Excel maintenance row."""
    for key, val in row_values.items():
        key_lower = key.lower()
        if any(token in key_lower for token in ("hour", "hrs", "runtime", "operating", "interval")):
            digits = re.findall(r"\d+(?:\.\d+)?", str(val))
            if digits:
                return int(float(digits[0]))

    match = re.search(r"(\d{2,6})\s*(?:operating\s*)?(?:hours?|hrs?)", summary_text, re.IGNORECASE)
    if match:
        return int(match.group(1))
    return None


def _row_has_missing_evidence(row_values: dict[str, Any]) -> str | None:
    """Check if inspector, sign-off, or evidence columns are blank or marked missing."""
    for key, val in row_values.items():
        key_lower = key.lower()
        val_str = str(val).strip()
        val_lower = val_str.lower()
        if any(token in key_lower for token in ("evidence", "sign", "inspector", "verified", "certificate", "proof")):
            if not val_str or val_lower in {"none", "n/a", "na", "missing", "pending", "-", "no"}:
                return f"Field '{key}' is '{val_str or 'empty'}'"
    return None


def _row_indicates_conflict(row_values: dict[str, Any], summary_text: str) -> str | None:
    """Detect internal record conflicts such as 'completed' status with empty date or failed reading."""
    lower = summary_text.lower()
    status_val = ""
    date_val = ""
    for key, val in row_values.items():
        k = key.lower()
        v = str(val).strip()
        if "status" in k:
            status_val = v.lower()
        if "date" in k:
            date_val = v.lower()

    if status_val in {"completed", "passed", "ok"} and (not date_val or date_val in {"none", "n/a", "tbd", "-"}):
        return "Marked completed/passed without a recorded completion date."
    if status_val in {"completed", "ok"} and any(word in lower for word in ("fail", "overdue", "broken", "leak", "fault")):
        return "Status is marked completed/ok while notes indicate an active fault or overdue state."
    return None


class MaintenanceValidationService:
    """Compares technical PDF manual requirements against Excel maintenance registers."""

    def __init__(self) -> None:
        self.ollama_client = OllamaClient()

    async def validate_documents(
        self,
        manual_document_id: str,
        manual_processed_path: str,
        register_document_id: str,
        register_processed_path: str,
        llm_model: str | None = None,
        use_llm_enrichment: bool = True,
    ) -> ValidationResponse:
        """Compare manual rules against actual register rows and emit structured findings."""
        manual_data = _load_processed_json(manual_processed_path)
        register_data = _load_processed_json(register_processed_path)

        requirements = _extract_manual_requirements(manual_data)
        register_filename = str(register_data.get("filename", "Register.xlsx"))
        sheets = register_data.get("sheets", [])

        all_rows: list[dict[str, Any]] = []
        for sheet in sheets:
            for row in sheet.get("rows", []):
                all_rows.append(row)

        findings: list[ValidationFindingResult] = []

        for req in requirements:
            matching_rows = [
                row
                for row in all_rows
                if req.asset_keyword == "equipment"
                or req.asset_keyword in str(row.get("summary_text", "")).lower()
            ]

            if not matching_rows:
                findings.append(
                    ValidationFindingResult(
                        category="MISSING_MAINTENANCE",
                        severity="HIGH",
                        asset_name=req.asset_keyword.title(),
                        requirement_text=req.requirement_text,
                        actual_record_text="No matching maintenance entry found in register.",
                        difference_text="Required maintenance task is absent from the Excel register.",
                        source_reference={
                            "manual": {
                                "documentId": manual_document_id,
                                "filename": req.filename,
                                "pageNumber": req.page_number,
                            },
                            "register": {
                                "documentId": register_document_id,
                                "filename": register_filename,
                                "sheetName": None,
                                "rowNumber": None,
                            },
                        },
                        ai_explanation=(
                            f"The technical manual ({req.filename}, Page {req.page_number}) specifies maintenance for "
                            f"'{req.asset_keyword}', but no corresponding row was found in {register_filename}."
                        ),
                    )
                )
                continue

            for row in matching_rows:
                sheet_name = row.get("sheet_name")
                row_number = row.get("row_number")
                row_values = row.get("values", {})
                summary_text = str(row.get("summary_text", ""))
                actual_hours = _extract_numeric_hours(row_values, summary_text)

                source_ref = {
                    "manual": {
                        "documentId": manual_document_id,
                        "filename": req.filename,
                        "pageNumber": req.page_number,
                    },
                    "register": {
                        "documentId": register_document_id,
                        "filename": register_filename,
                        "sheetName": sheet_name,
                        "rowNumber": row_number,
                    },
                }

                # 1. Check overdue / interval exceeded
                if req.max_hours is not None and actual_hours is not None and actual_hours > req.max_hours:
                    overdue_delta = actual_hours - req.max_hours
                    findings.append(
                        ValidationFindingResult(
                            category="OVERDUE_INSPECTION",
                            severity="HIGH" if overdue_delta >= req.max_hours * 0.25 else "MEDIUM",
                            asset_name=req.asset_keyword.title(),
                            requirement_text=req.requirement_text,
                            actual_record_text=summary_text[:320],
                            difference_text=(
                                f"Recorded at {actual_hours} hours vs. required maximum {req.max_hours} hours "
                                f"({overdue_delta} hours overdue)."
                            ),
                            source_reference=source_ref,
                            ai_explanation=(
                                f"Manual requires service every {req.max_hours} operating hours (Page {req.page_number}), "
                                f"whereas {register_filename} ({sheet_name}, Row {row_number}) logs {actual_hours} hours."
                            ),
                        )
                    )

                # 2. Check missing evidence
                missing_evidence_msg = _row_has_missing_evidence(row_values)
                if missing_evidence_msg:
                    findings.append(
                        ValidationFindingResult(
                            category="MISSING_EVIDENCE",
                            severity="MEDIUM",
                            asset_name=req.asset_keyword.title(),
                            requirement_text=req.requirement_text,
                            actual_record_text=summary_text[:320],
                            difference_text=missing_evidence_msg,
                            source_reference=source_ref,
                            ai_explanation=(
                                f"Maintenance record in {register_filename} ({sheet_name}, Row {row_number}) lacks "
                                f"verifiable sign-off or inspection evidence ({missing_evidence_msg})."
                            ),
                        )
                    )

                # 3. Check conflicting record state
                conflict_msg = _row_indicates_conflict(row_values, summary_text)
                if conflict_msg:
                    findings.append(
                        ValidationFindingResult(
                            category="CONFLICTING_RECORD",
                            severity="MEDIUM",
                            asset_name=req.asset_keyword.title(),
                            requirement_text=req.requirement_text,
                            actual_record_text=summary_text[:320],
                            difference_text=conflict_msg,
                            source_reference=source_ref,
                            ai_explanation=(
                                f"Conflicting values found in {register_filename} ({sheet_name}, Row {row_number}): {conflict_msg}"
                            ),
                        )
                    )

                # 4. Check explicit negative/overdue status text
                if any(flag in summary_text.lower() for flag in ("overdue", "missed", "failed", "incorrect")):
                    findings.append(
                        ValidationFindingResult(
                            category="INCORRECT_VALUE" if "incorrect" in summary_text.lower() else "OVERDUE_INSPECTION",
                            severity="HIGH",
                            asset_name=req.asset_keyword.title(),
                            requirement_text=req.requirement_text,
                            actual_record_text=summary_text[:320],
                            difference_text="Register row explicitly flags an overdue, missed, or failed maintenance state.",
                            source_reference=source_ref,
                            ai_explanation=(
                                f"Row {row_number} of '{sheet_name}' reports an adverse condition against the manual requirement."
                            ),
                        )
                    )

        # Deduplicate findings sharing identical category + row + requirement prefix
        deduped: list[ValidationFindingResult] = []
        seen_keys: set[tuple[str, str, Any, Any]] = set()
        for finding in findings:
            reg_ref = finding.source_reference.get("register", {})
            key = (
                finding.category,
                finding.requirement_text[:50],
                reg_ref.get("sheetName"),
                reg_ref.get("rowNumber"),
            )
            if key not in seen_keys:
                seen_keys.add(key)
                deduped.append(finding)

        # Optional Ollama executive summary enrichment (never blocks if Ollama is offline)
        llm_summary_note = "Rule-based comparison completed."
        if use_llm_enrichment and deduped:
            try:
                sample_lines = "\n".join(
                    f"- [{f.category} | {f.severity}] {f.asset_name}: {f.difference_text}"
                    for f in deduped[:8]
                )
                completion = await self.ollama_client.generate_chat_completion(
                    messages=[
                        {
                            "role": "system",
                            "content": "Summarize these industrial maintenance audit findings in 2 concise sentences without inventing facts.",
                        },
                        {"role": "user", "content": sample_lines},
                    ],
                    model=llm_model,
                    temperature=0.1,
                )
                generated = str(completion.get("message", {}).get("content", "")).strip()
                if generated:
                    llm_summary_note = generated
            except OllamaClientError as exc:
                logger.info("Skipping LLM validation summary enrichment (Ollama unavailable): %s", exc)

        by_category: dict[str, int] = {}
        by_severity: dict[str, int] = {}
        for f in deduped:
            by_category[f.category] = by_category.get(f.category, 0) + 1
            by_severity[f.severity] = by_severity.get(f.severity, 0) + 1

        return ValidationResponse(
            manual_document_id=manual_document_id,
            register_document_id=register_document_id,
            total_requirements_checked=len(requirements),
            total_records_checked=len(all_rows),
            findings=deduped,
            summary={
                "totalFindings": len(deduped),
                "byCategory": by_category,
                "bySeverity": by_severity,
                "executiveSummary": llm_summary_note,
            },
        )

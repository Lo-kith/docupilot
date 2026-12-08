"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Play,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  documentsApi,
  extractApiErrorMessage,
  validationApi,
} from "@/services/api";
import type {
  DocumentItem,
  FindingSeverity,
  FindingStatus,
  ValidationRunItem,
} from "@/types/api";

function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  const styles: Record<FindingSeverity, string> = {
    HIGH: "bg-red-50 text-red-700 border-red-200",
    MEDIUM: "bg-amber-50 text-amber-700 border-amber-200",
    LOW: "bg-slate-100 text-slate-700 border-slate-300",
  };
  return (
    <span className={cn("px-2 py-0.5 rounded text-[11px] font-medium border", styles[severity])}>
      {severity}
    </span>
  );
}

function ReviewStatusBadge({ status }: { status: FindingStatus }) {
  const styles: Record<FindingStatus, string> = {
    PENDING: "bg-slate-100 text-slate-700 border-slate-300",
    APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    REJECTED: "bg-red-50 text-red-700 border-red-200",
    MANUAL_REVIEW: "bg-blue-50 text-blue-700 border-blue-200",
  };
  return (
    <span className={cn("px-2 py-0.5 rounded-full text-[11px] font-medium border", styles[status])}>
      {status.replace("_", " ")}
    </span>
  );
}

export default function ValidationPage() {
  const [pdfDocs, setPdfDocs] = useState<DocumentItem[]>([]);
  const [xlsxDocs, setXlsxDocs] = useState<DocumentItem[]>([]);
  const [runs, setRuns] = useState<ValidationRunItem[]>([]);
  const [selectedRun, setSelectedRun] = useState<ValidationRunItem | null>(null);

  const [manualId, setManualId] = useState("");
  const [registerId, setRegisterId] = useState("");
  const [runName, setRunName] = useState("");
  const [notesByFinding, setNotesByFinding] = useState<Record<string, string>>({});

  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (preferredRunId?: string) => {
    try {
      const [docs, runList] = await Promise.all([documentsApi.list(), validationApi.list()]);
      const processed = docs.filter((d) => d.status === "PROCESSED");
      const pdfs = processed.filter((d) => d.documentType === "PDF");
      const excels = processed.filter((d) => d.documentType === "XLSX");

      setPdfDocs(pdfs);
      setXlsxDocs(excels);
      setRuns(runList);

      setManualId((prev) => prev || pdfs[0]?.id || "");
      setRegisterId((prev) => prev || excels[0]?.id || "");

      const targetRunId = preferredRunId ?? runList[0]?.id;
      if (targetRunId) {
        const detail = await validationApi.get(targetRunId);
        setSelectedRun(detail);
      }
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load validation runs"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleRunValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualId || !registerId) return;
    setIsRunning(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const created = await validationApi.run({
        name: runName.trim() || undefined,
        manualDocumentId: manualId,
        registerDocumentId: registerId,
      });
      setRunName("");
      setSuccessMessage(`Validation completed with ${created.totalFindings} finding(s).`);
      await loadWorkspace(created.id);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Validation run failed"));
    } finally {
      setIsRunning(false);
    }
  };

  const handleSelectRun = async (runId: string) => {
    setErrorMessage(null);
    try {
      const detail = await validationApi.get(runId);
      setSelectedRun(detail);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load validation details"));
    }
  };

  const handleReviewFinding = async (findingId: string, status: FindingStatus) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const notes = notesByFinding[findingId];
      await validationApi.reviewFinding(findingId, status, notes);
      setSuccessMessage(`Finding marked as ${status.replace("_", " ")}.`);
      if (selectedRun) {
        await loadWorkspace(selectedRun.id);
      }
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to update finding review"));
    }
  };

  return (
    <div className="space-y-6">
      {/* Start New Validation Run */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-semibold text-slate-900">Validation Center</h2>
        </div>
        <p className="text-xs text-slate-600 mt-1">
          Compare technical manual maintenance requirements (PDF) against actual maintenance
          registers (XLSX) to detect overdue inspections, missing tasks, and conflicting values.
        </p>

        <form
          onSubmit={handleRunValidation}
          className="mt-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Technical Manual (PDF)
            </label>
            <select
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
              required
            >
              <option value="">Select processed PDF...</option>
              {pdfDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.originalName} ({doc.pageCount} pages)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Maintenance Register (XLSX)
            </label>
            <select
              value={registerId}
              onChange={(e) => setRegisterId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
              required
            >
              <option value="">Select processed Excel...</option>
              {xlsxDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.originalName} ({doc.rowCount} rows)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Audit Name (optional)
            </label>
            <input
              type="text"
              value={runName}
              onChange={(e) => setRunName(e.target.value)}
              placeholder="e.g. Q4 Motor Compliance Audit"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={!manualId || !registerId || isRunning}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 text-white px-4 py-2 text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isRunning ? "Validating..." : "Run Validation"}
          </button>
        </form>

        {errorMessage && (
          <div className="mt-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errorMessage}
          </div>
        )}
        {successMessage && (
          <div className="mt-4 rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
            {successMessage}
          </div>
        )}
      </section>

      {/* Runs List + Findings View */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <aside className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Validation Runs ({runs.length})
          </h3>
          {isLoading ? (
            <p className="text-xs text-slate-400 py-4">Loading...</p>
          ) : runs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No validation runs executed yet.</p>
          ) : (
            runs.map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => void handleSelectRun(run.id)}
                className={cn(
                  "w-full text-left rounded-md border p-3 text-xs transition-colors",
                  selectedRun?.id === run.id
                    ? "bg-blue-50/70 border-blue-300"
                    : "bg-white border-slate-200 hover:bg-slate-50"
                )}
              >
                <p className="font-semibold text-slate-900 truncate">{run.name}</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {run.totalFindings} finding(s) · {run.status}
                </p>
              </button>
            ))
          )}
        </aside>

        <section className="lg:col-span-3 space-y-4">
          {!selectedRun ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
              Select or run a compliance validation above to inspect discrepancies.
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{selectedRun.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Manual: {selectedRun.manualDocument.originalName} vs. Register:{" "}
                      {selectedRun.registerDocument.originalName}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-800 border border-slate-200">
                    {selectedRun.findings.length} finding(s)
                  </span>
                </div>
                {typeof selectedRun.summaryJson?.executiveSummary === "string" && (
                  <p className="mt-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded p-3">
                    {selectedRun.summaryJson.executiveSummary}
                  </p>
                )}
              </div>

              {selectedRun.findings.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-emerald-700">
                  No maintenance discrepancies detected between these documents.
                </div>
              ) : (
                selectedRun.findings.map((finding) => {
                  const manualRef = finding.sourceReferenceJson?.manual;
                  const regRef = finding.sourceReferenceJson?.register;

                  return (
                    <div
                      key={finding.id}
                      className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <ShieldAlert className="h-4 w-4 text-red-600" />
                          <span className="text-sm font-semibold text-slate-900">
                            {finding.assetName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-mono text-slate-700">
                            {finding.category}
                          </span>
                          <SeverityBadge severity={finding.severity} />
                        </div>
                        <ReviewStatusBadge status={finding.status} />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="rounded-md border border-slate-200 p-3 bg-slate-50/70">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase">
                            Manual Requirement
                          </p>
                          <p className="mt-1 text-slate-800">{finding.requirementText}</p>
                        </div>
                        <div className="rounded-md border border-slate-200 p-3 bg-slate-50/70">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase">
                            Actual Register Record
                          </p>
                          <p className="mt-1 text-slate-800">{finding.actualRecordText}</p>
                        </div>
                        <div className="rounded-md border border-red-200 p-3 bg-red-50/40">
                          <p className="text-[11px] font-semibold text-red-700 uppercase">
                            Difference
                          </p>
                          <p className="mt-1 text-red-900 font-medium">{finding.differenceText}</p>
                        </div>
                      </div>

                      <div className="text-xs text-slate-700 space-y-1">
                        <p>
                          <strong className="text-slate-900">AI Explanation:</strong>{" "}
                          {finding.aiExplanation}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          <strong>Source Reference:</strong>{" "}
                          {manualRef?.filename ?? "Manual"} (Page {manualRef?.pageNumber ?? "-"})
                          {" · "}
                          {regRef?.filename ?? "Register"} (Sheet{" "}
                          {regRef?.sheetName ?? "-"}, Row {regRef?.rowNumber ?? "-"})
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={notesByFinding[finding.id] ?? finding.reviewerNotes ?? ""}
                          onChange={(e) =>
                            setNotesByFinding((prev) => ({
                              ...prev,
                              [finding.id]: e.target.value,
                            }))
                          }
                          placeholder="Reviewer notes (optional)..."
                          className="flex-1 min-w-[200px] rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => void handleReviewFinding(finding.id, "APPROVED")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewFinding(finding.id, "REJECTED")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewFinding(finding.id, "MANUAL_REVIEW")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                        >
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          Manual Review
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

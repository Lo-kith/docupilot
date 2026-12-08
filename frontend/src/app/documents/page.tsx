"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { documentsApi, extractApiErrorMessage } from "@/services/api";
import type { DocumentDetail, DocumentItem, DocumentStatus } from "@/types/api";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function StatusBadge({ status }: { status: DocumentStatus }) {
  const styles: Record<DocumentStatus, string> = {
    PROCESSED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    PENDING: "bg-amber-50 text-amber-700 border-amber-200",
    PROCESSING: "bg-blue-50 text-blue-700 border-blue-200",
    FAILED: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border",
        styles[status]
      )}
    >
      {status === "PROCESSED" && <CheckCircle2 className="h-3 w-3" />}
      {(status === "PENDING" || status === "PROCESSING") && (
        <Clock className="h-3 w-3 animate-pulse" />
      )}
      {status === "FAILED" && <AlertCircle className="h-3 w-3" />}
      {status}
    </span>
  );
}

export default function DocumentsPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentDetail | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  const loadDocuments = useCallback(async () => {
    try {
      const list = await documentsApi.list();
      setDocuments(list);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load documents"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  // Poll while any document is pending or processing
  useEffect(() => {
    const hasActiveJobs = documents.some(
      (doc) => doc.status === "PENDING" || doc.status === "PROCESSING"
    );
    if (!hasActiveJobs) return;

    const timer = window.setInterval(() => {
      void loadDocuments();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [documents, loadDocuments]);

  const handleUploadFile = async (file: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".pdf") && !lowerName.endsWith(".xlsx")) {
      setErrorMessage("Only .pdf manuals and macro-free .xlsx workbooks are supported.");
      return;
    }

    setUploadProgress(0);
    try {
      const result = await documentsApi.upload(file, (pct) => setUploadProgress(pct));
      setSuccessMessage(
        `Uploaded '${result.document.originalName}' (queue: ${result.queueMode}). Extraction started.`
      );
      await loadDocuments();
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Upload failed"));
    } finally {
      setUploadProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleOpenPreview = async (docId: string) => {
    setIsPreviewLoading(true);
    setErrorMessage(null);
    try {
      const detail = await documentsApi.get(docId);
      setPreviewDoc(detail);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Unable to load document preview"));
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handleReprocess = async (docId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await documentsApi.reprocess(docId);
      setSuccessMessage("Document queued for reprocessing.");
      await loadDocuments();
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Unable to reprocess document"));
    }
  };

  const handleDelete = async (docId: string, filename: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await documentsApi.remove(docId);
      setSuccessMessage(`Deleted '${filename}'.`);
      if (previewDoc?.id === docId) setPreviewDoc(null);
      await loadDocuments();
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Unable to delete document"));
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Document Management</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Upload technical PDF equipment manuals and Excel (.xlsx) maintenance registers for
              structured extraction and chunking.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDocuments()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) void handleUploadFile(file);
          }}
          className="mt-5 border-2 border-dashed border-slate-300 rounded-lg p-6 text-center bg-slate-50/60 hover:border-blue-400 transition-colors"
        >
          <Upload className="h-7 w-7 text-blue-600 mx-auto" />
          <p className="mt-2 text-sm font-medium text-slate-800">
            Drag &amp; drop a PDF manual or Excel (.xlsx) register here
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Maximum file size 50 MB · Macros are never executed
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadFile(file);
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadProgress !== null}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Select PDF or XLSX File
          </button>

          {uploadProgress !== null && (
            <div className="mt-4 max-w-md mx-auto">
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Uploading...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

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

      {/* Documents Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Uploaded Documents ({documents.length})
          </h3>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading documents...</div>
        ) : documents.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No documents uploaded yet. Upload a PDF manual or Excel maintenance register above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Document</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Size</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Extracted Structure</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {doc.documentType === "PDF" ? (
                          <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                        ) : (
                          <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                        <div>
                          <p className="font-medium text-slate-900">{doc.originalName}</p>
                          <p className="text-[11px] text-slate-500">
                            {new Date(doc.createdAt).toLocaleString()}
                          </p>
                          {doc.errorMessage && (
                            <p className="text-[11px] text-red-600 mt-0.5">{doc.errorMessage}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">{doc.documentType}</td>
                    <td className="py-3 px-4 text-slate-600">{formatFileSize(doc.fileSize)}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {doc.status === "PROCESSED" ? (
                        doc.documentType === "PDF" ? (
                          <span>
                            {doc.pageCount} page(s) · {doc.chunkCount} chunks
                          </span>
                        ) : (
                          <span>
                            {doc.sheetCount} sheet(s) · {doc.rowCount} rows · {doc.chunkCount}{" "}
                            chunks
                          </span>
                        )
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleOpenPreview(doc.id)}
                          disabled={isPreviewLoading}
                          title="Preview extracted content"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReprocess(doc.id)}
                          title="Reprocess document"
                          className="p-1.5 rounded border border-slate-300 text-slate-600 hover:bg-slate-100"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(doc.id, doc.originalName)}
                          title="Delete document"
                          className="p-1.5 rounded border border-slate-300 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-4xl w-full max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{previewDoc.originalName}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {previewDoc.extractedSummary ?? `Status: ${previewDoc.status}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {!previewDoc.preview && (
                <p className="text-slate-500">
                  No extracted preview available yet. Current status: {previewDoc.status}.
                </p>
              )}

              {previewDoc.preview?.pages && previewDoc.preview.pages.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-semibold text-slate-800">Extracted PDF Pages (Sample)</h4>
                  {previewDoc.preview.pages.map((page) => (
                    <div
                      key={page.page_number}
                      className="rounded-md border border-slate-200 p-3 bg-slate-50"
                    >
                      <p className="font-medium text-blue-700 mb-1">Page {page.page_number}</p>
                      <pre className="whitespace-pre-wrap font-sans text-slate-700 leading-relaxed">
                        {page.text.slice(0, 1400)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}

              {previewDoc.preview?.sheets && previewDoc.preview.sheets.length > 0 && (
                <div className="space-y-4">
                  <h4 className="font-semibold text-slate-800">Extracted Excel Sheets (Sample)</h4>
                  {previewDoc.preview.sheets.map((sheet) => (
                    <div key={sheet.sheet_name} className="border border-slate-200 rounded-md">
                      <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-medium text-slate-800">
                        Sheet: {sheet.sheet_name} ({sheet.row_count} rows)
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70">
                              <th className="py-1.5 px-2 text-slate-500">Row</th>
                              {sheet.headers.map((h) => (
                                <th key={h} className="py-1.5 px-2 font-medium text-slate-700">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {sheet.rows.map((r) => (
                              <tr key={r.row_number}>
                                <td className="py-1.5 px-2 font-mono text-slate-500">
                                  {r.row_number}
                                </td>
                                {sheet.headers.map((h) => (
                                  <td key={h} className="py-1.5 px-2 text-slate-700">
                                    {String(r.values[h] ?? "")}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

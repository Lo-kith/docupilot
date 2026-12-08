"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileBarChart, FileSpreadsheet, FileText, Plus } from "lucide-react";
import {
  extractApiErrorMessage,
  reportsApi,
  validationApi,
} from "@/services/api";
import type { ReportItem, ValidationRunItem } from "@/types/api";

export default function ReportsPage() {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [runs, setRuns] = useState<ValidationRunItem[]>([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [reportList, runList] = await Promise.all([reportsApi.list(), validationApi.list()]);
      setReports(reportList);
      setRuns(runList);
      setSelectedRunId((prev) => prev || runList[0]?.id || "");
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load reports"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRunId) return;
    setIsGenerating(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const created = await reportsApi.generate(selectedRunId, customTitle.trim() || undefined);
      setCustomTitle("");
      setSuccessMessage(`Generated report '${created.title}'.`);
      await loadData();
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Report generation failed"));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = async (report: ReportItem, format: "pdf" | "xlsx") => {
    setErrorMessage(null);
    try {
      const blob = await reportsApi.download(report.id, format);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${report.title.replace(/[^a-zA-Z0-9_-]+/g, "_")}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, `Failed to export ${format.toUpperCase()}`));
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center gap-2">
          <FileBarChart className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-semibold text-slate-900">Validation Reports</h2>
        </div>
        <p className="text-xs text-slate-600 mt-1">
          Generate audit-ready compliance reports with source citations and reviewer decisions,
          then export to PDF or Excel (.xlsx).
        </p>

        <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Validation Run
            </label>
            <select
              value={selectedRunId}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
              required
            >
              <option value="">Select validation run...</option>
              {runs.map((run) => (
                <option key={run.id} value={run.id}>
                  {run.name} ({run.totalFindings} findings)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Report Title (optional)
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="e.g. Plant A Maintenance Audit"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={!selectedRunId || isGenerating}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 text-white px-4 py-2 text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {isGenerating ? "Generating..." : "Generate Report"}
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

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Generated Reports ({reports.length})
          </h3>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading reports...</div>
        ) : reports.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No reports generated yet. Run a validation check first, then generate a report above.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {reports.map((report) => (
              <div
                key={report.id}
                className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/50"
              >
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-900">{report.title}</h4>
                  <p className="text-xs text-slate-500">
                    Manual: {report.summaryJson.manualFilename ?? "-"} · Register:{" "}
                    {report.summaryJson.registerFilename ?? "-"} ·{" "}
                    {new Date(report.createdAt).toLocaleString()}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      Total: {report.summaryJson.totalFindings ?? 0}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      Approved: {report.summaryJson.statusCounts?.APPROVED ?? 0}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-red-50 text-red-700">
                      Rejected: {report.summaryJson.statusCounts?.REJECTED ?? 0}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                      Pending: {report.summaryJson.statusCounts?.PENDING ?? 0}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownload(report, "pdf")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="h-3.5 w-3.5 text-red-600" />
                    <Download className="h-3 w-3" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownload(report, "xlsx")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    <Download className="h-3 w-3" />
                    Excel
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

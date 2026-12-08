"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  ShieldAlert,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SystemHealthPanel } from "@/components/shared/SystemHealthPanel";
import { dashboardApi, extractApiErrorMessage } from "@/services/api";
import type { DashboardStats } from "@/types/api";

export default function OverviewPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    async function loadDashboard() {
      try {
        const data = await dashboardApi.getStats();
        if (!isCancelled) {
          setStats(data);
        }
      } catch (error) {
        if (!isCancelled) {
          setErrorMessage(extractApiErrorMessage(error, "Unable to load dashboard metrics"));
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }
    void loadDashboard();
    return () => {
      isCancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Quick Workflow Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Operations Overview</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Upload technical PDF manuals and Excel registers, index them into a Knowledge Base,
            then query with AI or run compliance validation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/documents"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-blue-600 text-white hover:bg-blue-700"
          >
            Upload Documents
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/assistant"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Open AI Assistant
          </Link>
          <Link
            href="/validation"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Run Validation
          </Link>
        </div>
      </section>

      {errorMessage && (
        <div className="rounded-md bg-red-50 border border-red-200 p-4 text-xs text-red-700">
          {errorMessage}
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Documents</span>
            <FileText className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {isLoading ? "—" : stats?.documents.total ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">PDF manuals &amp; XLSX registers</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Processed Docs</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {isLoading ? "—" : stats?.documents.processed ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Ready for indexing &amp; validation</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pending Jobs</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {isLoading ? "—" : stats?.documents.pendingJobs ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Queued / active extraction</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Knowledge Bases</span>
            <Database className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {isLoading ? "—" : stats?.knowledgeBases.totalCollections ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {stats?.knowledgeBases.totalChunks ?? 0} chunks across{" "}
            {stats?.knowledgeBases.indexedDocuments ?? 0} docs
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Validation Findings</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {isLoading ? "—" : stats?.validation.totalFindings ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {stats?.validation.byStatus.PENDING ?? 0} pending review across{" "}
            {stats?.validation.totalRuns ?? 0} run(s)
          </p>
        </div>
      </section>

      {/* Charts + Validation Summary + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Document Processing Status</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribution of uploaded manuals and maintenance logs by pipeline state
          </p>
          <div className="mt-4 h-60 w-full">
            {stats ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.documents.byStatus}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="status" tick={{ fontSize: 12, fill: "#475569" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#475569" }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {isLoading ? "Loading chart..." : "No processing metrics yet"}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
            <Link href="/activity" className="text-xs text-blue-600 hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto max-h-60">
            {!stats || stats.recentActivity.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No activity recorded yet. Start by uploading a PDF or Excel file.
              </p>
            ) : (
              stats.recentActivity.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start gap-2.5 rounded-md border border-slate-200 p-2.5 bg-slate-50/50"
                >
                  <Activity className="h-3.5 w-3.5 text-blue-600 mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-800 truncate">{entry.action}</p>
                    <p className="text-[11px] text-slate-500">
                      {entry.entityType} · {new Date(entry.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <SystemHealthPanel />
    </div>
  );
}

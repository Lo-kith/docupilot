"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { activityApi, extractApiErrorMessage } from "@/services/api";
import type { ActivityLogItem } from "@/types/api";

const STATUS_FILTERS = ["ALL", "INFO", "SUCCESS", "WARNING", "ERROR"] as const;

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLogs = useCallback(async (filter: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await activityApi.list(filter);
      setLogs(data);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load activity logs"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs(statusFilter);
  }, [statusFilter, loadLogs]);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Activity Logs</h2>
              <p className="text-xs text-slate-500">
                Audit trail of document uploads, processing jobs, AI queries, validation reviews,
                and errors.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-medium border",
                  statusFilter === filter
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                )}
              >
                {filter}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void loadLogs(statusFilter)}
              className="p-1.5 rounded-md border border-slate-300 text-slate-600 hover:bg-slate-50"
              title="Refresh logs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="mt-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errorMessage}
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading activity logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No matching activity events found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Entity</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900">
                      {entry.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{entry.entityType}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[11px] font-medium border",
                          entry.status === "SUCCESS" &&
                            "bg-emerald-50 text-emerald-700 border-emerald-200",
                          entry.status === "WARNING" &&
                            "bg-amber-50 text-amber-700 border-amber-200",
                          entry.status === "ERROR" && "bg-red-50 text-red-700 border-red-200",
                          entry.status === "INFO" && "bg-slate-100 text-slate-700 border-slate-300"
                        )}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 max-w-md truncate">
                      {JSON.stringify(entry.detailsJson ?? {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

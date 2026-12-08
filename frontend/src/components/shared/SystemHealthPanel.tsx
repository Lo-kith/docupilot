"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  RefreshCw,
  Server,
  Workflow,
} from "lucide-react";
import { fetchSystemHealth } from "@/services/health.service";
import type { SystemHealthReport } from "@/types/health";
import { cn } from "@/lib/utils";

function StatusBadge({
  variant,
  label,
}: {
  variant: "success" | "warning" | "error";
  label: string;
}) {
  const styles = {
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warning: "bg-amber-50 text-amber-700 border-amber-200",
    error: "bg-red-50 text-red-700 border-red-200",
  }[variant];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border",
        styles
      )}
    >
      {variant === "success" ? (
        <CheckCircle2 className="h-3.5 w-3.5" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5" />
      )}
      {label}
    </span>
  );
}

export function SystemHealthPanel() {
  const [health, setHealth] = useState<SystemHealthReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const report = await fetchSystemHealth();
      setHealth(report);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to connect to the DocuPilot Express backend.";
      setErrorMessage(message);
      setHealth(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function runInitialCheck() {
      try {
        const report = await fetchSystemHealth();
        if (!isCancelled) {
          setHealth(report);
          setErrorMessage(null);
        }
      } catch (error) {
        if (!isCancelled) {
          const message =
            error instanceof Error
              ? error.message
              : "Unable to connect to the DocuPilot Express backend.";
          setErrorMessage(message);
          setHealth(null);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    void runInitialCheck();
    return () => {
      isCancelled = true;
    };
  }, []);

  const aiEngine = health?.dependencies.aiEngine;
  const ollama = aiEngine?.data?.ollama;
  const database = health?.dependencies.database;
  const databaseReachable = database?.status === "reachable";

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Live Service Connectivity
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Verifies Frontend → Express Backend → FastAPI AI Engine → Ollama pipeline
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadHealth()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
          Refresh Status
        </button>
      </div>

      {isLoading && !health && (
        <div className="py-8 text-center text-sm text-slate-500">
          Checking backend and AI engine services...
        </div>
      )}

      {errorMessage && (
        <div className="mt-4 rounded-md bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          <p className="font-medium">Express Backend Unreachable</p>
          <p className="text-xs mt-1 text-red-700">
            {errorMessage}. Start the backend with <code className="font-mono">npm run dev</code>{" "}
            inside <code className="font-mono">backend/</code> on port 4000.
          </p>
        </div>
      )}

      {health && (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-md border border-slate-200 p-4 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <Server className="h-4 w-4 text-blue-600" />
                Express API
              </div>
              <StatusBadge
                variant={health.status === "ok" ? "success" : "warning"}
                label={health.status.toUpperCase()}
              />
            </div>
            <p className="text-xs text-slate-600 mt-2">
              Environment: {health.environment} · Uptime: {health.uptimeSeconds}s
            </p>
          </div>

          <div className="rounded-md border border-slate-200 p-4 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <Database className="h-4 w-4 text-blue-600" />
                PostgreSQL
              </div>
              <StatusBadge
                variant={databaseReachable ? "success" : "warning"}
                label={database?.status ?? "unknown"}
              />
            </div>
            <p className="text-xs text-slate-600 mt-2">
              {database?.detail}
            </p>
          </div>

          <div className="rounded-md border border-slate-200 p-4 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <Workflow className="h-4 w-4 text-blue-600" />
                FastAPI AI Engine
              </div>
              <StatusBadge
                variant={aiEngine?.status === "reachable" ? "success" : "error"}
                label={aiEngine?.status ?? "unknown"}
              />
            </div>
            <p className="text-xs text-slate-600 mt-2">{aiEngine?.detail}</p>
          </div>

          <div className="rounded-md border border-slate-200 p-4 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <Cpu className="h-4 w-4 text-blue-600" />
                Local Ollama
              </div>
              <StatusBadge
                variant={ollama?.reachable ? "success" : "warning"}
                label={ollama?.reachable ? "reachable" : "offline"}
              />
            </div>
            <p className="text-xs text-slate-600 mt-2">
              {ollama
                ? ollama.detail
                : "Start FastAPI AI Engine to inspect Ollama models."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

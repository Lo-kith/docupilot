import { CheckCircle2, Database, FileSpreadsheet, FileText, ShieldAlert } from "lucide-react";
import { SystemHealthPanel } from "@/components/shared/SystemHealthPanel";

const ARCHITECTURE_LAYERS = [
  {
    title: "Frontend (Next.js App Router)",
    port: "Port 3000",
    responsibility:
      "Enterprise UI, uploads, RAG citations, validation review workflows, and reports.",
    icon: FileText,
  },
  {
    title: "Backend API (Node.js + Express)",
    port: "Port 4000",
    responsibility:
      "JWT authentication, Prisma/PostgreSQL persistence, BullMQ job queues, and file governance.",
    icon: Database,
  },
  {
    title: "AI Engine (Python + FastAPI)",
    port: "Port 8000",
    responsibility:
      "PyMuPDF & Excel extraction, chunking, embeddings, ChromaDB retrieval, and Ollama inference.",
    icon: ShieldAlert,
  },
];

export default function OverviewPage() {
  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Welcome to DocuPilot AI
            </h2>
            <p className="mt-1 text-sm text-slate-600 max-w-3xl">
              Phase 1 establishes the 3-service monorepo architecture connecting the Next.js
              frontend, Express REST API, and FastAPI AI Engine with local Ollama integration.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700">
            <FileSpreadsheet className="h-4 w-4 text-blue-600" />
            PDF Manuals + Excel Registers
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {ARCHITECTURE_LAYERS.map((layer) => {
            const Icon = layer.icon;
            return (
              <div
                key={layer.title}
                className="rounded-md border border-slate-200 p-4 bg-slate-50/40"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-blue-600" />
                    <span className="text-sm font-semibold text-slate-900">
                      {layer.title}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                    {layer.port}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  {layer.responsibility}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <SystemHealthPanel />

      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900">Phase 1 Checklist</h3>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-slate-700">
          {[
            "Monorepo structure (frontend, backend, ai-engine, storage)",
            "Next.js 16 App Router + Tailwind + TypeScript strict mode",
            "Express + Zod env validation + standardized API responses",
            "FastAPI AI Engine + async Ollama HTTP client",
            "Docker Compose + environment templates",
            "Automated backend (Vitest) & AI Engine (Pytest) smoke tests",
          ].map((item) => (
            <div
              key={item}
              className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 bg-slate-50"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

import { SystemHealthPanel } from "@/components/shared/SystemHealthPanel";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-xl font-semibold text-slate-900">System Settings &amp; Health</h2>
        <p className="mt-1 text-sm text-slate-600">
          Inspect live connectivity to the Express backend, PostgreSQL, Redis, FastAPI AI Engine,
          and local Ollama models. Model selection controls will expand in later phases.
        </p>
      </div>
      <SystemHealthPanel />
    </div>
  );
}

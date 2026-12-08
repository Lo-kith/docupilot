"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Cpu, Save, Settings as SettingsIcon } from "lucide-react";
import { SystemHealthPanel } from "@/components/shared/SystemHealthPanel";
import { extractApiErrorMessage, settingsApi } from "@/services/api";
import type { UserSetting } from "@/types/api";
import type { OllamaModelInfo, SystemHealthReport } from "@/types/health";

export default function SettingsPage() {
  const [setting, setSetting] = useState<UserSetting | null>(null);
  const [health, setHealth] = useState<SystemHealthReport | null>(null);
  const [selectedLlmModel, setSelectedLlmModel] = useState("llama3.2:3b");
  const [embeddingProvider, setEmbeddingProvider] = useState<"sentence_transformers" | "ollama">(
    "sentence_transformers"
  );
  const [embeddingModel, setEmbeddingModel] = useState("all-MiniLM-L6-v2");
  const [temperature, setTemperature] = useState(0.1);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await settingsApi.get();
      setSetting(data.setting);
      setHealth(data.health);
      setSelectedLlmModel(data.setting.selectedLlmModel);
      setEmbeddingProvider(data.setting.embeddingProvider);
      setEmbeddingModel(data.setting.embeddingModel);
      setTemperature(data.setting.temperature);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load settings"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const updated = await settingsApi.update({
        selectedLlmModel,
        embeddingProvider,
        embeddingModel,
        temperature,
      });
      setSetting(updated);
      setSuccessMessage("Model and embedding preferences saved.");
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to save settings"));
    } finally {
      setIsSaving(false);
    }
  };

  const ollamaStatus = health?.dependencies.aiEngine.data?.ollama;
  const availableModels: OllamaModelInfo[] = ollamaStatus?.available_models ?? [];

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center gap-2">
          <SettingsIcon className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-semibold text-slate-900">AI &amp; System Settings</h2>
        </div>
        <p className="text-xs text-slate-600 mt-1">
          Configure your local Ollama LLM and embedding model preferences. DocuPilot inspects your
          installed local Ollama models without downloading models automatically.
        </p>

        {isLoading ? (
          <p className="py-6 text-xs text-slate-500">Loading settings...</p>
        ) : (
          <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Selected Ollama LLM
              </label>
              {availableModels.length > 0 ? (
                <select
                  value={selectedLlmModel}
                  onChange={(e) => setSelectedLlmModel(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
                >
                  {availableModels.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                  {!availableModels.some((m) => m.name === selectedLlmModel) && (
                    <option value={selectedLlmModel}>{selectedLlmModel} (configured)</option>
                  )}
                </select>
              ) : (
                <input
                  type="text"
                  value={selectedLlmModel}
                  onChange={(e) => setSelectedLlmModel(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              )}
              <p className="text-[11px] text-slate-500 mt-1">
                {ollamaStatus?.reachable
                  ? `Detected ${availableModels.length} installed local model(s) in Ollama.`
                  : "Ollama is currently offline; enter the model tag you plan to run locally (e.g. llama3.2:3b or qwen3:4b)."}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Embedding Provider
              </label>
              <select
                value={embeddingProvider}
                onChange={(e) =>
                  setEmbeddingProvider(e.target.value as "sentence_transformers" | "ollama")
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
              >
                <option value="sentence_transformers">Sentence Transformers (Local Python)</option>
                <option value="ollama">Ollama Embeddings (/api/embeddings)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Embedding Model
              </label>
              <input
                type="text"
                value={embeddingModel}
                onChange={(e) => setEmbeddingModel(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Default: <code className="font-mono">all-MiniLM-L6-v2</code> (Sentence
                Transformers) or <code className="font-mono">nomic-embed-text</code> (Ollama)
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                LLM Temperature ({temperature})
              </label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="md:col-span-2 flex items-center justify-between pt-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Cpu className="h-4 w-4 text-blue-600" />
                <span>
                  Last saved:{" "}
                  {setting?.updatedAt ? new Date(setting.updatedAt).toLocaleString() : "—"}
                </span>
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 text-white px-4 py-2 text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {isSaving ? "Saving..." : "Save Configuration"}
              </button>
            </div>
          </form>
        )}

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

      <SystemHealthPanel />
    </div>
  );
}

import { ModuleRoadmapCard } from "@/components/shared/ModuleRoadmapCard";

export default function AssistantPage() {
  return (
    <ModuleRoadmapCard
      title="AI Assistant (RAG)"
      description="Ask grounded questions over technical manuals and maintenance logs using local Ollama models with page and row citations."
      phaseLabel="Scheduled for Phase 5"
      plannedCapabilities={[
        "Grounded RAG question answering with strict anti-hallucination prompts",
        "Persistent conversation history stored in PostgreSQL",
        "PDF page citations and Excel sheet/row source passages",
        "Clear 'not found in documents' fallback when evidence is absent",
      ]}
    />
  );
}

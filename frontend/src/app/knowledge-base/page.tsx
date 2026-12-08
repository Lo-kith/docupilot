import { ModuleRoadmapCard } from "@/components/shared/ModuleRoadmapCard";

export default function KnowledgeBasePage() {
  return (
    <ModuleRoadmapCard
      title="Knowledge Base"
      description="Organize uploaded documents into searchable collections backed by embeddings and ChromaDB vector indexing."
      phaseLabel="Scheduled for Phase 4"
      plannedCapabilities={[
        "Create and manage domain-specific collections",
        "Associate PDF manuals and Excel registers with collections",
        "Inspect chunk counts, page numbers, and sheet/row metadata",
        "Run direct semantic similarity search with source references",
      ]}
    />
  );
}

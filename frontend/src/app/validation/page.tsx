import { ModuleRoadmapCard } from "@/components/shared/ModuleRoadmapCard";

export default function ValidationPage() {
  return (
    <ModuleRoadmapCard
      title="Validation Center"
      description="Cross-check OEM maintenance intervals and procedures in PDF manuals against actual Excel maintenance registers."
      phaseLabel="Scheduled for Phase 6"
      plannedCapabilities={[
        "Detect missing maintenance, overdue inspections, and conflicting values",
        "Side-by-side requirement vs. actual record comparison",
        "AI-generated discrepancy explanations with exact source citations",
        "Approve, reject, or flag findings for manual engineering review",
      ]}
    />
  );
}

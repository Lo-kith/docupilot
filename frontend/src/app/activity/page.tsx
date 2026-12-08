import { ModuleRoadmapCard } from "@/components/shared/ModuleRoadmapCard";

export default function ActivityLogsPage() {
  return (
    <ModuleRoadmapCard
      title="Activity Logs"
      description="Audit trail for document uploads, background processing jobs, AI queries, validation reviews, and system errors."
      phaseLabel="Scheduled for Phase 7"
      plannedCapabilities={[
        "Filterable chronological event timeline per user",
        "Document upload and reprocessing status events",
        "AI query and validation review audit entries",
        "Structured failure diagnostics for failed jobs",
      ]}
    />
  );
}

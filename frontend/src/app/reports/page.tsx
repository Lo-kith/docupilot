import { ModuleRoadmapCard } from "@/components/shared/ModuleRoadmapCard";

export default function ReportsPage() {
  return (
    <ModuleRoadmapCard
      title="Compliance & Validation Reports"
      description="Generate audit-ready PDF and Excel compliance reports summarizing validation findings, source evidence, and reviewer decisions."
      phaseLabel="Scheduled for Phase 7"
      plannedCapabilities={[
        "Summary compliance metrics and severity breakdown",
        "One-click export to PDF and XLSX formats",
        "Embedded manual page and maintenance row citations",
        "Audit trail of reviewer approvals and rejections",
      ]}
    />
  );
}

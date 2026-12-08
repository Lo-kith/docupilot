import { ModuleRoadmapCard } from "@/components/shared/ModuleRoadmapCard";

export default function DocumentsPage() {
  return (
    <ModuleRoadmapCard
      title="Document Management"
      description="Upload technical equipment manuals (PDF) and maintenance registers (XLSX), track BullMQ processing status, and inspect extracted content."
      phaseLabel="Scheduled for Phase 3"
      plannedCapabilities={[
        "Secure Multer PDF & XLSX file upload with MIME/size validation",
        "Real-time upload progress and BullMQ processing status",
        "Document metadata, preview, delete, and reprocess actions",
        "User-scoped ownership enforcement via PostgreSQL & JWT",
      ]}
    />
  );
}

import { prisma } from "../config/prisma";

export async function getUserDashboardStats(userId: string) {
  const [
    documents,
    knowledgeBasesCount,
    indexedLinksCount,
    conversationsCount,
    validationRuns,
    findings,
    recentActivity,
  ] = await Promise.all([
    prisma.document.findMany({
      where: { userId },
      select: { id: true, status: true, documentType: true, chunkCount: true },
    }),
    prisma.knowledgeBase.count({ where: { userId } }),
    prisma.knowledgeBaseDocument.count({
      where: { knowledgeBase: { userId } },
    }),
    prisma.conversation.count({ where: { userId } }),
    prisma.validationRun.count({ where: { userId } }),
    prisma.validationFinding.findMany({
      where: { validationRun: { userId } },
      select: { status: true, severity: true, category: true },
    }),
    prisma.activityLog.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const statusCounts = {
    PENDING: 0,
    PROCESSING: 0,
    PROCESSED: 0,
    FAILED: 0,
  };
  let totalChunks = 0;

  for (const doc of documents) {
    statusCounts[doc.status] += 1;
    totalChunks += doc.chunkCount;
  }

  const findingStatusCounts = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    MANUAL_REVIEW: 0,
  };
  const findingSeverityCounts = {
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };

  for (const finding of findings) {
    findingStatusCounts[finding.status] += 1;
    findingSeverityCounts[finding.severity] += 1;
  }

  return {
    documents: {
      total: documents.length,
      processed: statusCounts.PROCESSED,
      pendingJobs: statusCounts.PENDING + statusCounts.PROCESSING,
      failed: statusCounts.FAILED,
      byStatus: [
        { status: "Processed", count: statusCounts.PROCESSED },
        { status: "Pending", count: statusCounts.PENDING },
        { status: "Processing", count: statusCounts.PROCESSING },
        { status: "Failed", count: statusCounts.FAILED },
      ],
    },
    knowledgeBases: {
      totalCollections: knowledgeBasesCount,
      indexedDocuments: indexedLinksCount,
      totalChunks,
    },
    aiAssistant: {
      totalConversations: conversationsCount,
    },
    validation: {
      totalRuns: validationRuns,
      totalFindings: findings.length,
      byStatus: findingStatusCounts,
      bySeverity: findingSeverityCounts,
    },
    recentActivity,
  };
}

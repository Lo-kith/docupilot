import type { FindingCategory, FindingSeverity, FindingStatus, Prisma } from "@prisma/client";
import axios from "axios";
import { envConfig } from "../config/env";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/errorHandler";
import { recordActivity } from "./activity.service";

interface AiValidationFinding {
  category: FindingCategory;
  severity: FindingSeverity;
  asset_name: string;
  requirement_text: string;
  actual_record_text: string;
  difference_text: string;
  source_reference: Record<string, unknown>;
  ai_explanation: string;
}

interface AiValidationResponse {
  total_requirements_checked: number;
  total_records_checked: number;
  findings: AiValidationFinding[];
  summary: Record<string, unknown>;
}

export async function startValidationRun(
  userId: string,
  input: {
    name?: string;
    manualDocumentId: string;
    registerDocumentId: string;
    knowledgeBaseId?: string;
  }
) {
  const [manualDoc, registerDoc, userSetting] = await Promise.all([
    prisma.document.findFirst({ where: { id: input.manualDocumentId, userId } }),
    prisma.document.findFirst({ where: { id: input.registerDocumentId, userId } }),
    prisma.userSetting.findUnique({ where: { userId } }),
  ]);

  if (!manualDoc) {
    throw new AppError("Technical manual document not found.", 404, "MANUAL_NOT_FOUND");
  }
  if (!registerDoc) {
    throw new AppError("Maintenance register document not found.", 404, "REGISTER_NOT_FOUND");
  }
  if (manualDoc.status !== "PROCESSED" || !manualDoc.processedPath) {
    throw new AppError("Manual document must be processed before validation.", 400, "MANUAL_NOT_READY");
  }
  if (registerDoc.status !== "PROCESSED" || !registerDoc.processedPath) {
    throw new AppError(
      "Maintenance register must be processed before validation.",
      400,
      "REGISTER_NOT_READY"
    );
  }

  const runName =
    input.name?.trim() || `${manualDoc.originalName} vs ${registerDoc.originalName}`;

  const run = await prisma.validationRun.create({
    data: {
      userId,
      name: runName,
      manualDocumentId: manualDoc.id,
      registerDocumentId: registerDoc.id,
      knowledgeBaseId: input.knowledgeBaseId ?? null,
      status: "RUNNING",
    },
  });

  try {
    const response = await axios.post<AiValidationResponse>(
      `${envConfig.AI_ENGINE_URL}/internal/validate`,
      {
        manual_document_id: manualDoc.id,
        manual_processed_path: manualDoc.processedPath,
        register_document_id: registerDoc.id,
        register_processed_path: registerDoc.processedPath,
        llm_model: userSetting?.selectedLlmModel,
        use_llm_enrichment: true,
      },
      { timeout: 120000 }
    );

    const payload = response.data;

    if (payload.findings.length > 0) {
      await prisma.validationFinding.createMany({
        data: payload.findings.map((finding) => ({
          validationRunId: run.id,
          category: finding.category,
          severity: finding.severity,
          assetName: finding.asset_name,
          requirementText: finding.requirement_text,
          actualRecordText: finding.actual_record_text,
          differenceText: finding.difference_text,
          sourceReferenceJson: finding.source_reference as Prisma.InputJsonValue,
          aiExplanation: finding.ai_explanation,
          status: "PENDING",
        })),
      });
    }

    const completedRun = await prisma.validationRun.update({
      where: { id: run.id },
      data: {
        status: "COMPLETED",
        totalFindings: payload.findings.length,
        summaryJson: {
          ...payload.summary,
          totalRequirementsChecked: payload.total_requirements_checked,
          totalRecordsChecked: payload.total_records_checked,
        } as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
      include: {
        manualDocument: { select: { id: true, originalName: true } },
        registerDocument: { select: { id: true, originalName: true } },
        findings: { orderBy: [{ severity: "asc" }, { createdAt: "asc" }] },
      },
    });

    await recordActivity({
      userId,
      action: "VALIDATION_COMPLETED",
      entityType: "ValidationRun",
      entityId: run.id,
      status: payload.findings.length > 0 ? "WARNING" : "SUCCESS",
      details: {
        name: runName,
        totalFindings: payload.findings.length,
      },
    });

    return completedRun;
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response?.data?.detail
        ? String(error.response.data.detail)
        : error instanceof Error
          ? error.message
          : "Validation failed";

    await prisma.validationRun.update({
      where: { id: run.id },
      data: {
        status: "FAILED",
        summaryJson: { error: detail } as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });

    throw new AppError(`Validation run failed: ${detail}`, 502, "VALIDATION_RUN_FAILED");
  }
}

export async function listValidationRuns(userId: string) {
  return prisma.validationRun.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      manualDocument: { select: { id: true, originalName: true } },
      registerDocument: { select: { id: true, originalName: true } },
      findings: {
        select: { id: true, status: true, severity: true, category: true },
      },
    },
  });
}

export async function getValidationRunDetail(userId: string, runId: string) {
  const run = await prisma.validationRun.findFirst({
    where: { id: runId, userId },
    include: {
      manualDocument: { select: { id: true, originalName: true } },
      registerDocument: { select: { id: true, originalName: true } },
      findings: {
        orderBy: [{ severity: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (!run) {
    throw new AppError("Validation run not found.", 404, "VALIDATION_RUN_NOT_FOUND");
  }
  return run;
}

export async function reviewValidationFinding(
  userId: string,
  findingId: string,
  status: FindingStatus,
  reviewerNotes?: string
) {
  const finding = await prisma.validationFinding.findFirst({
    where: {
      id: findingId,
      validationRun: { userId },
    },
    include: {
      validationRun: { select: { id: true, name: true } },
    },
  });

  if (!finding) {
    throw new AppError("Validation finding not found.", 404, "FINDING_NOT_FOUND");
  }

  const updated = await prisma.validationFinding.update({
    where: { id: finding.id },
    data: {
      status,
      reviewerNotes: reviewerNotes?.trim() ?? finding.reviewerNotes,
      reviewedAt: new Date(),
    },
  });

  await recordActivity({
    userId,
    action: "VALIDATION_FINDING_REVIEWED",
    entityType: "ValidationFinding",
    entityId: finding.id,
    status: "INFO",
    details: {
      validationRunId: finding.validationRunId,
      assetName: finding.assetName,
      decision: status,
    },
  });

  return updated;
}

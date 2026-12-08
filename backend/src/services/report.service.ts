import type { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/errorHandler";
import { recordActivity } from "./activity.service";

export async function listUserReports(userId: string) {
  return prisma.report.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      validationRun: {
        select: {
          id: true,
          name: true,
          totalFindings: true,
          manualDocument: { select: { originalName: true } },
          registerDocument: { select: { originalName: true } },
        },
      },
    },
  });
}

export async function generateValidationReport(
  userId: string,
  validationRunId: string,
  customTitle?: string
) {
  const run = await prisma.validationRun.findFirst({
    where: { id: validationRunId, userId },
    include: {
      manualDocument: { select: { originalName: true } },
      registerDocument: { select: { originalName: true } },
      findings: true,
    },
  });

  if (!run) {
    throw new AppError("Validation run not found.", 404, "VALIDATION_RUN_NOT_FOUND");
  }

  const statusCounts = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    MANUAL_REVIEW: 0,
  };
  const severityCounts = {
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };

  for (const finding of run.findings) {
    statusCounts[finding.status] += 1;
    severityCounts[finding.severity] += 1;
  }

  const report = await prisma.report.create({
    data: {
      userId,
      validationRunId: run.id,
      title: customTitle?.trim() || `Compliance Report — ${run.name}`,
      summaryJson: {
        manualFilename: run.manualDocument.originalName,
        registerFilename: run.registerDocument.originalName,
        totalFindings: run.findings.length,
        statusCounts,
        severityCounts,
      } as Prisma.InputJsonValue,
    },
    include: {
      validationRun: {
        select: {
          id: true,
          name: true,
          totalFindings: true,
          manualDocument: { select: { originalName: true } },
          registerDocument: { select: { originalName: true } },
        },
      },
    },
  });

  await recordActivity({
    userId,
    action: "REPORT_GENERATED",
    entityType: "Report",
    entityId: report.id,
    status: "SUCCESS",
    details: { title: report.title, totalFindings: run.findings.length },
  });

  return report;
}

function formatSourceCitation(sourceJson: unknown): string {
  const source = (sourceJson ?? {}) as {
    manual?: { filename?: string; pageNumber?: number | null };
    register?: { filename?: string; sheetName?: string | null; rowNumber?: number | null };
  };
  const manualPart = source.manual?.filename
    ? `${source.manual.filename} (Page ${source.manual.pageNumber ?? "-"})`
    : "Manual";
  const regPart = source.register?.filename
    ? `${source.register.filename} (${source.register.sheetName ?? "Sheet"}, Row ${source.register.rowNumber ?? "-"})`
    : "Register";
  return `${manualPart} vs ${regPart}`;
}

export async function buildReportExport(
  userId: string,
  reportId: string,
  format: "pdf" | "xlsx"
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const report = await prisma.report.findFirst({
    where: { id: reportId, userId },
    include: {
      validationRun: {
        include: {
          manualDocument: { select: { originalName: true } },
          registerDocument: { select: { originalName: true } },
          findings: { orderBy: [{ severity: "asc" }, { createdAt: "asc" }] },
        },
      },
    },
  });

  if (!report) {
    throw new AppError("Report not found.", 404, "REPORT_NOT_FOUND");
  }

  const safeSlug = report.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 48);

  if (format === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    const summarySheet = workbook.addWorksheet("Summary");
    summarySheet.addRows([
      ["DocuPilot AI Validation Report"],
      ["Report Title", report.title],
      ["Generated At", report.createdAt.toISOString()],
      ["Technical Manual", report.validationRun.manualDocument.originalName],
      ["Maintenance Register", report.validationRun.registerDocument.originalName],
      ["Total Findings", report.validationRun.findings.length],
    ]);

    const findingsSheet = workbook.addWorksheet("Findings");
    findingsSheet.addRow([
      "Asset",
      "Category",
      "Severity",
      "Review Status",
      "Requirement",
      "Actual Record",
      "Difference",
      "Source Reference",
      "AI Explanation",
      "Reviewer Notes",
    ]);

    for (const f of report.validationRun.findings) {
      findingsSheet.addRow([
        f.assetName,
        f.category,
        f.severity,
        f.status,
        f.requirementText,
        f.actualRecordText,
        f.differenceText,
        formatSourceCitation(f.sourceReferenceJson),
        f.aiExplanation,
        f.reviewerNotes ?? "",
      ]);
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      filename: `${safeSlug}.xlsx`,
    };
  }

  // PDF generation via PDFKit
  const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text("DocuPilot AI — Maintenance Validation Report", { align: "left" });
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor("#334155");
    doc.text(`Title: ${report.title}`);
    doc.text(`Generated: ${report.createdAt.toISOString()}`);
    doc.text(`Manual: ${report.validationRun.manualDocument.originalName}`);
    doc.text(`Register: ${report.validationRun.registerDocument.originalName}`);
    doc.text(`Total Findings: ${report.validationRun.findings.length}`);
    doc.moveDown(1);

    if (report.validationRun.findings.length === 0) {
      doc.fontSize(12).fillColor("#0f172a").text("No discrepancies detected during this validation run.");
    } else {
      report.validationRun.findings.forEach((f, idx) => {
        doc.fontSize(11).fillColor("#0f172a").text(`${idx + 1}. [${f.severity}] ${f.assetName} — ${f.category}`);
        doc.fontSize(9.5).fillColor("#334155");
        doc.text(`Status: ${f.status}${f.reviewerNotes ? ` | Notes: ${f.reviewerNotes}` : ""}`);
        doc.text(`Requirement: ${f.requirementText}`);
        doc.text(`Actual Record: ${f.actualRecordText}`);
        doc.text(`Difference: ${f.differenceText}`);
        doc.text(`Source Evidence: ${formatSourceCitation(f.sourceReferenceJson)}`);
        doc.text(`Explanation: ${f.aiExplanation}`);
        doc.moveDown(0.75);
      });
    }

    doc.end();
  });

  return {
    buffer: pdfBuffer,
    contentType: "application/pdf",
    filename: `${safeSlug}.pdf`,
  };
}

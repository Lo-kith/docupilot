import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middlewares/errorHandler";
import {
  buildReportExport,
  generateValidationReport,
  listUserReports,
} from "../services/report.service";
import { sendSuccess } from "../utils/apiResponse";

const generateReportSchema = z.object({
  validationRunId: z.string().min(1, "Select a validation run"),
  title: z.string().trim().max(150).optional(),
});

export async function getReports(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const reports = await listUserReports(req.user.userId);
    sendSuccess(res, reports, "Reports retrieved");
  } catch (error) {
    next(error);
  }
}

export async function createReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = generateReportSchema.parse(req.body);
    const report = await generateValidationReport(
      req.user.userId,
      parsed.validationRunId,
      parsed.title
    );
    sendSuccess(res, report, "Report generated", 201);
  } catch (error) {
    next(error);
  }
}

export async function downloadReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const formatParam = req.query.format === "xlsx" ? "xlsx" : "pdf";
    const exported = await buildReportExport(req.user.userId, String(req.params.id), formatParam);
    res.setHeader("Content-Type", exported.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${exported.filename}"`);
    res.send(exported.buffer);
  } catch (error) {
    next(error);
  }
}

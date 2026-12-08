import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middlewares/errorHandler";
import {
  getValidationRunDetail,
  listValidationRuns,
  reviewValidationFinding,
  startValidationRun,
} from "../services/validation.service";
import { sendSuccess } from "../utils/apiResponse";

const runValidationSchema = z.object({
  name: z.string().trim().max(120).optional(),
  manualDocumentId: z.string().min(1, "Select a PDF manual document"),
  registerDocumentId: z.string().min(1, "Select an Excel maintenance register"),
  knowledgeBaseId: z.string().min(1).optional(),
});

const reviewFindingSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "MANUAL_REVIEW", "PENDING"]),
  reviewerNotes: z.string().trim().max(1000).optional(),
});

export async function runValidation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = runValidationSchema.parse(req.body);
    const result = await startValidationRun(req.user.userId, parsed);
    sendSuccess(res, result, "Validation run completed", 201);
  } catch (error) {
    next(error);
  }
}

export async function getValidations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const runs = await listValidationRuns(req.user.userId);
    sendSuccess(res, runs, "Validation runs retrieved");
  } catch (error) {
    next(error);
  }
}

export async function getValidation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const detail = await getValidationRunDetail(req.user.userId, String(req.params.id));
    sendSuccess(res, detail, "Validation run details retrieved");
  } catch (error) {
    next(error);
  }
}

export async function reviewFinding(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = reviewFindingSchema.parse(req.body);
    const updated = await reviewValidationFinding(
      req.user.userId,
      String(req.params.id),
      parsed.status,
      parsed.reviewerNotes
    );
    sendSuccess(res, updated, "Validation finding review saved");
  } catch (error) {
    next(error);
  }
}

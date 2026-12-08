import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middlewares/errorHandler";
import { getUserSettingsAndHealth, updateUserSettings } from "../services/settings.service";
import { sendSuccess } from "../utils/apiResponse";

const updateSettingsSchema = z.object({
  selectedLlmModel: z.string().trim().min(1).max(120).optional(),
  embeddingProvider: z.enum(["sentence_transformers", "ollama"]).optional(),
  embeddingModel: z.string().trim().min(1).max(120).optional(),
  temperature: z.coerce.number().min(0).max(1).optional(),
});

export async function getSettings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const result = await getUserSettingsAndHealth(req.user.userId);
    sendSuccess(res, result, "Settings retrieved");
  } catch (error) {
    next(error);
  }
}

export async function patchSettings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = updateSettingsSchema.parse(req.body);
    const updated = await updateUserSettings(req.user.userId, parsed);
    sendSuccess(res, updated, "Settings updated");
  } catch (error) {
    next(error);
  }
}

import type { NextFunction, Request, Response } from "express";
import { getSystemHealth } from "../services/health.service";
import { sendSuccess } from "../utils/apiResponse";

export async function checkHealth(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const healthReport = await getSystemHealth();
    sendSuccess(res, healthReport, "Backend service is running");
  } catch (error) {
    next(error);
  }
}

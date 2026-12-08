import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middlewares/errorHandler";
import { getUserDashboardStats } from "../services/dashboard.service";
import { sendSuccess } from "../utils/apiResponse";

export async function getDashboardStats(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const stats = await getUserDashboardStats(req.user.userId);
    sendSuccess(res, stats, "Dashboard statistics retrieved");
  } catch (error) {
    next(error);
  }
}

import type { NextFunction, Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/errorHandler";
import { sendSuccess } from "../utils/apiResponse";

export async function getActivityLogs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const limitParam = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 50;
    const statusFilter = typeof req.query.status === "string" ? req.query.status : undefined;

    const logs = await prisma.activityLog.findMany({
      where: {
        userId: req.user.userId,
        ...(statusFilter && ["INFO", "SUCCESS", "WARNING", "ERROR"].includes(statusFilter)
          ? { status: statusFilter as "INFO" | "SUCCESS" | "WARNING" | "ERROR" }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    sendSuccess(res, logs, "Activity logs retrieved");
  } catch (error) {
    next(error);
  }
}

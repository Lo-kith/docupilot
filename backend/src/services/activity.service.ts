import type { ActivityStatus, Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { logger } from "../utils/logger";

export interface ActivityLogInput {
  userId: string;
  action: string;
  entityType: string;
  entityId?: string;
  status?: ActivityStatus;
  details?: Record<string, unknown>;
}

export async function recordActivity(input: ActivityLogInput): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        userId: input.userId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        status: input.status ?? "INFO",
        detailsJson: (input.details ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (error) {
    logger.warn("Failed to persist activity log entry", {
      action: input.action,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

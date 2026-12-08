import axios from "axios";
import { envConfig } from "../config/env";
import { logger } from "../utils/logger";

export interface DownstreamServiceStatus {
  status: "reachable" | "unreachable" | "configured" | "not_configured";
  detail: string;
}

export interface SystemHealthReport {
  service: string;
  status: "ok" | "degraded";
  environment: string;
  uptimeSeconds: number;
  dependencies: {
    database: DownstreamServiceStatus;
    redis: DownstreamServiceStatus;
    aiEngine: DownstreamServiceStatus & { data?: Record<string, unknown> };
  };
}

export async function getSystemHealth(): Promise<SystemHealthReport> {
  const uptimeSeconds = Math.floor(process.uptime());

  const databaseStatus: DownstreamServiceStatus = envConfig.DATABASE_URL
    ? { status: "configured", detail: "DATABASE_URL is configured (connection pool added in Phase 2)" }
    : { status: "not_configured", detail: "DATABASE_URL is not set in environment" };

  const redisStatus: DownstreamServiceStatus = envConfig.REDIS_URL
    ? { status: "configured", detail: `REDIS_URL configured at ${envConfig.REDIS_URL}` }
    : { status: "not_configured", detail: "REDIS_URL is not set in environment" };

  let aiEngineStatus: DownstreamServiceStatus & { data?: Record<string, unknown> };

  try {
    const response = await axios.get<Record<string, unknown>>(`${envConfig.AI_ENGINE_URL}/health`, {
      timeout: 2500,
    });
    aiEngineStatus = {
      status: "reachable",
      detail: `Connected to AI Engine at ${envConfig.AI_ENGINE_URL}`,
      data: response.data,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Connection failed";
    logger.warn("AI Engine health check unreachable", {
      aiEngineUrl: envConfig.AI_ENGINE_URL,
      error: errorMessage,
    });
    aiEngineStatus = {
      status: "unreachable",
      detail: `AI Engine not reachable at ${envConfig.AI_ENGINE_URL}`,
    };
  }

  const overallStatus = aiEngineStatus.status === "reachable" ? "ok" : "degraded";

  return {
    service: "docupilot-backend",
    status: overallStatus,
    environment: envConfig.NODE_ENV,
    uptimeSeconds,
    dependencies: {
      database: databaseStatus,
      redis: redisStatus,
      aiEngine: aiEngineStatus,
    },
  };
}

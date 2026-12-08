import axios from "axios";
import Redis from "ioredis";
import { envConfig } from "../config/env";
import { prisma } from "../config/prisma";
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

async function checkPostgresHealth(): Promise<DownstreamServiceStatus> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "reachable",
      detail: "Connected to PostgreSQL via Prisma.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database ping failed";
    logger.warn("PostgreSQL health check failed", { error: message });
    return {
      status: "unreachable",
      detail: `PostgreSQL unreachable: ${message}`,
    };
  }
}

export async function checkRedisReachability(): Promise<DownstreamServiceStatus> {
  const client = new Redis(envConfig.REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 1200,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
  });
  client.on("error", () => {
    // Handled explicitly during connect/ping
  });

  try {
    await client.connect();
    const pong = await client.ping();
    await client.quit();
    return {
      status: "reachable",
      detail: `Connected to Redis (${pong}) at ${envConfig.REDIS_URL}.`,
    };
  } catch {
    client.disconnect();
    return {
      status: "unreachable",
      detail: `Redis offline at ${envConfig.REDIS_URL} (in-process fallback active).`,
    };
  }
}

export async function getSystemHealth(): Promise<SystemHealthReport> {
  const uptimeSeconds = Math.floor(process.uptime());

  const [databaseStatus, redisStatus] = await Promise.all([
    checkPostgresHealth(),
    checkRedisReachability(),
  ]);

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

  const overallStatus =
    databaseStatus.status === "reachable" && aiEngineStatus.status === "reachable"
      ? "ok"
      : "degraded";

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

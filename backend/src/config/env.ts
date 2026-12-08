import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  BACKEND_PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  AI_ENGINE_URL: z.string().url().default("http://localhost:8000"),
  JWT_SECRET: z.string().min(16).default("change-me-in-local-env-only-dev-secret"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  STORAGE_ROOT: z.string().default("../storage"),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().default(50),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid backend environment configuration:", parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const envConfig = {
  ...parsedEnv.data,
  RESOLVED_STORAGE_ROOT: path.resolve(process.cwd(), parsedEnv.data.STORAGE_ROOT),
};

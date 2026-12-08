import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  BACKEND_PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  AI_ENGINE_URL: z.string().url().default("http://localhost:8000"),
  JWT_SECRET: z.string().min(16).default("change-me-in-local-env-only-dev-secret"),
  STORAGE_ROOT: z.string().default("../storage"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid backend environment configuration:", parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const envConfig = parsedEnv.data;

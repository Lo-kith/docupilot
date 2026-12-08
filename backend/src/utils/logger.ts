import { envConfig } from "../config/env";

type LogLevel = "debug" | "info" | "warn" | "error";

const LOG_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function shouldLog(level: LogLevel): boolean {
  return LOG_PRIORITY[level] >= LOG_PRIORITY[envConfig.LOG_LEVEL];
}

function formatLogEntry(level: LogLevel, message: string, context?: Record<string, unknown>): string {
  const timestamp = new Date().toISOString();
  const base = `[${timestamp}] [backend] [${level.toUpperCase()}] ${message}`;
  if (!context || Object.keys(context).length === 0) {
    return base;
  }
  return `${base} | ${JSON.stringify(context)}`;
}

export const logger = {
  debug(message: string, context?: Record<string, unknown>): void {
    if (shouldLog("debug")) {
      console.debug(formatLogEntry("debug", message, context));
    }
  },
  info(message: string, context?: Record<string, unknown>): void {
    if (shouldLog("info")) {
      console.info(formatLogEntry("info", message, context));
    }
  },
  warn(message: string, context?: Record<string, unknown>): void {
    if (shouldLog("warn")) {
      console.warn(formatLogEntry("warn", message, context));
    }
  },
  error(message: string, context?: Record<string, unknown>): void {
    if (shouldLog("error")) {
      console.error(formatLogEntry("error", message, context));
    }
  },
};

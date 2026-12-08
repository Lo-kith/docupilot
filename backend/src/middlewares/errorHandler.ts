import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { logger } from "../utils/logger";
import { sendError } from "../utils/apiResponse";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, code = "APPLICATION_ERROR", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response): Response {
  return sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`, "ROUTE_NOT_FOUND");
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): Response {
  if (error instanceof AppError) {
    logger.warn("Handled application error", {
      method: req.method,
      path: req.originalUrl,
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
    });
    return sendError(res, error.statusCode, error.message, error.code, error.details);
  }

  if (error instanceof ZodError) {
    logger.warn("Request validation failed", {
      method: req.method,
      path: req.originalUrl,
      issues: error.issues,
    });
    return sendError(res, 400, "Request validation failed", "VALIDATION_ERROR", error.flatten());
  }

  if (error instanceof MulterError) {
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file exceeds the maximum allowed size."
        : error.message;
    return sendError(res, 400, message, "UPLOAD_ERROR");
  }

  const unexpectedMessage = error instanceof Error ? error.message : "Unknown server error";
  logger.error("Unhandled backend error", {
    method: req.method,
    path: req.originalUrl,
    error: unexpectedMessage,
  });

  return sendError(res, 500, "An unexpected server error occurred", "INTERNAL_SERVER_ERROR");
}

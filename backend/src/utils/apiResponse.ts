import type { Response } from "express";

export interface ApiSuccessPayload<T> {
  success: true;
  message: string;
  data: T;
  timestamp: string;
}

export interface ApiErrorPayload {
  success: false;
  message: string;
  code: string;
  details?: unknown;
  timestamp: string;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = "OK",
  statusCode = 200
): Response<ApiSuccessPayload<T>> {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    timestamp: new Date().toISOString(),
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  code = "INTERNAL_ERROR",
  details?: unknown
): Response<ApiErrorPayload> {
  return res.status(statusCode).json({
    success: false,
    message,
    code,
    ...(details !== undefined ? { details } : {}),
    timestamp: new Date().toISOString(),
  });
}

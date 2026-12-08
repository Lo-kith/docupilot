import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { envConfig } from "../config/env";
import { AppError } from "./errorHandler";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next(new AppError("Authentication token is missing.", 401, "UNAUTHORIZED"));
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    next(new AppError("Authentication token is empty.", 401, "UNAUTHORIZED"));
    return;
  }

  try {
    const decoded = jwt.verify(token, envConfig.JWT_SECRET) as AuthenticatedUser;
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
    next();
  } catch {
    next(new AppError("Invalid or expired authentication token.", 401, "INVALID_TOKEN"));
  }
}

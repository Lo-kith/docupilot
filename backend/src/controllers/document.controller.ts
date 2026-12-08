import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middlewares/errorHandler";
import {
  createUploadedDocument,
  deleteUserDocument,
  getUserDocumentDetail,
  listUserDocuments,
  reprocessUserDocument,
} from "../services/document.service";
import { sendSuccess } from "../utils/apiResponse";

export async function uploadDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }
    if (!req.file) {
      throw new AppError("No file provided in 'file' field.", 400, "FILE_REQUIRED");
    }

    const result = await createUploadedDocument(req.user.userId, req.file);
    sendSuccess(res, result, "Document uploaded and queued for processing", 201);
  } catch (error) {
    next(error);
  }
}

export async function getDocuments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }
    const documents = await listUserDocuments(req.user.userId);
    sendSuccess(res, documents, "Documents retrieved");
  } catch (error) {
    next(error);
  }
}

export async function getDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }
    const documentId = String(req.params.id);
    const detail = await getUserDocumentDetail(req.user.userId, documentId);
    sendSuccess(res, detail, "Document details retrieved");
  } catch (error) {
    next(error);
  }
}

export async function removeDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }
    const documentId = String(req.params.id);
    await deleteUserDocument(req.user.userId, documentId);
    sendSuccess(res, { deleted: true }, "Document deleted");
  } catch (error) {
    next(error);
  }
}

export async function reprocessDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }
    const documentId = String(req.params.id);
    const result = await reprocessUserDocument(req.user.userId, documentId);
    sendSuccess(res, result, "Document queued for reprocessing");
  } catch (error) {
    next(error);
  }
}

import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middlewares/errorHandler";
import {
  attachDocumentToKnowledgeBase,
  createKnowledgeBase,
  deleteKnowledgeBase,
  getKnowledgeBaseDetail,
  listKnowledgeBases,
  removeDocumentFromKnowledgeBase,
  searchKnowledgeBase,
} from "../services/knowledgeBase.service";
import { sendSuccess } from "../utils/apiResponse";

const createKbSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional(),
  embeddingProvider: z.enum(["sentence_transformers", "ollama"]).optional(),
  embeddingModel: z.string().trim().min(2).max(120).optional(),
});

const attachDocSchema = z.object({
  documentId: z.string().min(1),
});

const searchSchema = z.object({
  query: z.string().trim().min(1).max(1000),
  topK: z.coerce.number().int().min(1).max(20).default(6),
});

export async function createKb(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = createKbSchema.parse(req.body);
    const kb = await createKnowledgeBase(req.user.userId, parsed);
    sendSuccess(res, kb, "Knowledge base created", 201);
  } catch (error) {
    next(error);
  }
}

export async function getKbs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const list = await listKnowledgeBases(req.user.userId);
    sendSuccess(res, list, "Knowledge bases retrieved");
  } catch (error) {
    next(error);
  }
}

export async function getKb(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const detail = await getKnowledgeBaseDetail(req.user.userId, String(req.params.id));
    sendSuccess(res, detail, "Knowledge base details retrieved");
  } catch (error) {
    next(error);
  }
}

export async function attachDoc(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = attachDocSchema.parse(req.body);
    const linked = await attachDocumentToKnowledgeBase(
      req.user.userId,
      String(req.params.id),
      parsed.documentId
    );
    sendSuccess(res, linked, "Document indexed in knowledge base", 201);
  } catch (error) {
    next(error);
  }
}

export async function detachDoc(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    await removeDocumentFromKnowledgeBase(
      req.user.userId,
      String(req.params.id),
      String(req.params.documentId)
    );
    sendSuccess(res, { removed: true }, "Document removed from knowledge base");
  } catch (error) {
    next(error);
  }
}

export async function removeKb(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    await deleteKnowledgeBase(req.user.userId, String(req.params.id));
    sendSuccess(res, { deleted: true }, "Knowledge base deleted");
  } catch (error) {
    next(error);
  }
}

export async function searchKb(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = searchSchema.parse(req.body);
    const results = await searchKnowledgeBase(
      req.user.userId,
      String(req.params.id),
      parsed.query,
      parsed.topK
    );
    sendSuccess(res, results, "Semantic search completed");
  } catch (error) {
    next(error);
  }
}

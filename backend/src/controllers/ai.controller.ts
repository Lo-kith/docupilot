import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middlewares/errorHandler";
import {
  deleteUserConversation,
  getUserConversationDetail,
  handleRagChat,
  listUserConversations,
} from "../services/ai.service";
import { sendSuccess } from "../utils/apiResponse";

const chatSchema = z.object({
  knowledgeBaseId: z.string().min(1, "Select a Knowledge Base"),
  question: z.string().trim().min(1, "Question cannot be empty").max(4000),
  conversationId: z.string().min(1).optional(),
  llmModel: z.string().trim().min(1).optional(),
});

export async function chatWithAi(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const parsed = chatSchema.parse(req.body);
    const result = await handleRagChat(req.user.userId, parsed);
    sendSuccess(res, result, "AI response generated");
  } catch (error) {
    next(error);
  }
}

export async function getConversations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const conversations = await listUserConversations(req.user.userId);
    sendSuccess(res, conversations, "Conversations retrieved");
  } catch (error) {
    next(error);
  }
}

export async function getConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const detail = await getUserConversationDetail(req.user.userId, String(req.params.id));
    sendSuccess(res, detail, "Conversation retrieved");
  } catch (error) {
    next(error);
  }
}

export async function removeConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    await deleteUserConversation(req.user.userId, String(req.params.id));
    sendSuccess(res, { deleted: true }, "Conversation deleted");
  } catch (error) {
    next(error);
  }
}

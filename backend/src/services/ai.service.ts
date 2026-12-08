import type { Prisma } from "@prisma/client";
import axios from "axios";
import { envConfig } from "../config/env";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/errorHandler";
import { recordActivity } from "./activity.service";

interface AiChatResponse {
  answer: string;
  citations: Array<Record<string, unknown>>;
  retrieval_info: Record<string, unknown>;
}

export async function handleRagChat(
  userId: string,
  input: {
    knowledgeBaseId: string;
    question: string;
    conversationId?: string;
    llmModel?: string;
  }
) {
  const kb = await prisma.knowledgeBase.findFirst({
    where: { id: input.knowledgeBaseId, userId },
    include: { documents: { select: { documentId: true } } },
  });

  if (!kb) {
    throw new AppError("Knowledge base not found.", 404, "KNOWLEDGE_BASE_NOT_FOUND");
  }

  const userSetting = await prisma.userSetting.findUnique({ where: { userId } });
  const targetModel = input.llmModel ?? userSetting?.selectedLlmModel;

  let conversation = input.conversationId
    ? await prisma.conversation.findFirst({
        where: { id: input.conversationId, userId },
        include: { messages: { orderBy: { createdAt: "asc" }, take: 12 } },
      })
    : null;

  if (input.conversationId && !conversation) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        userId,
        knowledgeBaseId: kb.id,
        title: input.question.trim().slice(0, 72),
        modelUsed: targetModel ?? null,
      },
      include: { messages: true },
    });
  }

  const userMessage = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: "USER",
      content: input.question.trim(),
    },
  });

  let aiReply: AiChatResponse;
  try {
    const response = await axios.post<AiChatResponse>(
      `${envConfig.AI_ENGINE_URL}/internal/chat`,
      {
        collection_name: kb.chromaCollection,
        question: input.question.trim(),
        history: conversation.messages.map((m) => ({
          role: m.role === "USER" ? "user" : "assistant",
          content: m.content,
        })),
        document_ids: kb.documents.map((d) => d.documentId),
        llm_model: targetModel,
        embedding_provider: kb.embeddingProvider,
        embedding_model: kb.embeddingModel,
      },
      { timeout: 120000 }
    );
    aiReply = response.data;
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response?.data?.detail
        ? String(error.response.data.detail)
        : error instanceof Error
          ? error.message
          : "AI service failed to respond";
    throw new AppError(`AI chat failed: ${detail}`, 502, "AI_CHAT_FAILED");
  }

  const assistantMessage = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: "ASSISTANT",
      content: aiReply.answer,
      citationsJson: aiReply.citations as Prisma.InputJsonValue,
      retrievalInfoJson: aiReply.retrieval_info as Prisma.InputJsonValue,
    },
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      modelUsed: String(aiReply.retrieval_info?.llm_model ?? targetModel ?? ""),
    },
  });

  await recordActivity({
    userId,
    action: "AI_QUERY_EXECUTED",
    entityType: "Conversation",
    entityId: conversation.id,
    status: "INFO",
    details: {
      knowledgeBaseId: kb.id,
      knowledgeBaseName: kb.name,
      foundInDocuments: aiReply.retrieval_info?.found_in_documents ?? false,
      ollamaUsed: aiReply.retrieval_info?.ollama_used ?? false,
    },
  });

  return {
    conversationId: conversation.id,
    userMessage,
    assistantMessage,
  };
}

export async function listUserConversations(userId: string) {
  return prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      knowledgeBase: {
        select: { id: true, name: true },
      },
      _count: {
        select: { messages: true },
      },
    },
  });
}

export async function getUserConversationDetail(userId: string, conversationId: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    include: {
      knowledgeBase: {
        select: { id: true, name: true },
      },
      messages: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!conversation) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }
  return conversation;
}

export async function deleteUserConversation(userId: string, conversationId: string): Promise<void> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
  });
  if (!conversation) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }
  await prisma.conversation.delete({ where: { id: conversation.id } });
}

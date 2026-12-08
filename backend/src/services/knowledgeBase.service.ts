import crypto from "node:crypto";
import axios from "axios";
import { envConfig } from "../config/env";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/errorHandler";
import { recordActivity } from "./activity.service";

export async function createKnowledgeBase(
  userId: string,
  input: {
    name: string;
    description?: string;
    embeddingProvider?: string;
    embeddingModel?: string;
  }
) {
  const existing = await prisma.knowledgeBase.findFirst({
    where: { userId, name: input.name.trim() },
  });
  if (existing) {
    throw new AppError(
      "A knowledge base with this name already exists.",
      409,
      "KNOWLEDGE_BASE_EXISTS"
    );
  }

  const userSetting = await prisma.userSetting.findUnique({ where: { userId } });
  const provider = input.embeddingProvider ?? userSetting?.embeddingProvider ?? "sentence_transformers";
  const model = input.embeddingModel ?? userSetting?.embeddingModel ?? "all-MiniLM-L6-v2";
  const chromaCollection = `kb_${crypto.randomBytes(6).toString("hex")}`;

  const knowledgeBase = await prisma.knowledgeBase.create({
    data: {
      userId,
      name: input.name.trim(),
      description: input.description?.trim() ?? null,
      chromaCollection,
      embeddingProvider: provider,
      embeddingModel: model,
    },
  });

  await recordActivity({
    userId,
    action: "KNOWLEDGE_BASE_CREATED",
    entityType: "KnowledgeBase",
    entityId: knowledgeBase.id,
    status: "SUCCESS",
    details: { name: knowledgeBase.name, embeddingModel: model },
  });

  return knowledgeBase;
}

export async function listKnowledgeBases(userId: string) {
  return prisma.knowledgeBase.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      documents: {
        include: {
          document: {
            select: {
              id: true,
              originalName: true,
              documentType: true,
              status: true,
              chunkCount: true,
              pageCount: true,
              sheetCount: true,
              rowCount: true,
            },
          },
        },
      },
      _count: {
        select: {
          conversations: true,
        },
      },
    },
  });
}

export async function getKnowledgeBaseDetail(userId: string, knowledgeBaseId: string) {
  const kb = await prisma.knowledgeBase.findFirst({
    where: { id: knowledgeBaseId, userId },
    include: {
      documents: {
        include: {
          document: true,
        },
      },
    },
  });

  if (!kb) {
    throw new AppError("Knowledge base not found.", 404, "KNOWLEDGE_BASE_NOT_FOUND");
  }

  let indexedChunks: unknown[] = [];
  try {
    const response = await axios.get<{ chunks: unknown[] }>(
      `${envConfig.AI_ENGINE_URL}/internal/collections/${kb.chromaCollection}/chunks?limit=50`,
      { timeout: 5000 }
    );
    indexedChunks = response.data.chunks ?? [];
  } catch {
    indexedChunks = [];
  }

  return {
    ...kb,
    indexedChunks,
  };
}

export async function attachDocumentToKnowledgeBase(
  userId: string,
  knowledgeBaseId: string,
  documentId: string
) {
  const [kb, doc] = await Promise.all([
    prisma.knowledgeBase.findFirst({ where: { id: knowledgeBaseId, userId } }),
    prisma.document.findFirst({ where: { id: documentId, userId } }),
  ]);

  if (!kb) {
    throw new AppError("Knowledge base not found.", 404, "KNOWLEDGE_BASE_NOT_FOUND");
  }
  if (!doc) {
    throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
  }
  if (doc.status !== "PROCESSED" || !doc.processedPath) {
    throw new AppError(
      "Document must finish processing before it can be indexed into a knowledge base.",
      400,
      "DOCUMENT_NOT_PROCESSED"
    );
  }

  try {
    const response = await axios.post<{ indexed_chunks: number }>(
      `${envConfig.AI_ENGINE_URL}/internal/index`,
      {
        collection_name: kb.chromaCollection,
        document_id: doc.id,
        processed_path: doc.processedPath,
        embedding_provider: kb.embeddingProvider,
        embedding_model: kb.embeddingModel,
      },
      { timeout: 120000 }
    );

    const indexedChunks = response.data.indexed_chunks ?? doc.chunkCount;

    const link = await prisma.knowledgeBaseDocument.upsert({
      where: {
        knowledgeBaseId_documentId: {
          knowledgeBaseId: kb.id,
          documentId: doc.id,
        },
      },
      update: {
        indexedChunkCount: indexedChunks,
        indexedAt: new Date(),
      },
      create: {
        knowledgeBaseId: kb.id,
        documentId: doc.id,
        indexedChunkCount: indexedChunks,
      },
      include: {
        document: true,
      },
    });

    await recordActivity({
      userId,
      action: "DOCUMENT_INDEXED",
      entityType: "KnowledgeBase",
      entityId: kb.id,
      status: "SUCCESS",
      details: {
        knowledgeBaseName: kb.name,
        documentId: doc.id,
        filename: doc.originalName,
        indexedChunks,
      },
    });

    return link;
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response?.data?.detail
        ? String(error.response.data.detail)
        : error instanceof Error
          ? error.message
          : "Indexing failed";
    throw new AppError(`Failed to index document: ${detail}`, 502, "INDEXING_FAILED");
  }
}

export async function removeDocumentFromKnowledgeBase(
  userId: string,
  knowledgeBaseId: string,
  documentId: string
): Promise<void> {
  const kb = await prisma.knowledgeBase.findFirst({ where: { id: knowledgeBaseId, userId } });
  if (!kb) {
    throw new AppError("Knowledge base not found.", 404, "KNOWLEDGE_BASE_NOT_FOUND");
  }

  try {
    await axios.delete(
      `${envConfig.AI_ENGINE_URL}/internal/index/${kb.chromaCollection}/document/${documentId}`,
      { timeout: 5000 }
    );
  } catch {
    // Best effort vector cleanup
  }

  await prisma.knowledgeBaseDocument.deleteMany({
    where: { knowledgeBaseId: kb.id, documentId },
  });
}

export async function deleteKnowledgeBase(userId: string, knowledgeBaseId: string): Promise<void> {
  const kb = await prisma.knowledgeBase.findFirst({ where: { id: knowledgeBaseId, userId } });
  if (!kb) {
    throw new AppError("Knowledge base not found.", 404, "KNOWLEDGE_BASE_NOT_FOUND");
  }

  try {
    await axios.delete(`${envConfig.AI_ENGINE_URL}/internal/index/${kb.chromaCollection}`, {
      timeout: 5000,
    });
  } catch {
    // Best effort Chroma collection delete
  }

  await prisma.knowledgeBase.delete({ where: { id: kb.id } });

  await recordActivity({
    userId,
    action: "KNOWLEDGE_BASE_DELETED",
    entityType: "KnowledgeBase",
    entityId: kb.id,
    status: "INFO",
    details: { name: kb.name },
  });
}

export async function searchKnowledgeBase(
  userId: string,
  knowledgeBaseId: string,
  query: string,
  topK = 6
) {
  const kb = await prisma.knowledgeBase.findFirst({
    where: { id: knowledgeBaseId, userId },
    include: { documents: { select: { documentId: true } } },
  });

  if (!kb) {
    throw new AppError("Knowledge base not found.", 404, "KNOWLEDGE_BASE_NOT_FOUND");
  }
  if (kb.documents.length === 0) {
    return { collection_name: kb.chromaCollection, query, results: [] };
  }

  try {
    const response = await axios.post(
      `${envConfig.AI_ENGINE_URL}/internal/search`,
      {
        collection_name: kb.chromaCollection,
        query,
        top_k: topK,
        document_ids: kb.documents.map((d) => d.documentId),
        embedding_provider: kb.embeddingProvider,
        embedding_model: kb.embeddingModel,
      },
      { timeout: 30000 }
    );
    return response.data;
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response?.data?.detail
        ? String(error.response.data.detail)
        : error instanceof Error
          ? error.message
          : "Semantic search failed";
    throw new AppError(`Semantic search failed: ${detail}`, 502, "SEARCH_FAILED");
  }
}

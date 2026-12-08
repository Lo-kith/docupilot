import fs from "node:fs";
import path from "node:path";
import axios from "axios";
import { envConfig } from "../config/env";
import { prisma } from "../config/prisma";
import { AppError } from "../middlewares/errorHandler";
import { enqueueDocumentProcessing } from "../queues/documentQueue";
import { recordActivity } from "./activity.service";

export async function createUploadedDocument(userId: string, file: Express.Multer.File) {
  const ext = path.extname(file.originalname).toLowerCase();
  const documentType = ext === ".pdf" ? "PDF" : "XLSX";

  const document = await prisma.document.create({
    data: {
      userId,
      filename: file.filename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      fileSize: file.size,
      documentType,
      storagePath: path.resolve(file.path),
      status: "PENDING",
    },
  });

  await recordActivity({
    userId,
    action: "DOCUMENT_UPLOADED",
    entityType: "Document",
    entityId: document.id,
    status: "INFO",
    details: {
      filename: document.originalName,
      documentType: document.documentType,
      fileSize: document.fileSize,
    },
  });

  const dispatchMode = await enqueueDocumentProcessing(document.id);

  return {
    document,
    queueMode: dispatchMode,
  };
}

export async function listUserDocuments(userId: string) {
  return prisma.document.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      knowledgeBaseDocuments: {
        select: {
          knowledgeBaseId: true,
          indexedChunkCount: true,
        },
      },
    },
  });
}

export async function getUserDocumentDetail(userId: string, documentId: string) {
  const document = await prisma.document.findFirst({
    where: { id: documentId, userId },
    include: {
      knowledgeBaseDocuments: {
        include: {
          knowledgeBase: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  if (!document) {
    throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
  }

  let preview: unknown = null;
  if (document.processedPath && fs.existsSync(document.processedPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(document.processedPath, "utf-8"));
      preview = {
        pages: Array.isArray(raw.pages) ? raw.pages.slice(0, 5) : [],
        sheets: Array.isArray(raw.sheets)
          ? raw.sheets.map((s: Record<string, unknown>) => ({
              sheet_name: s.sheet_name,
              headers: s.headers,
              row_count: s.row_count,
              rows: Array.isArray(s.rows) ? s.rows.slice(0, 20) : [],
            }))
          : [],
        chunks: Array.isArray(raw.chunks) ? raw.chunks.slice(0, 10) : [],
      };
    } catch {
      preview = null;
    }
  }

  return {
    ...document,
    preview,
  };
}

export async function deleteUserDocument(userId: string, documentId: string): Promise<void> {
  const document = await prisma.document.findFirst({
    where: { id: documentId, userId },
    include: {
      knowledgeBaseDocuments: {
        include: { knowledgeBase: true },
      },
    },
  });

  if (!document) {
    throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
  }

  // Clean up vectors from all linked ChromaDB collections
  for (const link of document.knowledgeBaseDocuments) {
    try {
      await axios.delete(
        `${envConfig.AI_ENGINE_URL}/internal/index/${link.knowledgeBase.chromaCollection}/document/${document.id}`,
        { timeout: 5000 }
      );
    } catch {
      // AI engine cleanup is best-effort during deletion
    }
  }

  await prisma.document.delete({
    where: { id: document.id },
  });

  if (document.storagePath && fs.existsSync(document.storagePath)) {
    fs.unlinkSync(document.storagePath);
  }
  if (document.processedPath && fs.existsSync(document.processedPath)) {
    fs.unlinkSync(document.processedPath);
  }

  await recordActivity({
    userId,
    action: "DOCUMENT_DELETED",
    entityType: "Document",
    entityId: document.id,
    status: "INFO",
    details: { filename: document.originalName },
  });
}

export async function reprocessUserDocument(userId: string, documentId: string) {
  const document = await prisma.document.findFirst({
    where: { id: documentId, userId },
  });

  if (!document) {
    throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
  }

  if (!fs.existsSync(document.storagePath)) {
    throw new AppError("Original uploaded file is missing from storage.", 404, "FILE_MISSING");
  }

  const updated = await prisma.document.update({
    where: { id: document.id },
    data: {
      status: "PENDING",
      errorMessage: null,
    },
  });

  await recordActivity({
    userId,
    action: "DOCUMENT_REPROCESS_QUEUED",
    entityType: "Document",
    entityId: document.id,
    status: "INFO",
    details: { filename: document.originalName },
  });

  const queueMode = await enqueueDocumentProcessing(document.id);
  return { document: updated, queueMode };
}

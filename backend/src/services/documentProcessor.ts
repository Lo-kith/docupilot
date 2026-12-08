import axios from "axios";
import type { Prisma } from "@prisma/client";
import { envConfig } from "../config/env";
import { prisma } from "../config/prisma";
import { logger } from "../utils/logger";
import { recordActivity } from "./activity.service";

interface AiExtractionResponse {
  document_id: string;
  document_type: "PDF" | "XLSX";
  processed_path: string;
  page_count: number;
  sheet_count: number;
  row_count: number;
  chunk_count: number;
  summary: string;
}

export async function processDocumentJob(documentId: string): Promise<void> {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
  });

  if (!document) {
    logger.warn("Document missing when processing job started", { documentId });
    return;
  }

  await prisma.document.update({
    where: { id: documentId },
    data: {
      status: "PROCESSING",
      errorMessage: null,
    },
  });

  try {
    logger.info("Dispatching extraction to AI Engine", {
      documentId,
      originalName: document.originalName,
      documentType: document.documentType,
    });

    const response = await axios.post<AiExtractionResponse>(
      `${envConfig.AI_ENGINE_URL}/internal/extract`,
      {
        document_id: document.id,
        filename: document.originalName,
        file_path: document.storagePath,
        document_type: document.documentType,
      },
      { timeout: 120000 }
    );

    const extracted = response.data;

    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: "PROCESSED",
        processedPath: extracted.processed_path,
        pageCount: extracted.page_count,
        sheetCount: extracted.sheet_count,
        rowCount: extracted.row_count,
        chunkCount: extracted.chunk_count,
        extractedSummary: extracted.summary,
        metadataJson: {
          pageCount: extracted.page_count,
          sheetCount: extracted.sheet_count,
          rowCount: extracted.row_count,
          chunkCount: extracted.chunk_count,
        } as Prisma.InputJsonValue,
      },
    });

    await recordActivity({
      userId: document.userId,
      action: "DOCUMENT_PROCESSED",
      entityType: "Document",
      entityId: document.id,
      status: "SUCCESS",
      details: {
        filename: document.originalName,
        chunkCount: extracted.chunk_count,
        pageCount: extracted.page_count,
        sheetCount: extracted.sheet_count,
        rowCount: extracted.row_count,
      },
    });
  } catch (error) {
    const detail =
      axios.isAxiosError(error) && error.response?.data?.detail
        ? String(error.response.data.detail)
        : error instanceof Error
          ? error.message
          : "Document extraction failed";

    logger.error("Document processing failed", { documentId, error: detail });

    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: "FAILED",
        errorMessage: detail,
      },
    });

    await recordActivity({
      userId: document.userId,
      action: "DOCUMENT_PROCESSING_FAILED",
      entityType: "Document",
      entityId: document.id,
      status: "ERROR",
      details: {
        filename: document.originalName,
        error: detail,
      },
    });
  }
}

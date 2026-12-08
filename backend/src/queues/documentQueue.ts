import { Queue, Worker } from "bullmq";
import Redis from "ioredis";
import { envConfig } from "../config/env";
import { processDocumentJob } from "../services/documentProcessor";
import { logger } from "../utils/logger";

const QUEUE_NAME = "document-processing";

let bullQueue: Queue<{ documentId: string }> | null = null;
let bullWorker: Worker<{ documentId: string }> | null = null;
let redisAvailable = false;

export async function initializeDocumentQueue(): Promise<void> {
  if (envConfig.NODE_ENV === "test") {
    return;
  }

  const probe = new Redis(envConfig.REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 1200,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
  });
  probe.on("error", () => {});

  try {
    await probe.connect();
    await probe.ping();
    await probe.quit();
    redisAvailable = true;
  } catch {
    probe.disconnect();
    redisAvailable = false;
    logger.warn("Redis is offline; using in-process async job execution fallback", {
      redisUrl: envConfig.REDIS_URL,
    });
    return;
  }

  const connection = new Redis(envConfig.REDIS_URL, {
    maxRetriesPerRequest: null,
  });

  bullQueue = new Queue<{ documentId: string }>(QUEUE_NAME, { connection });
  bullWorker = new Worker<{ documentId: string }>(
    QUEUE_NAME,
    async (job) => {
      await processDocumentJob(job.data.documentId);
    },
    { connection, concurrency: 2 }
  );

  bullWorker.on("failed", (job, err) => {
    logger.error("BullMQ worker job failed", {
      jobId: job?.id,
      documentId: job?.data?.documentId,
      error: err.message,
    });
  });

  logger.info("BullMQ document-processing queue and worker initialized", {
    redisUrl: envConfig.REDIS_URL,
  });
}

export async function enqueueDocumentProcessing(documentId: string): Promise<"bullmq" | "inline"> {
  if (redisAvailable && bullQueue) {
    await bullQueue.add(
      "extract-document",
      { documentId },
      {
        attempts: 2,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 50,
        removeOnFail: 50,
      }
    );
    return "bullmq";
  }

  setImmediate(() => {
    void processDocumentJob(documentId);
  });
  return "inline";
}

export async function closeDocumentQueue(): Promise<void> {
  await bullWorker?.close();
  await bullQueue?.close();
}

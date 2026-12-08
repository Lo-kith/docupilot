import { createApp } from "./app";
import { envConfig } from "./config/env";
import { prisma } from "./config/prisma";
import { closeDocumentQueue, initializeDocumentQueue } from "./queues/documentQueue";
import { logger } from "./utils/logger";

async function startServer(): Promise<void> {
  await initializeDocumentQueue();

  const app = createApp();
  const server = app.listen(envConfig.BACKEND_PORT, () => {
    logger.info("DocuPilot AI Backend started", {
      port: envConfig.BACKEND_PORT,
      environment: envConfig.NODE_ENV,
      frontendOrigin: envConfig.FRONTEND_ORIGIN,
      aiEngineUrl: envConfig.AI_ENGINE_URL,
    });
  });

  const shutdown = async (signal: string) => {
    logger.info("Shutting down backend", { signal });
    await closeDocumentQueue();
    await prisma.$disconnect();
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void startServer();

import { createApp } from "./app";
import { envConfig } from "./config/env";
import { logger } from "./utils/logger";

const app = createApp();

app.listen(envConfig.BACKEND_PORT, () => {
  logger.info("DocuPilot AI Backend started", {
    port: envConfig.BACKEND_PORT,
    environment: envConfig.NODE_ENV,
    frontendOrigin: envConfig.FRONTEND_ORIGIN,
    aiEngineUrl: envConfig.AI_ENGINE_URL,
  });
});

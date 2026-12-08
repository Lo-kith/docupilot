import { Router } from "express";
import { activityRouter } from "./activity.routes";
import { aiRouter } from "./ai.routes";
import { authRouter } from "./auth.routes";
import { dashboardRouter } from "./dashboard.routes";
import { documentRouter } from "./document.routes";
import { healthRouter } from "./health.routes";
import { knowledgeBaseRouter } from "./knowledgeBase.routes";
import { reportRouter } from "./report.routes";
import { settingsRouter } from "./settings.routes";
import { validationRouter } from "./validation.routes";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/documents", documentRouter);
apiRouter.use("/knowledge-bases", knowledgeBaseRouter);
apiRouter.use("/ai", aiRouter);
apiRouter.use("/validation", validationRouter);
apiRouter.use("/reports", reportRouter);
apiRouter.use("/activity", activityRouter);
apiRouter.use("/settings", settingsRouter);

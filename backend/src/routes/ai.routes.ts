import { Router } from "express";
import {
  chatWithAi,
  getConversation,
  getConversations,
  removeConversation,
} from "../controllers/ai.controller";
import { authenticate } from "../middlewares/auth";

export const aiRouter = Router();

aiRouter.use(authenticate);

aiRouter.post("/chat", chatWithAi);
aiRouter.get("/conversations", getConversations);
aiRouter.get("/conversations/:id", getConversation);
aiRouter.delete("/conversations/:id", removeConversation);

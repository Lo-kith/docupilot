import { Router } from "express";
import {
  attachDoc,
  createKb,
  detachDoc,
  getKb,
  getKbs,
  removeKb,
  searchKb,
} from "../controllers/knowledgeBase.controller";
import { authenticate } from "../middlewares/auth";

export const knowledgeBaseRouter = Router();

knowledgeBaseRouter.use(authenticate);

knowledgeBaseRouter.post("/", createKb);
knowledgeBaseRouter.get("/", getKbs);
knowledgeBaseRouter.get("/:id", getKb);
knowledgeBaseRouter.delete("/:id", removeKb);
knowledgeBaseRouter.post("/:id/documents", attachDoc);
knowledgeBaseRouter.delete("/:id/documents/:documentId", detachDoc);
knowledgeBaseRouter.post("/:id/search", searchKb);

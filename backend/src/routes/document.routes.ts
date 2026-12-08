import { Router } from "express";
import {
  getDocument,
  getDocuments,
  removeDocument,
  reprocessDocument,
  uploadDocument,
} from "../controllers/document.controller";
import { authenticate } from "../middlewares/auth";
import { documentUploadMiddleware } from "../middlewares/upload";

export const documentRouter = Router();

documentRouter.use(authenticate);

documentRouter.post("/upload", documentUploadMiddleware.single("file"), uploadDocument);
documentRouter.get("/", getDocuments);
documentRouter.get("/:id", getDocument);
documentRouter.delete("/:id", removeDocument);
documentRouter.post("/:id/reprocess", reprocessDocument);

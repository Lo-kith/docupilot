import { Router } from "express";
import { createReport, downloadReport, getReports } from "../controllers/report.controller";
import { authenticate } from "../middlewares/auth";

export const reportRouter = Router();

reportRouter.use(authenticate);

reportRouter.get("/", getReports);
reportRouter.post("/generate", createReport);
reportRouter.get("/:id/download", downloadReport);

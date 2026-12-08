import { Router } from "express";
import { getActivityLogs } from "../controllers/activity.controller";
import { authenticate } from "../middlewares/auth";

export const activityRouter = Router();

activityRouter.use(authenticate);
activityRouter.get("/", getActivityLogs);

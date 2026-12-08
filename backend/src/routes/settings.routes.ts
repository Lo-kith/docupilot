import { Router } from "express";
import { getSettings, patchSettings } from "../controllers/settings.controller";
import { authenticate } from "../middlewares/auth";

export const settingsRouter = Router();

settingsRouter.use(authenticate);

settingsRouter.get("/", getSettings);
settingsRouter.patch("/", patchSettings);

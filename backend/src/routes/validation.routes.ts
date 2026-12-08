import { Router } from "express";
import {
  getValidation,
  getValidations,
  reviewFinding,
  runValidation,
} from "../controllers/validation.controller";
import { authenticate } from "../middlewares/auth";

export const validationRouter = Router();

validationRouter.use(authenticate);

validationRouter.post("/run", runValidation);
validationRouter.get("/", getValidations);
validationRouter.get("/:id", getValidation);
validationRouter.patch("/:id/review", reviewFinding);

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { envConfig } from "../config/env";
import { AppError } from "./errorHandler";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
]);

const ALLOWED_EXTENSIONS = new Set([".pdf", ".xlsx"]);

const uploadDirectory = path.join(envConfig.RESOLVED_STORAGE_ROOT, "uploads");
fs.mkdirSync(uploadDirectory, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    fs.mkdirSync(uploadDirectory, { recursive: true });
    callback(null, uploadDirectory);
  },
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const baseName = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 48);
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    callback(null, `${baseName || "document"}-${uniqueSuffix}${ext}`);
  },
});

export const documentUploadMiddleware = multer({
  storage,
  limits: {
    fileSize: envConfig.MAX_UPLOAD_MB * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      callback(
        new AppError(
          "Only .pdf manuals and macro-free .xlsx maintenance workbooks are allowed.",
          400,
          "INVALID_FILE_TYPE"
        )
      );
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      callback(
        new AppError(
          `Unsupported file MIME type '${file.mimetype}'. Upload a valid PDF or XLSX file.`,
          400,
          "INVALID_MIME_TYPE"
        )
      );
      return;
    }

    callback(null, true);
  },
});

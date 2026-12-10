# DocuPilot AI — Enterprise Document Intelligence & Workflow Automation Platform

DocuPilot AI helps industrial maintenance teams extract structured knowledge from technical PDF equipment manuals and Excel maintenance registers, query them with grounded RAG citations, and validate maintenance compliance.

---

## Architecture Overview

DocuPilot AI is organized as a three-service monorepo:

```text
docupilot/
├── frontend/          # Next.js 16 (App Router, TypeScript, Tailwind CSS, Recharts, Zustand)
├── backend/           # Node.js + Express (TypeScript, Prisma, PostgreSQL, BullMQ/Redis, JWT)
├── ai-engine/         # Python + FastAPI (PyMuPDF, pandas/openpyxl, ChromaDB, Sentence Transformers, Ollama)
├── storage/
│   ├── uploads/       # Uploaded PDF/XLSX files (gitignored)
│   ├── processed/     # Normalized JSON extractions (gitignored)
│   └── chroma/        # Persistent ChromaDB vector collections (gitignored)
├── docker-compose.yml # Redis & optional PostgreSQL infrastructure
├── .env.example       # Unified environment variable template
└── README.md
```

### Service Communication Flow

1. **Frontend (`http://localhost:3000`)** sends authenticated REST requests (JWT Bearer token) to **Express Backend (`http://localhost:4000/api`)**.
2. **Express Backend** handles user registration/login, PostgreSQL persistence via **Prisma**, Multer file storage, **BullMQ + Redis** background job queuing (with automatic in-process fallback when Redis is offline locally), and PDF/Excel report exports.
3. **Express Backend** calls **FastAPI AI Engine (`http://localhost:8000/internal/*`)** internally for extraction, chunking, embedding generation, ChromaDB indexing/search, grounded RAG chat, and manual-vs-register compliance validation.
4. **AI Engine** connects to **ChromaDB** and **Ollama (`http://localhost:11434`)** without exposing private URLs or database credentials to the browser.

> **Note on Ollama Models:** DocuPilot AI never triggers automatic model downloads. It inspects locally installed models via Ollama's `/api/tags` endpoint and uses whichever model you select in Settings.

---

## Implemented Modules

- **Authentication (`/login`, `/register`, `/api/auth/*`):** Password hashing (`bcryptjs`), JWT access tokens, protected routes, and user-scoped data isolation.
- **Dashboard (`/`):** Live KPI cards, document processing chart (`Recharts`), validation counts, recent activity feed, and live service health.
- **Document Management (`/documents`, `/api/documents/*`):** Drag-and-drop PDF & XLSX upload with progress bar, background extraction (PyMuPDF + openpyxl), document preview modal, delete, and reprocess.
- **Knowledge Base (`/knowledge-base`, `/api/knowledge-bases/*`):** Collections, embedding & ChromaDB indexing, chunk metadata inspector, and semantic search.
- **AI Assistant (`/assistant`, `/api/ai/*`):** Grounded RAG Q&A with conversation history, retrieved source passages, PDF page & Excel sheet/row citations, confidence indicators, and explicit "not found" fallback.
- **Validation Center (`/validation`, `/api/validation/*`):** Compares manual inspection rules against Excel register rows (`MISSING_MAINTENANCE`, `OVERDUE_INSPECTION`, `INCORRECT_VALUE`, `CONFLICTING_RECORD`, `MISSING_EVIDENCE`) with Approve / Reject / Manual Review workflow.
- **Reports (`/reports`, `/api/reports/*`):** Generates validation reports and exports directly to **PDF** (`pdfkit`) and **Excel (.xlsx)** (`exceljs`) with source citations and reviewer decisions.
- **Activity Logs (`/activity`, `/api/activity`):** Filterable chronological audit log.
- **Settings (`/settings`, `/api/settings`):** Ollama connection & installed model inspector, LLM & embedding model configuration, and system health diagnostics.

## UI
![alt text](image.png)
![alt text](image-1.png)
![alt text](image-2.png)

## Running Locally

### 1. Start Infrastructure (Optional Redis via Docker)

PostgreSQL 18 is running locally (`docupilot_ai` database migrated via Prisma). If you want BullMQ backed by Redis, start Docker Desktop and run:

```powershell
docker compose up -d redis
```

*(If Redis is offline, the backend automatically logs a warning and processes extraction jobs asynchronously in-process.)*

### 2. Start FastAPI AI Engine (Port 8000)

```powershell
cd d:\builds\docupilot\ai-engine
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

### 3. Start Express Backend (Port 4000)

```powershell
cd d:\builds\docupilot\backend
npx prisma migrate deploy
npm run dev
```

### 4. Start Next.js Frontend (Port 3000)

```powershell
cd d:\builds\docupilot\frontend
npm run dev
```

Open **`http://localhost:3000`**, register an engineer account, and start uploading PDF manuals and Excel maintenance registers.

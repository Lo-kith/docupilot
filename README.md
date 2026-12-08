# DocuPilot AI — Enterprise Document Intelligence & Workflow Automation Platform

DocuPilot AI helps industrial maintenance teams extract structured knowledge from technical PDF equipment manuals and Excel maintenance registers, query them with grounded RAG citations, and validate maintenance compliance.

---

## Architecture Overview

DocuPilot AI is organized as a three-service monorepo:

```text
docupilot/
├── frontend/          # Next.js 16 (App Router, TypeScript, Tailwind CSS)
├── backend/           # Node.js + Express (TypeScript, Zod, Prisma/BullMQ in Phase 2+)
├── ai-engine/         # Python + FastAPI (Pydantic, Ollama HTTP client, RAG/Validation)
├── storage/
│   ├── uploads/       # Uploaded PDF/XLSX binaries (gitignored)
│   └── processed/     # Normalized extraction artifacts (gitignored)
├── docker-compose.yml # Local infrastructure (Redis, optional PostgreSQL container)
├── .env.example       # Unified environment variable template
└── README.md
```

### Service Communication Flow

1. **Frontend (`http://localhost:3000`)** sends REST requests to **Backend (`http://localhost:4000/api`)** using Axios.
2. **Backend** enforces authentication, input validation, database persistence (PostgreSQL), and background job orchestration (Redis + BullMQ).
3. **Backend** communicates internally with **AI Engine (`http://localhost:8000`)** for extraction, chunking, embeddings, retrieval, and validation.
4. **AI Engine** connects to **ChromaDB** for vector storage and **Ollama (`http://localhost:11434`)** for local LLM inference without exposing private URLs or credentials to the browser.

> **Note on Ollama Models:** DocuPilot AI never triggers automatic model downloads. It inspects installed models via Ollama's `/api/tags` endpoint and uses whichever model you choose to install locally.

---

## Environment Inspection (Phase 1 Baseline)

- **Node.js:** `v26.8.2` (`npm 11.6.1`)
- **Python:** `3.14.7`
- **PostgreSQL:** `18.7` (`postgresql-x64-18` Windows service running)
- **Docker:** `29.9.3` (Docker Desktop installed; start daemon to run Redis container)
- **Redis:** Not natively installed on Windows (provided via `docker-compose.yml` `redis` service)
- **Ollama:** Model manifests cached at `D:\ollama\models` (`llama3.2:3b`, `nomic-embed-text:latest`, `qwen3:4b`); Ollama server not currently active on port `11434`

---

## Phase Progress

- [x] **Phase 1:** Monorepo structure, Next.js frontend shell, Express TypeScript API (`GET /api/health`), FastAPI AI Engine (`/health`, `/ollama/status`), Ollama HTTP client logic, Docker Compose, `.env.example`, and automated smoke tests.
- [ ] **Phase 2:** PostgreSQL + Prisma schema, JWT authentication (`/api/auth/*`), protected routes, and user ownership model.
- [ ] **Phase 3:** Document uploads (`Multer`), BullMQ + Redis job queue, PDF/XLSX extraction pipeline.
- [ ] **Phase 4:** Knowledge Base collections, chunking, embeddings, and ChromaDB semantic search.
- [ ] **Phase 5:** Grounded RAG AI Assistant with PDF page and Excel sheet/row citations.
- [ ] **Phase 6:** Maintenance Validation Center (manual requirements vs. Excel records) and human review workflow.
- [ ] **Phase 7:** Compliance Reports (PDF/Excel export), Activity Logs, Dashboard analytics, and Settings management.

---

## Local Setup & Verification Commands (Phase 1)

### 1. Configure Environment Files

Copy the example environment files for each service:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item ai-engine\.env.example ai-engine\.env
Copy-Item frontend\.env.example frontend\.env.local
```

### 2. Install & Run the Express Backend

```powershell
cd backend
npm install
npm run typecheck
npm test
npm run dev
```

Verify health endpoint: `http://localhost:4000/api/health`

### 3. Install & Run the FastAPI AI Engine

```powershell
cd ai-engine
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest
uvicorn app.main:app --reload --port 8000
```

Verify health endpoint: `http://localhost:8000/health`

### 4. Install & Run the Next.js Frontend

```powershell
cd frontend
npm install
npm run lint
npm run build
npm run dev
```

Open `http://localhost:3000` in your browser.

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export interface AuthPayload {
  token: string;
  user: UserProfile;
}

export type DocumentStatus = "PENDING" | "PROCESSING" | "PROCESSED" | "FAILED";
export type DocumentType = "PDF" | "XLSX";

export interface DocumentItem {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  documentType: DocumentType;
  status: DocumentStatus;
  errorMessage: string | null;
  pageCount: number;
  sheetCount: number;
  rowCount: number;
  chunkCount: number;
  extractedSummary: string | null;
  createdAt: string;
  updatedAt: string;
  knowledgeBaseDocuments?: Array<{
    knowledgeBaseId: string;
    indexedChunkCount: number;
  }>;
}

export interface DocumentDetail extends DocumentItem {
  preview: {
    pages: Array<{ page_number: number; text: string }>;
    sheets: Array<{
      sheet_name: string;
      headers: string[];
      row_count: number;
      rows: Array<{ row_number: number; values: Record<string, unknown>; summary_text: string }>;
    }>;
    chunks: Array<{
      chunk_id: string;
      content: string;
      page_number?: number | null;
      sheet_name?: string | null;
      row_number?: number | null;
    }>;
  } | null;
}

export interface KnowledgeBaseItem {
  id: string;
  name: string;
  description: string | null;
  chromaCollection: string;
  embeddingProvider: string;
  embeddingModel: string;
  createdAt: string;
  documents: Array<{
    id: string;
    documentId: string;
    indexedChunkCount: number;
    indexedAt: string;
    document: DocumentItem;
  }>;
  _count?: {
    conversations: number;
  };
}

export interface KnowledgeBaseDetail extends KnowledgeBaseItem {
  indexedChunks: Array<{
    chunk_id: string;
    content: string;
    filename?: string;
    document_type?: string;
    page_number?: number;
    sheet_name?: string;
    row_number?: number;
  }>;
}

export interface SemanticSearchResult {
  chunk_id: string;
  document_id: string;
  filename: string;
  document_type: string;
  content: string;
  score: number;
  page_number: number | null;
  sheet_name: string | null;
  row_number: number | null;
  row_end: number | null;
}

export interface CitationItem {
  source_index: number;
  chunk_id: string;
  document_id: string;
  filename: string;
  document_type: string;
  page_number: number | null;
  sheet_name: string | null;
  row_number: number | null;
  row_end: number | null;
  score: number;
  excerpt: string;
}

export interface RetrievalInfo {
  found_in_documents: boolean;
  confidence: "high" | "medium" | "low" | "none";
  retrieved_count: number;
  relevant_count?: number;
  top_score: number | null;
  llm_model: string;
  ollama_used: boolean;
}

export interface ChatMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citationsJson?: CitationItem[] | null;
  retrievalInfoJson?: RetrievalInfo | null;
  createdAt: string;
}

export interface ConversationItem {
  id: string;
  knowledgeBaseId: string;
  title: string;
  modelUsed: string | null;
  createdAt: string;
  updatedAt: string;
  knowledgeBase: { id: string; name: string };
  _count?: { messages: number };
}

export interface ConversationDetail extends ConversationItem {
  messages: ChatMessage[];
}

export type FindingCategory =
  | "MISSING_MAINTENANCE"
  | "OVERDUE_INSPECTION"
  | "INCORRECT_VALUE"
  | "CONFLICTING_RECORD"
  | "MISSING_EVIDENCE";

export type FindingSeverity = "HIGH" | "MEDIUM" | "LOW";
export type FindingStatus = "PENDING" | "APPROVED" | "REJECTED" | "MANUAL_REVIEW";

export interface ValidationFinding {
  id: string;
  validationRunId: string;
  category: FindingCategory;
  severity: FindingSeverity;
  assetName: string;
  requirementText: string;
  actualRecordText: string;
  differenceText: string;
  sourceReferenceJson: {
    manual?: { filename?: string; pageNumber?: number | null };
    register?: { filename?: string; sheetName?: string | null; rowNumber?: number | null };
  };
  aiExplanation: string;
  status: FindingStatus;
  reviewerNotes: string | null;
  reviewedAt: string | null;
}

export interface ValidationRunItem {
  id: string;
  name: string;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  totalFindings: number;
  summaryJson: Record<string, unknown> | null;
  createdAt: string;
  completedAt: string | null;
  manualDocument: { id: string; originalName: string };
  registerDocument: { id: string; originalName: string };
  findings: ValidationFinding[];
}

export interface ReportItem {
  id: string;
  validationRunId: string;
  title: string;
  summaryJson: {
    manualFilename?: string;
    registerFilename?: string;
    totalFindings?: number;
    statusCounts?: Record<string, number>;
    severityCounts?: Record<string, number>;
  };
  createdAt: string;
  validationRun: {
    id: string;
    name: string;
    totalFindings: number;
  };
}

export interface ActivityLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  status: "INFO" | "SUCCESS" | "WARNING" | "ERROR";
  detailsJson: Record<string, unknown> | null;
  createdAt: string;
}

export interface DashboardStats {
  documents: {
    total: number;
    processed: number;
    pendingJobs: number;
    failed: number;
    byStatus: Array<{ status: string; count: number }>;
  };
  knowledgeBases: {
    totalCollections: number;
    indexedDocuments: number;
    totalChunks: number;
  };
  aiAssistant: {
    totalConversations: number;
  };
  validation: {
    totalRuns: number;
    totalFindings: number;
    byStatus: Record<string, number>;
    bySeverity: Record<string, number>;
  };
  recentActivity: ActivityLogItem[];
}

export interface UserSetting {
  id: string;
  selectedLlmModel: string;
  embeddingProvider: "sentence_transformers" | "ollama";
  embeddingModel: string;
  temperature: number;
  updatedAt: string;
}

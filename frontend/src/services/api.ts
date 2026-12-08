import axios from "axios";
import { apiClient } from "@/lib/api-client";
import type {
  ActivityLogItem,
  AuthPayload,
  ChatMessage,
  ConversationDetail,
  ConversationItem,
  DashboardStats,
  DocumentDetail,
  DocumentItem,
  FindingStatus,
  KnowledgeBaseDetail,
  KnowledgeBaseItem,
  ReportItem,
  SemanticSearchResult,
  UserProfile,
  UserSetting,
  ValidationFinding,
  ValidationRunItem,
} from "@/types/api";
import type { ApiResponse, SystemHealthReport } from "@/types/health";

export function extractApiErrorMessage(error: unknown, fallback = "Request failed"): string {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as { message?: string } | undefined;
    if (payload?.message) return payload.message;
    if (error.message) return error.message;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

export const authApi = {
  async register(data: { name: string; email: string; password: string }): Promise<AuthPayload> {
    const res = await apiClient.post<ApiResponse<AuthPayload>>("/auth/register", data);
    return res.data.data;
  },
  async login(data: { email: string; password: string }): Promise<AuthPayload> {
    const res = await apiClient.post<ApiResponse<AuthPayload>>("/auth/login", data);
    return res.data.data;
  },
  async me(): Promise<UserProfile> {
    const res = await apiClient.get<ApiResponse<UserProfile>>("/auth/me");
    return res.data.data;
  },
};

export const dashboardApi = {
  async getStats(): Promise<DashboardStats> {
    const res = await apiClient.get<ApiResponse<DashboardStats>>("/dashboard/stats");
    return res.data.data;
  },
};

export const documentsApi = {
  async list(): Promise<DocumentItem[]> {
    const res = await apiClient.get<ApiResponse<DocumentItem[]>>("/documents");
    return res.data.data;
  },
  async get(id: string): Promise<DocumentDetail> {
    const res = await apiClient.get<ApiResponse<DocumentDetail>>(`/documents/${id}`);
    return res.data.data;
  },
  async upload(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<{ document: DocumentItem; queueMode: string }> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await apiClient.post<ApiResponse<{ document: DocumentItem; queueMode: string }>>(
      "/documents/upload",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (evt) => {
          if (evt.total && onProgress) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      }
    );
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/documents/${id}`);
  },
  async reprocess(id: string): Promise<void> {
    await apiClient.post(`/documents/${id}/reprocess`);
  },
};

export const knowledgeBaseApi = {
  async list(): Promise<KnowledgeBaseItem[]> {
    const res = await apiClient.get<ApiResponse<KnowledgeBaseItem[]>>("/knowledge-bases");
    return res.data.data;
  },
  async get(id: string): Promise<KnowledgeBaseDetail> {
    const res = await apiClient.get<ApiResponse<KnowledgeBaseDetail>>(`/knowledge-bases/${id}`);
    return res.data.data;
  },
  async create(payload: {
    name: string;
    description?: string;
    embeddingProvider?: "sentence_transformers" | "ollama";
    embeddingModel?: string;
  }): Promise<KnowledgeBaseItem> {
    const res = await apiClient.post<ApiResponse<KnowledgeBaseItem>>("/knowledge-bases", payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/knowledge-bases/${id}`);
  },
  async attachDocument(knowledgeBaseId: string, documentId: string): Promise<void> {
    // Indexing generates embeddings and may take a while on first model load.
    await apiClient.post(
      `/knowledge-bases/${knowledgeBaseId}/documents`,
      { documentId },
      { timeout: 120000 }
    );
  },
  async detachDocument(knowledgeBaseId: string, documentId: string): Promise<void> {
    await apiClient.delete(`/knowledge-bases/${knowledgeBaseId}/documents/${documentId}`);
  },
  async search(
    knowledgeBaseId: string,
    query: string,
    topK = 6
  ): Promise<{ results: SemanticSearchResult[] }> {
    const res = await apiClient.post<ApiResponse<{ results: SemanticSearchResult[] }>>(
      `/knowledge-bases/${knowledgeBaseId}/search`,
      { query, topK },
      { timeout: 60000 }
    );
    return res.data.data;
  },
};

export const aiApi = {
  async listConversations(): Promise<ConversationItem[]> {
    const res = await apiClient.get<ApiResponse<ConversationItem[]>>("/ai/conversations");
    return res.data.data;
  },
  async getConversation(id: string): Promise<ConversationDetail> {
    const res = await apiClient.get<ApiResponse<ConversationDetail>>(`/ai/conversations/${id}`);
    return res.data.data;
  },
  async deleteConversation(id: string): Promise<void> {
    await apiClient.delete(`/ai/conversations/${id}`);
  },
  async chat(payload: {
    knowledgeBaseId: string;
    question: string;
    conversationId?: string;
    llmModel?: string;
  }): Promise<{
    conversationId: string;
    userMessage: ChatMessage;
    assistantMessage: ChatMessage;
  }> {
    const res = await apiClient.post<
      ApiResponse<{
        conversationId: string;
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
      }>
    >("/ai/chat", payload, { timeout: 120000 });
    return res.data.data;
  },
};

export const validationApi = {
  async list(): Promise<ValidationRunItem[]> {
    const res = await apiClient.get<ApiResponse<ValidationRunItem[]>>("/validation");
    return res.data.data;
  },
  async get(id: string): Promise<ValidationRunItem> {
    const res = await apiClient.get<ApiResponse<ValidationRunItem>>(`/validation/${id}`);
    return res.data.data;
  },
  async run(payload: {
    name?: string;
    manualDocumentId: string;
    registerDocumentId: string;
  }): Promise<ValidationRunItem> {
    // Validation compares documents via the AI engine and can exceed the default timeout.
    const res = await apiClient.post<ApiResponse<ValidationRunItem>>("/validation/run", payload, {
      timeout: 120000,
    });
    return res.data.data;
  },
  async reviewFinding(
    findingId: string,
    status: FindingStatus,
    reviewerNotes?: string
  ): Promise<ValidationFinding> {
    const res = await apiClient.patch<ApiResponse<ValidationFinding>>(
      `/validation/${findingId}/review`,
      { status, reviewerNotes }
    );
    return res.data.data;
  },
};

export const reportsApi = {
  async list(): Promise<ReportItem[]> {
    const res = await apiClient.get<ApiResponse<ReportItem[]>>("/reports");
    return res.data.data;
  },
  async generate(validationRunId: string, title?: string): Promise<ReportItem> {
    const res = await apiClient.post<ApiResponse<ReportItem>>("/reports/generate", {
      validationRunId,
      title,
    });
    return res.data.data;
  },
  async download(reportId: string, format: "pdf" | "xlsx"): Promise<Blob> {
    const res = await apiClient.get<Blob>(`/reports/${reportId}/download?format=${format}`, {
      responseType: "blob",
    });
    return res.data;
  },
};

export const activityApi = {
  async list(status?: string): Promise<ActivityLogItem[]> {
    const query = status && status !== "ALL" ? `?status=${status}` : "";
    const res = await apiClient.get<ApiResponse<ActivityLogItem[]>>(`/activity${query}`);
    return res.data.data;
  },
};

export const settingsApi = {
  async get(): Promise<{ setting: UserSetting; health: SystemHealthReport }> {
    const res = await apiClient.get<
      ApiResponse<{ setting: UserSetting; health: SystemHealthReport }>
    >("/settings");
    return res.data.data;
  },
  async update(payload: Partial<UserSetting>): Promise<UserSetting> {
    const res = await apiClient.patch<ApiResponse<UserSetting>>("/settings", payload);
    return res.data.data;
  },
};

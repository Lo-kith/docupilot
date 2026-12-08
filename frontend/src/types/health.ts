export interface OllamaModelInfo {
  name: string;
  size_bytes: number | null;
  modified_at: string | null;
}

export interface OllamaStatus {
  reachable: boolean;
  base_url: string;
  configured_llm_model: string;
  configured_embedding_model: string;
  available_models: OllamaModelInfo[];
  configured_llm_installed: boolean;
  detail: string;
}

export interface AiEngineHealth {
  service: string;
  status: string;
  version: string;
  environment: string;
  ollama: OllamaStatus;
}

export interface DependencyHealth {
  status: "reachable" | "unreachable" | "configured" | "not_configured";
  detail: string;
  data?: AiEngineHealth;
}

export interface SystemHealthReport {
  service: string;
  status: "ok" | "degraded";
  environment: string;
  uptimeSeconds: number;
  dependencies: {
    database: DependencyHealth;
    redis: DependencyHealth;
    aiEngine: DependencyHealth;
  };
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

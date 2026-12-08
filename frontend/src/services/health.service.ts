import { apiClient } from "@/lib/api-client";
import type { ApiResponse, SystemHealthReport } from "@/types/health";

export async function fetchSystemHealth(): Promise<SystemHealthReport> {
  const response = await apiClient.get<ApiResponse<SystemHealthReport>>("/health");
  return response.data.data;
}

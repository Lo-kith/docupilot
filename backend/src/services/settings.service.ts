import { prisma } from "../config/prisma";
import { recordActivity } from "./activity.service";
import { getSystemHealth } from "./health.service";

export async function getUserSettingsAndHealth(userId: string) {
  const [setting, health] = await Promise.all([
    prisma.userSetting.upsert({
      where: { userId },
      update: {},
      create: { userId },
    }),
    getSystemHealth(),
  ]);

  return {
    setting,
    health,
  };
}

export async function updateUserSettings(
  userId: string,
  input: {
    selectedLlmModel?: string;
    embeddingProvider?: string;
    embeddingModel?: string;
    temperature?: number;
  }
) {
  const updated = await prisma.userSetting.upsert({
    where: { userId },
    update: {
      ...(input.selectedLlmModel ? { selectedLlmModel: input.selectedLlmModel } : {}),
      ...(input.embeddingProvider ? { embeddingProvider: input.embeddingProvider } : {}),
      ...(input.embeddingModel ? { embeddingModel: input.embeddingModel } : {}),
      ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
    },
    create: {
      userId,
      selectedLlmModel: input.selectedLlmModel ?? "llama3.2:3b",
      embeddingProvider: input.embeddingProvider ?? "sentence_transformers",
      embeddingModel: input.embeddingModel ?? "all-MiniLM-L6-v2",
      temperature: input.temperature ?? 0.1,
    },
  });

  await recordActivity({
    userId,
    action: "SETTINGS_UPDATED",
    entityType: "UserSetting",
    entityId: updated.id,
    status: "INFO",
    details: {
      selectedLlmModel: updated.selectedLlmModel,
      embeddingProvider: updated.embeddingProvider,
      embeddingModel: updated.embeddingModel,
    },
  });

  return updated;
}

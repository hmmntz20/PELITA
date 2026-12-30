// src/lib/api/nutrition.ts
import { apiFetch } from "@/lib/api-client";

export interface NutritionDataResponse<TConfig = unknown, TLog = unknown> {
  config?: TConfig;
  extraWaterMl?: number;
  logs?: TLog[];
  error?: string;
}

export interface CreateMealLogPayload {
  mealTime: string;
  dateIso: string;
  timeWib: string;
  mealTitle: string;
  itemsSummary: string;
  proteinG: number;
  fatG: number;
  calories: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  carbsG: number;
  waterMl: number;
  photoUrl: string | null;
  photoCaption: string;
}

export const nutritionApi = {
  get<TConfig = unknown, TLog = unknown>() {
    return apiFetch<NutritionDataResponse<TConfig, TLog>>("/api/nutrition");
  },

  updateExtraWater(extraWaterMl: number) {
    return apiFetch<NutritionDataResponse>("/api/nutrition", {
      method: "PUT",
      json: { extraWaterMl },
    });
  },

  updateConfig<TConfig = unknown>(config: TConfig) {
    return apiFetch<NutritionDataResponse<TConfig>>("/api/nutrition", {
      method: "PUT",
      json: { config },
    });
  },

  createMealLog<TLog = unknown>(payload: CreateMealLogPayload) {
    return apiFetch<NutritionDataResponse<unknown, TLog>>("/api/nutrition", {
      method: "POST",
      json: payload,
    });
  },

  deleteMealLog<TLog = unknown>(id: string) {
    return apiFetch<NutritionDataResponse<unknown, TLog>>("/api/nutrition", {
      method: "DELETE",
      query: { id },
    });
  },
};

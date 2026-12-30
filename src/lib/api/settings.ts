// src/lib/api/settings.ts
import { apiFetch } from "@/lib/api-client";
import type { UserSettingsState } from "@/lib/settings-client";

export interface SettingsResponse {
  settings?: Partial<UserSettingsState>;
  message?: string;
  error?: string;
}

export interface ChangePasswordPayload {
  email: string;
  currentPassword: string;
  newPassword: string;
}

export const settingsApi = {
  get(email?: string) {
    return apiFetch<SettingsResponse>("/api/settings", {
      query: email ? { email } : undefined,
    });
  },

  update(payload: Record<string, unknown>) {
    return apiFetch<SettingsResponse>("/api/settings", {
      method: "PUT",
      json: payload,
    });
  },

  changePassword(payload: ChangePasswordPayload) {
    return apiFetch<SettingsResponse>("/api/settings", {
      method: "PATCH",
      json: payload,
    });
  },
};

// src/lib/settings-client.ts

export type TimeFormatType = "24h" | "12h";

export interface UserSettingsState {
  displayName: string;
  avatarUrl: string;
  email: string;
  timezone: string;
  timeFormat: TimeFormatType;
  localConnected: boolean;
  googleConnected: boolean;
  googleEmail: string;
}

export const SETTINGS_STORAGE_KEY = "pelita-settings-v2";
export const SETTINGS_SYNC_EVENT = "pelita-settings-updated";

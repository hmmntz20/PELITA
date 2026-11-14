// src/lib/settings-auth-store.ts
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export type TimeFormatType = "24h" | "12h";
export type AiMode = "builtin" | "custom";
export type ProviderId =
  | "gemini"
  | "openai"
  | "anthropic"
  | "groq"
  | "openrouter";

export interface ExternalApiKeyItem {
  id: string;
  apiKey: string;
  provider: ProviderId | null;
  providerName: string;
  status: "editing" | "connecting" | "connected";
  availableModels: { id: string; name: string }[];
  selectedModel: string;
}

export interface UserSettingsRecord {
  userId: string;
  email: string;
  displayName: string;
  timezone: string;
  timeFormat: TimeFormatType;
  localConnected: boolean;
  googleConnected: boolean;
  googleEmail: string;
  aiMode: AiMode;
  activeKeyId: string | null;
  externalKeys: ExternalApiKeyItem[];
  activeProvider: ProviderId;
  activeModel: string;
  apiKey: string;
  autoSwitchOptimalAi: boolean;
  fallbackModelName: string;
}

let isInitialized = false;

export async function ensureUserSettingsTable() {
  if (isInitialized) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_user_settings (
      email TEXT PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT 'Hamam',
      timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
      time_format TEXT NOT NULL DEFAULT '24h',
      local_connected BOOLEAN NOT NULL DEFAULT TRUE,
      google_connected BOOLEAN NOT NULL DEFAULT FALSE,
      google_email TEXT NOT NULL DEFAULT '',
      ai_mode TEXT NOT NULL DEFAULT 'builtin',
      active_key_id TEXT,
      external_keys_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      active_provider TEXT NOT NULL DEFAULT 'gemini',
      active_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
      api_key TEXT NOT NULL DEFAULT '',
      auto_switch_on_token_out BOOLEAN NOT NULL DEFAULT TRUE,
      fallback_model_name TEXT NOT NULL DEFAULT 'PELITA Built-in AI',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Pastikan kolom baru tersedia jika tabel sudah pernah dibuat sebelumnya
  await prisma.$executeRawUnsafe(`
    ALTER TABLE pelita_user_settings
    ADD COLUMN IF NOT EXISTS active_key_id TEXT,
    ADD COLUMN IF NOT EXISTS external_keys_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  `);

  isInitialized = true;
}

export async function getOrCreateUserSettings(
  targetEmail?: string
): Promise<UserSettingsRecord> {
  await ensureUserSettingsTable();

  const sessionUser = await getCurrentUser().catch(() => null);

  let dbUser = sessionUser;
  if (!dbUser && targetEmail) {
    dbUser = await prisma.users.findUnique({
      where: { email: targetEmail.trim().toLowerCase() },
    });
  }
  if (!dbUser) {
    dbUser = await prisma.users.findFirst({
      orderBy: { created_at: "asc" },
    });
  }

  const resolvedId = dbUser?.id || "";
  const resolvedEmail = (
    dbUser?.email ||
    targetEmail ||
    "hamam@pelita.local"
  ).toLowerCase();
  const resolvedName = dbUser?.username || "Hamam";
  const resolvedTimezone = dbUser?.timezone || "Asia/Jakarta";
  const hasLocalPassword = Boolean(dbUser?.password_hash);
  const isGoogleAuth = dbUser?.auth_method === "GOOGLE";

  await prisma.$executeRawUnsafe(
    `INSERT INTO pelita_user_settings (
      email, display_name, timezone, local_connected, google_connected, google_email
    ) VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (email) DO UPDATE SET
      local_connected = $4;`,
    resolvedEmail,
    resolvedName,
    resolvedTimezone,
    hasLocalPassword,
    isGoogleAuth,
    isGoogleAuth ? resolvedEmail : ""
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM pelita_user_settings WHERE LOWER(email) = $1 LIMIT 1;`,
    resolvedEmail
  );

  const r = rows[0];
  const googleConnected = Boolean(r?.google_connected || isGoogleAuth);

  let externalKeys: ExternalApiKeyItem[] = [];
  if (Array.isArray(r?.external_keys_json)) {
    externalKeys = r.external_keys_json;
  } else if (typeof r?.external_keys_json === "string") {
    try {
      externalKeys = JSON.parse(r.external_keys_json);
    } catch {
      externalKeys = [];
    }
  }

  return {
    userId: resolvedId,
    email: resolvedEmail,
    displayName: String(r?.display_name || resolvedName),
    timezone: String(r?.timezone || resolvedTimezone),
    timeFormat: (r?.time_format === "12h" ? "12h" : "24h") as TimeFormatType,
    localConnected: hasLocalPassword,
    googleConnected,
    googleEmail: googleConnected ? resolvedEmail : "",
    aiMode: (r?.ai_mode === "custom" ? "custom" : "builtin") as AiMode,
    activeKeyId: r?.active_key_id ? String(r.active_key_id) : null,
    externalKeys,
    activeProvider: (
      ["gemini", "openai", "anthropic", "groq", "openrouter"].includes(
        r?.active_provider || ""
      )
        ? r.active_provider
        : "gemini"
    ) as ProviderId,
    activeModel: String(r?.active_model || "gemini-2.5-flash"),
    apiKey: String(r?.api_key || ""),
    autoSwitchOptimalAi: Boolean(r?.auto_switch_on_token_out ?? true),
    fallbackModelName: String(
      r?.fallback_model_name || "PELITA Built-in AI"
    ),
  };
}

export async function setGoogleConnectionByEmail(
  email: string,
  connect: boolean
): Promise<UserSettingsRecord> {
  await ensureUserSettingsTable();
  const normalizedEmail = email.trim().toLowerCase();

  await getOrCreateUserSettings(normalizedEmail);

  await prisma.$executeRawUnsafe(
    `UPDATE pelita_user_settings
     SET google_connected = $1,
         google_email = $2,
         updated_at = NOW()
     WHERE LOWER(email) = $3;`,
    connect,
    connect ? normalizedEmail : "",
    normalizedEmail
  );

  return getOrCreateUserSettings(normalizedEmail);
}
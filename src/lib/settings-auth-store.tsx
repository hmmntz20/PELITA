// src/lib/settings-auth-store.tsx
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export type TimeFormatType = "24h" | "12h";
export type AiProviderType = "openrouter" | "local";

export const DEFAULT_PELITA_AI_MODEL =
  process.env.OLLAMA_MODEL || "qwen3.5:9b";

export const DEFAULT_OPENROUTER_MODEL =
  process.env.OPENROUTER_MODEL || "meta/muse-ember-1.1:free";

export interface UserSettingsRecord {
  userId: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  timezone: string;
  timeFormat: TimeFormatType;
  localConnected: boolean;
  googleConnected: boolean;
  googleEmail: string;
  aiProvider: AiProviderType;
  aiEngineName: string;
  aiModelName: string;
}

export interface ServerAiEngineConfig {
  aiProvider: AiProviderType;
  openRouterApiKey: string;
  openRouterModel: string;
  localModel: string;
}

let isInitialized = false;

export async function ensureUserSettingsTable() {
  if (isInitialized) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_user_settings (
      email TEXT PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT 'Hamam',
      avatar_url TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
      time_format TEXT NOT NULL DEFAULT '24h',
      local_connected BOOLEAN NOT NULL DEFAULT TRUE,
      google_connected BOOLEAN NOT NULL DEFAULT FALSE,
      google_email TEXT NOT NULL DEFAULT '',
      ai_provider TEXT NOT NULL DEFAULT 'openrouter',
      ai_model_name TEXT NOT NULL DEFAULT 'qwen3.5:9b',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await prisma.$executeRawUnsafe(`
    ALTER TABLE pelita_user_settings
    ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS ai_provider TEXT NOT NULL DEFAULT 'openrouter',
    ADD COLUMN IF NOT EXISTS ai_model_name TEXT NOT NULL DEFAULT 'qwen3.5:9b';
  `);

  isInitialized = true;
}

async function resolveUserRow(targetEmail?: string) {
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
  return dbUser;
}

export async function getOrCreateUserSettings(
  targetEmail?: string
): Promise<UserSettingsRecord> {
  await ensureUserSettingsTable();

  const dbUser = await resolveUserRow(targetEmail);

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
      email, display_name, avatar_url, timezone, local_connected, google_connected, google_email,
      ai_provider, ai_model_name
    ) VALUES ($1, $2, '', $3, $4, $5, $6, 'openrouter', $7)
    ON CONFLICT (email) DO UPDATE SET
      local_connected = $4;`,
    resolvedEmail,
    resolvedName,
    resolvedTimezone,
    hasLocalPassword,
    isGoogleAuth,
    isGoogleAuth ? resolvedEmail : "",
    DEFAULT_PELITA_AI_MODEL
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM pelita_user_settings WHERE LOWER(email) = $1 LIMIT 1;`,
    resolvedEmail
  );

  const r = rows[0];
  const googleConnected = Boolean(r?.google_connected || isGoogleAuth);
  const aiProvider: AiProviderType =
    r?.ai_provider === "local" ? "local" : "openrouter";

  return {
    userId: resolvedId,
    email: resolvedEmail,
    displayName: String(r?.display_name || resolvedName),
    avatarUrl: String(r?.avatar_url || ""),
    timezone: String(r?.timezone || resolvedTimezone),
    timeFormat: (r?.time_format === "12h" ? "12h" : "24h") as TimeFormatType,
    localConnected: hasLocalPassword,
    googleConnected,
    googleEmail: googleConnected ? resolvedEmail : "",
    aiProvider,
    aiEngineName: aiProvider === "openrouter" ? "Muse 1.1" : "Local AI",
    aiModelName:
      aiProvider === "openrouter"
        ? DEFAULT_OPENROUTER_MODEL
        : DEFAULT_PELITA_AI_MODEL,
  };
}

/**
 * Dipanggil oleh backend (/api/ai/chat) — membaca kredensial OpenRouter & model dari .env server.
 */
export async function getServerAiEngineConfig(
  targetEmail?: string
): Promise<ServerAiEngineConfig> {
  const safe = await getOrCreateUserSettings(targetEmail);

  return {
    aiProvider: safe.aiProvider,
    openRouterApiKey: String(process.env.OPENROUTER_API_KEY || "").trim(),
    openRouterModel: DEFAULT_OPENROUTER_MODEL,
    localModel: DEFAULT_PELITA_AI_MODEL,
  };
}

export async function setGoogleConnectionByEmail(
  email: string,
  connect: boolean,
  googleProfile?: {
    displayName?: string;
    avatarUrl?: string;
  }
): Promise<UserSettingsRecord> {
  await ensureUserSettingsTable();
  const normalizedEmail = email.trim().toLowerCase();

  const current = await getOrCreateUserSettings(normalizedEmail);
  const nextDisplayName =
    connect && googleProfile?.displayName?.trim()
      ? googleProfile.displayName.trim()
      : current.displayName;
  const nextAvatarUrl = connect
    ? googleProfile?.avatarUrl?.trim() || current.avatarUrl || ""
    : "";

  await prisma.$executeRawUnsafe(
    `UPDATE pelita_user_settings
     SET google_connected = $1,
         google_email = $2,
         display_name = $3,
         avatar_url = $4,
         updated_at = NOW()
     WHERE LOWER(email) = $5;`,
    connect,
    connect ? normalizedEmail : "",
    nextDisplayName,
    nextAvatarUrl,
    normalizedEmail
  );

  if (connect && googleProfile?.displayName?.trim()) {
    await prisma.users.updateMany({
      where: { email: normalizedEmail },
      data: { username: nextDisplayName.slice(0, 100) },
    });
  }

  return getOrCreateUserSettings(normalizedEmail);
}
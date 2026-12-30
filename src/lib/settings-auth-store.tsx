// FILE: src/lib/settings-auth-store.tsx
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export type TimeFormatType = "24h" | "12h";

export const DEFAULT_GOOGLE_AI_MODEL =
  process.env.GEMINI_MODEL ||
  process.env.GOOGLE_AI_MODEL ||
  "gemini-3.5-flash-lite";

export function formatGoogleAiEngineLabel(model: string): string {
  const clean = model
    .trim()
    .replace(/^models\//i, "")
    .replace(/^google\//i, "")
    .replace(/:free$/i, "");
  const normalized = clean.toLowerCase();

  if (normalized === "gemini-3.5-flash-lite")
    return "Gemini 3.5 Flash-Lite (Google AI)";
  if (normalized === "gemini-2.5-flash") return "Gemini 2.5 Flash (Google AI)";
  if (normalized === "gemini-2.5-flash-lite")
    return "Gemini 2.5 Flash-Lite (Google AI)";
  if (normalized === "gemini-2.5-pro") return "Gemini 2.5 Pro (Google AI)";
  if (normalized.includes("gemma-4-31b")) return "Gemma 4 31B (Google AI)";
  if (normalized.includes("gemma-4")) return "Gemma 4 (Google AI)";

  const pretty = clean
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return `${pretty} (Google AI)`;
}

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
  aiEngineName: string;
  aiModelName: string;
}

export interface ServerAiEngineConfig {
  googleApiKey: string;
  googleModel: string;
}

let isInitialized = false;

function readGoogleAiKeyFromEnv(): string {
  return String(
    process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || ""
  ).trim();
}

function readGoogleAiModelFromEnv(): string {
  return String(
    process.env.GEMINI_MODEL ||
      process.env.GOOGLE_AI_MODEL ||
      DEFAULT_GOOGLE_AI_MODEL
  ).trim();
}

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
      ai_provider TEXT NOT NULL DEFAULT 'google',
      ai_model_name TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await prisma.$executeRawUnsafe(`
    ALTER TABLE pelita_user_settings
    ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS ai_provider TEXT NOT NULL DEFAULT 'google',
    ADD COLUMN IF NOT EXISTS ai_model_name TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite';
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
  const activeGoogleModel = readGoogleAiModelFromEnv();

  await prisma.$executeRawUnsafe(
    `INSERT INTO pelita_user_settings (
      email, display_name, avatar_url, timezone, local_connected, google_connected, google_email,
      ai_model_name
    ) VALUES ($1, $2, '', $3, $4, $5, $6, $7)
    ON CONFLICT (email) DO UPDATE SET
      local_connected = $4;`,
    resolvedEmail,
    resolvedName,
    resolvedTimezone,
    hasLocalPassword,
    isGoogleAuth,
    isGoogleAuth ? resolvedEmail : "",
    activeGoogleModel
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM pelita_user_settings WHERE LOWER(email) = $1 LIMIT 1;`,
    resolvedEmail
  );

  const r = rows[0];
  const googleConnected = Boolean(r?.google_connected || isGoogleAuth);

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
    aiEngineName: formatGoogleAiEngineLabel(activeGoogleModel),
    aiModelName: activeGoogleModel,
  };
}

/**
 * Dipanggil oleh backend (/api/ai/chat) — membaca kredensial Google Gemini dari .env server.
 */
export async function getServerAiEngineConfig(
  _targetEmail?: string
): Promise<ServerAiEngineConfig> {
  return {
    googleApiKey: readGoogleAiKeyFromEnv(),
    googleModel: readGoogleAiModelFromEnv(),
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

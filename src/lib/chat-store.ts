// src/lib/chat-store.ts
import * as prismaModule from "@/lib/prisma";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

export interface ChatMessageRecord {
  id: string;
  userEmail: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cardsJson: any[];
  engineUsed?: string | null;
  createdAt: string;
}

let isTableInitialized = false;

export async function ensureChatTable() {
  if (isTableInitialized || !prisma) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_chat_messages (
      id TEXT PRIMARY KEY,
      user_email TEXT NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      time TEXT NOT NULL,
      cards_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      engine_used TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  isTableInitialized = true;
}

export async function getChatHistoryForUser(
  userEmail: string,
  limit = 50
): Promise<ChatMessageRecord[]> {
  await ensureChatTable();
  const normalized = userEmail.trim().toLowerCase();

  const rows = await prisma.$queryRawUnsafe(
    `SELECT id, user_email, role, text, time, cards_json, engine_used, created_at
     FROM pelita_chat_messages
     WHERE LOWER(user_email) = $1
     ORDER BY created_at DESC
     LIMIT $2;`,
    normalized,
    limit
  );

  // Balikkan urutan agar pesan terlama berada di atas (kronologis)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (rows as any[])
    .reverse()
    .map((r) => ({
      id: String(r.id),
      userEmail: String(r.user_email),
      role: (r.role === "assistant" ? "assistant" : "user") as
        | "user"
        | "assistant",
      text: String(r.text),
      time: String(r.time),
      cardsJson: Array.isArray(r.cards_json)
        ? r.cards_json
        : typeof r.cards_json === "string"
        ? JSON.parse(r.cards_json)
        : [],
      engineUsed: r.engine_used ? String(r.engine_used) : null,
      createdAt: new Date(r.created_at).toISOString(),
    }));
}

export async function saveChatMessage(data: {
  userEmail: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cards?: any[];
  engineUsed?: string;
}): Promise<ChatMessageRecord> {
  await ensureChatTable();
  const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const normalizedEmail = data.userEmail.trim().toLowerCase();

  await prisma.$executeRawUnsafe(
    `INSERT INTO pelita_chat_messages (
      id, user_email, role, text, time, cards_json, engine_used
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7);`,
    id,
    normalizedEmail,
    data.role,
    data.text,
    data.time,
    JSON.stringify(data.cards || []),
    data.engineUsed || null
  );

  return {
    id,
    userEmail: normalizedEmail,
    role: data.role,
    text: data.text,
    time: data.time,
    cardsJson: data.cards || [],
    engineUsed: data.engineUsed || null,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Menghapus seluruh riwayat chat user dari database (digunakan saat command /clear dikirim)
 */
export async function clearChatHistoryForUser(
  userEmail: string
): Promise<void> {
  await ensureChatTable();
  const normalizedEmail = userEmail.trim().toLowerCase();

  await prisma.$executeRawUnsafe(
    `DELETE FROM pelita_chat_messages WHERE LOWER(user_email) = $1;`,
    normalizedEmail
  );
}
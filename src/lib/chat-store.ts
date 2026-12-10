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
  responseDurationMs?: number | null;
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
      response_duration_ms INT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await prisma.$executeRawUnsafe(`
    ALTER TABLE pelita_chat_messages
    ADD COLUMN IF NOT EXISTS response_duration_ms INT;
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
    `SELECT id, user_email, role, text, time, cards_json, engine_used, response_duration_ms, created_at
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
      responseDurationMs:
        r.response_duration_ms !== null &&
        r.response_duration_ms !== undefined
          ? Number(r.response_duration_ms)
          : null,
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
  responseDurationMs?: number | null;
}): Promise<ChatMessageRecord> {
  await ensureChatTable();
  const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const normalizedEmail = data.userEmail.trim().toLowerCase();
  const durationMs =
    typeof data.responseDurationMs === "number" &&
    Number.isFinite(data.responseDurationMs) &&
    data.responseDurationMs >= 0
      ? Math.round(data.responseDurationMs)
      : null;

  await prisma.$executeRawUnsafe(
    `INSERT INTO pelita_chat_messages (
      id, user_email, role, text, time, cards_json, engine_used, response_duration_ms
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8);`,
    id,
    normalizedEmail,
    data.role,
    data.text,
    data.time,
    JSON.stringify(data.cards || []),
    data.engineUsed || null,
    durationMs
  );

  return {
    id,
    userEmail: normalizedEmail,
    role: data.role,
    text: data.text,
    time: data.time,
    cardsJson: data.cards || [],
    engineUsed: data.engineUsed || null,
    responseDurationMs: durationMs,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Memperbarui status kartu klarifikasi atau konfirmasi pembelian makanan
 * secara permanen di PostgreSQL agar tidak terbuka ulang saat halaman di-refresh.
 */
export async function markChatCardResolved(params: {
  userEmail: string;
  messageId?: string | null;
  target: "clarification" | "meal_purchase";
  status: "done" | "cancelled" | "done_yes" | "done_no";
}): Promise<void> {
  await ensureChatTable();
  const normalizedEmail = params.userEmail.trim().toLowerCase();

  let targetId = params.messageId?.trim() || "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let rows: any[] = [];

  if (targetId) {
    rows = await prisma.$queryRawUnsafe(
      `SELECT id, cards_json
       FROM pelita_chat_messages
       WHERE id = $1 AND LOWER(user_email) = $2
       LIMIT 1;`,
      targetId,
      normalizedEmail
    );
  }

  // Fallback jika messageId tidak ditemukan: cari kartu pending terbaru milik user
  if (rows.length === 0) {
    const recentRows = await prisma.$queryRawUnsafe(
      `SELECT id, cards_json
       FROM pelita_chat_messages
       WHERE LOWER(user_email) = $1 AND role = 'assistant'
       ORDER BY created_at DESC
       LIMIT 15;`,
      normalizedEmail
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const matched = (recentRows as any[]).find((r) => {
      const cards = Array.isArray(r.cards_json)
        ? r.cards_json
        : typeof r.cards_json === "string"
        ? JSON.parse(r.cards_json)
        : [];
      if (params.target === "clarification") {
        return cards.some(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (c: any) =>
            c?.clarificationPrompt &&
            !c.clarificationPrompt.resolved &&
            !c.clarificationPrompt.cancelled
        );
      }
      return cards.some(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (c: any) => c?.mealPurchasePrompt && !c.mealPurchasePrompt.resolvedState
      );
    });
    if (matched) {
      rows = [matched];
      targetId = String(matched.id);
    }
  }

  if (rows.length === 0 || !targetId) return;

  const rawCards = rows[0].cards_json;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cards: any[] = Array.isArray(rawCards)
    ? rawCards
    : typeof rawCards === "string"
    ? JSON.parse(rawCards)
    : [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updatedCards = cards.map((card: any) => {
    if (params.target === "clarification" && card?.clarificationPrompt) {
      return {
        ...card,
        clarificationPrompt: {
          ...card.clarificationPrompt,
          resolved: params.status === "done",
          cancelled: params.status === "cancelled",
        },
      };
    }
    if (params.target === "meal_purchase" && card?.mealPurchasePrompt) {
      return {
        ...card,
        mealPurchasePrompt: {
          ...card.mealPurchasePrompt,
          resolvedState:
            params.status === "done_yes" ? "done_yes" : "done_no",
        },
      };
    }
    return card;
  });

  await prisma.$executeRawUnsafe(
    `UPDATE pelita_chat_messages
     SET cards_json = $1::jsonb
     WHERE id = $2;`,
    JSON.stringify(updatedCards),
    targetId
  );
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
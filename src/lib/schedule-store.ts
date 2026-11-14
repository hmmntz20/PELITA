// src/lib/schedule-store.ts
import * as prismaModule from "@/lib/prisma";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

export type PriorityLevel = "not_important" | "important" | "very_important";

export interface ScheduleAgendaRecord {
  id: string;
  title: string;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm (contoh: "13:00") */
  time: string;
  priority: PriorityLevel;
  isCompleted: boolean;
  createdAt: string;
}

let isTableInitialized = false;

export async function ensureScheduleTable() {
  if (isTableInitialized || !prisma) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_schedule_agendas (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      date_iso TEXT NOT NULL,
      time_wib TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'important',
      is_completed BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  isTableInitialized = true;
}

export async function getAllScheduleAgendas(): Promise<ScheduleAgendaRecord[]> {
  await ensureScheduleTable();

  const rows = await prisma.$queryRawUnsafe(`
    SELECT id, title, description, date_iso, time_wib, priority, is_completed, created_at
    FROM pelita_schedule_agendas
    ORDER BY date_iso ASC, time_wib ASC, created_at ASC;
  `);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (rows as any[]).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    description: String(r.description || ""),
    date: String(r.date_iso),
    time: String(r.time_wib),
    priority: (
      ["not_important", "important", "very_important"].includes(r.priority)
        ? r.priority
        : "important"
    ) as PriorityLevel,
    isCompleted: Boolean(r.is_completed),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}
// src/app/api/schedule/route.ts
import { NextRequest, NextResponse } from "next/server";
import * as prismaModule from "@/lib/prisma";
import {
  ensureScheduleTable,
  getAllScheduleAgendas,
  PriorityLevel,
} from "@/lib/schedule-store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

const VALID_PRIORITIES: PriorityLevel[] = [
  "not_important",
  "important",
  "very_important",
];

export async function GET() {
  try {
    const agendas = await getAllScheduleAgendas();
    return NextResponse.json({ agendas }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/schedule] Error:", error);
    return NextResponse.json(
      { error: "Failed to load schedule agendas." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureScheduleTable();
    const body = await req.json();

    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const date = String(body.date || "").trim();
    const time = String(body.time || "").trim();
    const priority: PriorityLevel = VALID_PRIORITIES.includes(body.priority)
      ? body.priority
      : "important";

    if (!title) {
      return NextResponse.json(
        { error: "Agenda title is required." },
        { status: 400 }
      );
    }

    if (!date || !time) {
      return NextResponse.json(
        { error: "Deadline date and exact time are required." },
        { status: 400 }
      );
    }

    const id = `ag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    await prisma.$executeRawUnsafe(
      `INSERT INTO pelita_schedule_agendas (
        id, title, description, date_iso, time_wib, priority, is_completed
      ) VALUES ($1, $2, $3, $4, $5, $6, FALSE);`,
      id,
      title,
      description,
      date,
      time,
      priority
    );

    const agendas = await getAllScheduleAgendas();
    return NextResponse.json({ agendas }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/schedule] Error:", error);
    return NextResponse.json(
      { error: "Failed to create agenda." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureScheduleTable();
    const body = await req.json();

    const id = String(body.id || "").trim();
    const isCompleted = Boolean(body.isCompleted);

    if (!id) {
      return NextResponse.json(
        { error: "Agenda ID is required." },
        { status: 400 }
      );
    }

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_schedule_agendas
       SET is_completed = $1
       WHERE id = $2;`,
      isCompleted,
      id
    );

    const agendas = await getAllScheduleAgendas();
    return NextResponse.json({ agendas }, { status: 200 });
  } catch (error) {
    console.error("[PATCH /api/schedule] Error:", error);
    return NextResponse.json(
      { error: "Failed to update agenda status." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureScheduleTable();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Agenda ID is required." },
        { status: 400 }
      );
    }

    await prisma.$executeRawUnsafe(
      `DELETE FROM pelita_schedule_agendas WHERE id = $1;`,
      id
    );

    const agendas = await getAllScheduleAgendas();
    return NextResponse.json({ agendas }, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/schedule] Error:", error);
    return NextResponse.json(
      { error: "Failed to delete agenda." },
      { status: 500 }
    );
  }
}
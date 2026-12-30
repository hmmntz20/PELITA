// src/app/api/cron/reminders/route.ts
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAllScheduleAgendas } from "@/lib/schedule-store";
import { getAllNutritionData } from "@/lib/nutrition-store";
import { isWebPushConfigured, sendPushToUser } from "@/lib/web-push";

export const maxDuration = 60;

const MAX_ATTEMPTS = 3;
const REMINDER_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_REMINDER_LEAD_MIN = 60; // 1 hour before agenda start

function verifyCronSecret(req: NextRequest): "ok" | "unconfigured" | "unauthorized" {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) return "unconfigured";

  const authHeader = (req.headers.get("authorization") || "").trim();
  if (!authHeader.startsWith("Bearer ")) return "unauthorized";

  const token = authHeader.slice(7).trim();
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return "unauthorized";
  }

  return "ok";
}

function getJakartaDateParts(now: Date): { dateIso: string; hour: number } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value || "2026";
  const month = parts.find((p) => p.type === "month")?.value || "01";
  const day = parts.find((p) => p.type === "day")?.value || "01";
  const hourStr = parts.find((p) => p.type === "hour")?.value || "00";
  return {
    dateIso: `${year}-${month}-${day}`,
    hour: Number(hourStr) % 24,
  };
}

function parseWibDateTime(dateIso: string, timeHm: string): Date | null {
  const cleanDate = dateIso.trim();
  const cleanTime = timeHm.trim().replace(/\s*WIB$/i, "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return null;
  const m = cleanTime.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = m[1].padStart(2, "0");
  const mm = m[2];
  const dt = new Date(`${cleanDate}T${hh}:${mm}:00+07:00`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

async function deliverWithDedupe(params: {
  userId: string;
  dedupeKey: string;
  domain: "schedule" | "nutrition" | "finance" | "system";
  title: string;
  body: string;
  url: string;
  tag: string;
}): Promise<"sent" | "failed" | "skipped"> {
  const existing = await prisma.notification_deliveries.findUnique({
    where: { dedupe_key: params.dedupeKey },
  });

  if (existing) {
    if (existing.status === "sent" || existing.status === "expired") {
      return "skipped";
    }
    if (existing.attempts >= MAX_ATTEMPTS) {
      return "skipped";
    }
  }

  const record = await prisma.notification_deliveries.upsert({
    where: { dedupe_key: params.dedupeKey },
    create: {
      user_id: params.userId,
      dedupe_key: params.dedupeKey,
      domain: params.domain,
      status: "pending",
      attempts: 1,
    },
    update: {
      attempts: { increment: 1 },
      status: "pending",
    },
  });

  const pushRes = await sendPushToUser(params.userId, {
    title: params.title,
    body: params.body,
    url: params.url,
    tag: params.tag,
  });

  if (pushRes.sent > 0) {
    await prisma.notification_deliveries.update({
      where: { id: record.id },
      data: {
        status: "sent",
        sent_at: new Date(),
        last_error: null,
      },
    });
    return "sent";
  }

  await prisma.notification_deliveries.update({
    where: { id: record.id },
    data: {
      status: "failed",
      last_error:
        pushRes.skippedReason ||
        `Push delivery failed (${pushRes.failed} failed, ${pushRes.pruned} pruned).`,
    },
  });
  return "failed";
}

async function runReminders(req: NextRequest) {
  const authResult = verifyCronSecret(req);
  if (authResult === "unconfigured") {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on the server." },
      { status: 503 }
    );
  }
  if (authResult === "unauthorized") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const nowMs = now.getTime();
  const windowStartMs = nowMs - REMINDER_WINDOW_MS;

  const scheduleSummary = { checked: 0, sent: 0, failed: 0, skipped: 0 };
  const nutritionSummary = { checked: 0, sent: 0, failed: 0, skipped: 0 };

  if (!isWebPushConfigured()) {
    return NextResponse.json({
      ok: true,
      note: "Web Push VAPID keys are not configured; skipped sending.",
      schedule: scheduleSummary,
      nutrition: nutritionSummary,
      timestamp: now.toISOString(),
    });
  }

  // Find users with active push subscriptions
  const activeSubs = await prisma.push_subscriptions.findMany({
    where: { is_active: true },
    select: { user_id: true },
    distinct: ["user_id"],
  });
  const subscribedUserIds = activeSubs.map((s) => s.user_id);

  if (subscribedUserIds.length === 0) {
    return NextResponse.json({
      ok: true,
      schedule: scheduleSummary,
      nutrition: nutritionSummary,
      timestamp: now.toISOString(),
    });
  }

  // =========================================================================
  // 1. SCHEDULE REMINDERS (1 hour before agenda start, 15-min window)
  // =========================================================================
  // 1A. Prisma schedule_items table (per-user)
  const prismaSchedules = await prisma.schedule_items.findMany({
    where: {
      user_id: { in: subscribedUserIds },
      status: { notIn: ["COMPLETED", "CANCELLED", "DONE"] },
      start_at: { gt: now },
    },
  });

  for (const item of prismaSchedules) {
    scheduleSummary.checked += 1;
    const leadMin = item.reminder_offset_min || DEFAULT_REMINDER_LEAD_MIN;
    const triggerMs = item.start_at.getTime() - leadMin * 60 * 1000;
    if (triggerMs < windowStartMs || triggerMs > nowMs) {
      scheduleSummary.skipped += 1;
      continue;
    }

    const dedupeKey = `schedule:${item.id}:${item.start_at.toISOString()}`;
    const outcome = await deliverWithDedupe({
      userId: item.user_id,
      dedupeKey,
      domain: "schedule",
      title: `Upcoming: ${item.title}`,
      body: `Starts in ~${leadMin} minutes.`,
      url: "/schedule",
      tag: `schedule-${item.id}`,
    });
    scheduleSummary[outcome] += 1;
  }

  // 1B. Workspace pelita_schedule_agendas table (linked to primary subscribed user)
  const workspaceAgendas = await getAllScheduleAgendas().catch(() => []);
  const primaryUserId = subscribedUserIds[0];

  for (const agenda of workspaceAgendas) {
    if (agenda.isCompleted) continue;
    const startAt = parseWibDateTime(agenda.date, agenda.time);
    if (!startAt || startAt.getTime() <= nowMs) continue;

    scheduleSummary.checked += 1;
    const triggerMs = startAt.getTime() - DEFAULT_REMINDER_LEAD_MIN * 60 * 1000;
    if (triggerMs < windowStartMs || triggerMs > nowMs) {
      scheduleSummary.skipped += 1;
      continue;
    }

    const dedupeKey = `schedule:${agenda.id}:${startAt.toISOString()}`;
    const outcome = await deliverWithDedupe({
      userId: primaryUserId,
      dedupeKey,
      domain: "schedule",
      title: `Upcoming: ${agenda.title}`,
      body: `Scheduled for ${agenda.time} WIB.`,
      url: "/schedule",
      tag: `schedule-${agenda.id}`,
    });
    scheduleSummary[outcome] += 1;
  }

  // =========================================================================
  // 2. DAILY NUTRITION REMINDER (19:00–21:59 WIB, 5h before midnight)
  // =========================================================================
  const { dateIso: todayWibDate, hour: wibHour } = getJakartaDateParts(now);

  if (wibHour >= 19 && wibHour < 22) {
    const nutritionData = await getAllNutritionData().catch(() => null);
    const todayLogs = nutritionData
      ? nutritionData.logs.filter((l) => l.dateIso === todayWibDate)
      : [];
    const loggedCalories = todayLogs.reduce((sum, l) => sum + l.calories, 0);
    const loggedProtein = todayLogs.reduce((sum, l) => sum + l.proteinG, 0);
    const targetCalories = nutritionData?.config.targetCalories ?? 2400;
    const targetProtein = nutritionData?.config.targetProteinG ?? 130;

    for (const userId of subscribedUserIds) {
      nutritionSummary.checked += 1;
      const dedupeKey = `nutrition:${userId}:${todayWibDate}`;

      const belowProtein = loggedProtein < targetProtein;
      const belowCalories = loggedCalories < targetCalories;

      if (!belowProtein && !belowCalories) {
        nutritionSummary.skipped += 1;
        continue;
      }

      const remainingProtein = Math.max(0, Math.round(targetProtein - loggedProtein));
      const remainingCalories = Math.max(0, Math.round(targetCalories - loggedCalories));

      const outcome = await deliverWithDedupe({
        userId,
        dedupeKey,
        domain: "nutrition",
        title: "Daily Nutrition Check-In",
        body: `You still have ${remainingProtein}g protein and ${remainingCalories} kcal remaining for today's target.`,
        url: "/nutrition",
        tag: `nutrition-${todayWibDate}`,
      });
      nutritionSummary[outcome] += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    schedule: scheduleSummary,
    nutrition: nutritionSummary,
    timestamp: now.toISOString(),
  });
}

export async function GET(req: NextRequest) {
  return runReminders(req);
}

export async function POST(req: NextRequest) {
  return runReminders(req);
}

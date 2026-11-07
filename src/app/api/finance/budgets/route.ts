// src/app/api/finance/budgets/route.ts
import { NextRequest, NextResponse } from "next/server";
import * as prismaModule from "@/lib/prisma";
import { ensureFinanceTables, getAllFinanceData } from "@/lib/finance-store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

export async function PUT(req: NextRequest) {
  try {
    await ensureFinanceTables();
    const body = await req.json();

    const dailyLimitIdr = Math.max(
      1000,
      Math.round(Number(body.dailyLimitIdr) || 50000)
    );
    const weeklyLimitIdr = Math.max(
      1000,
      Math.round(Number(body.weeklyLimitIdr) || 350000)
    );
    const warnThresholdPct = Math.min(
      100,
      Math.max(50, Math.round(Number(body.warnThresholdPct) || 80))
    );

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_finance_budgets
       SET daily_limit_idr = $1, weekly_limit_idr = $2, warn_threshold_pct = $3
       WHERE id = 1;`,
      dailyLimitIdr,
      weeklyLimitIdr,
      warnThresholdPct
    );

    const updatedData = await getAllFinanceData();
    return NextResponse.json(updatedData, { status: 200 });
  } catch (error) {
    console.error("[PUT /api/finance/budgets] Error:", error);
    return NextResponse.json(
      { error: "Failed to update budget limits." },
      { status: 500 }
    );
  }
}
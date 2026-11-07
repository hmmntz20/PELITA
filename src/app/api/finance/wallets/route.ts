// src/app/api/finance/wallets/route.ts
import { NextRequest, NextResponse } from "next/server";
import * as prismaModule from "@/lib/prisma";
import { ensureFinanceTables, getAllFinanceData } from "@/lib/finance-store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

export async function POST(req: NextRequest) {
  try {
    await ensureFinanceTables();
    const body = await req.json();

    const name = String(body.name || "").trim();
    const kind = String(body.kind || "").trim();
    const accountDetail = String(body.accountDetail || "").trim();
    const balanceIdr = Math.max(0, Math.round(Number(body.balanceIdr) || 0));
    const iconKey = String(body.iconKey || "Wallet").trim();

    if (!kind) {
      return NextResponse.json(
        { error: "Wallet category is required." },
        { status: 400 }
      );
    }

    if (!name) {
      return NextResponse.json(
        { error: "Wallet name is required." },
        { status: 400 }
      );
    }

    const id = `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    await prisma.$executeRawUnsafe(
      `INSERT INTO pelita_finance_wallets (id, kind, name, account_detail, balance_idr, icon_key)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      id,
      kind,
      name,
      accountDetail || `${kind} Account`,
      balanceIdr,
      iconKey
    );

    const updatedData = await getAllFinanceData();
    return NextResponse.json(updatedData, { status: 201 });
  } catch (error) {
    console.error("[POST /api/finance/wallets] Error:", error);
    return NextResponse.json(
      { error: "Failed to create wallet." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureFinanceTables();
    const { searchParams } = new URL(req.url);
    const walletId = searchParams.get("id");

    if (!walletId) {
      return NextResponse.json(
        { error: "Wallet ID is required." },
        { status: 400 }
      );
    }

    await prisma.$executeRawUnsafe(
      `DELETE FROM pelita_finance_transactions WHERE wallet_id = $1;`,
      walletId
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM pelita_finance_wallets WHERE id = $1;`,
      walletId
    );

    const updatedData = await getAllFinanceData();
    return NextResponse.json(updatedData, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/finance/wallets] Error:", error);
    return NextResponse.json(
      { error: "Failed to delete wallet." },
      { status: 500 }
    );
  }
}
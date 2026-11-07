// src/app/api/finance/transactions/route.ts
import { NextRequest, NextResponse } from "next/server";
import * as prismaModule from "@/lib/prisma";
import {
  ensureFinanceTables,
  getAllFinanceData,
  TransactionType,
} from "@/lib/finance-store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

function formatDateLabel(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export async function POST(req: NextRequest) {
  try {
    await ensureFinanceTables();
    const body = await req.json();

    const type: TransactionType =
      body.type === "Income" ? "Income" : "Expense";
    const walletId = String(body.walletId || "").trim();
    const merchant = String(body.merchant || "").trim();
    const subtext = body.subtext ? String(body.subtext).trim() : null;
    const category = String(body.category || "General").trim();
    const amountIdr = Math.round(Number(body.amountIdr) || 0);
    const dateIso = String(body.dateIso || "").trim();
    const timeWib = String(body.timeWib || "12:00 WIB").trim();
    const receiptImageUrl = body.receiptImageUrl
      ? String(body.receiptImageUrl)
      : null;
    const receiptItems = Array.isArray(body.receiptItems)
      ? body.receiptItems
      : [];

    if (!walletId) {
      return NextResponse.json(
        { error: "Please select a target wallet." },
        { status: 400 }
      );
    }
    if (!merchant) {
      return NextResponse.json(
        { error: "Merchant / description is required." },
        { status: 400 }
      );
    }
    if (amountIdr <= 0) {
      return NextResponse.json(
        { error: "Transaction amount must be greater than Rp 0." },
        { status: 400 }
      );
    }

    // Cek wallet di database
    const walletRows = await prisma.$queryRawUnsafe(
      `SELECT id, kind, name, balance_idr FROM pelita_finance_wallets WHERE id = $1 LIMIT 1;`,
      walletId
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const wallet = (walletRows as any[])[0];

    if (!wallet) {
      return NextResponse.json(
        { error: "Selected wallet was not found." },
        { status: 404 }
      );
    }

    const currentBalance = Number(wallet.balance_idr || 0);
    if (type === "Expense" && amountIdr > currentBalance) {
      return NextResponse.json(
        {
          error: `Insufficient balance in ${wallet.name}. Available: Rp ${new Intl.NumberFormat(
            "id-ID"
          ).format(currentBalance)}.`,
        },
        { status: 400 }
      );
    }

    const newBalance =
      type === "Income"
        ? currentBalance + amountIdr
        : currentBalance - amountIdr;

    const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const txCode = `#TX-${Math.floor(100 + Math.random() * 900)}`;
    const dateLabel = formatDateLabel(dateIso);

    await prisma.$executeRawUnsafe(
      `INSERT INTO pelita_finance_transactions (
        id, tx_code, date_iso, date_label, time_wib, type, merchant, subtext,
        category, wallet_id, wallet_kind, wallet_name, amount_idr,
        receipt_image_url, receipt_items
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb);`,
      id,
      txCode,
      dateIso,
      dateLabel,
      timeWib.includes("WIB") ? timeWib : `${timeWib} WIB`,
      type,
      merchant,
      subtext,
      category,
      wallet.id,
      wallet.kind,
      wallet.name,
      amountIdr,
      receiptImageUrl,
      JSON.stringify(receiptItems)
    );

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_finance_wallets SET balance_idr = $1 WHERE id = $2;`,
      newBalance,
      wallet.id
    );

    const updatedData = await getAllFinanceData();
    return NextResponse.json(updatedData, { status: 201 });
  } catch (error) {
    console.error("[POST /api/finance/transactions] Error:", error);
    return NextResponse.json(
      { error: "Failed to record transaction." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureFinanceTables();
    const { searchParams } = new URL(req.url);
    const txId = searchParams.get("id");

    if (!txId) {
      return NextResponse.json(
        { error: "Transaction ID is required." },
        { status: 400 }
      );
    }

    // Ambil detail transaksi sebelum dihapus untuk membalikkan saldo wallet
    const txRows = await prisma.$queryRawUnsafe(
      `SELECT id, type, wallet_id, amount_idr FROM pelita_finance_transactions WHERE id = $1 LIMIT 1;`,
      txId
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tx = (txRows as any[])[0];

    if (!tx) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 }
      );
    }

    const amount = Number(tx.amount_idr || 0);
    // Jika transaksi yang dihapus adalah Expense, kembalikan (+amount) ke wallet.
    // Jika Income, kurangi (-amount) dari wallet.
    const delta = tx.type === "Expense" ? amount : -amount;

    await prisma.$executeRawUnsafe(
      `UPDATE pelita_finance_wallets
       SET balance_idr = GREATEST(0, balance_idr + $1)
       WHERE id = $2;`,
      delta,
      tx.wallet_id
    );

    await prisma.$executeRawUnsafe(
      `DELETE FROM pelita_finance_transactions WHERE id = $1;`,
      txId
    );

    const updatedData = await getAllFinanceData();
    return NextResponse.json(updatedData, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/finance/transactions] Error:", error);
    return NextResponse.json(
      { error: "Failed to delete transaction." },
      { status: 500 }
    );
  }
}
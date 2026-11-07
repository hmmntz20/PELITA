// src/lib/finance-store.ts
import * as prismaModule from "@/lib/prisma";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

export type WalletKind = string;
export type TransactionType = "Expense" | "Income";

export interface ReceiptLineItem {
  qty: number;
  name: string;
  unitPriceIdr: number;
  subtotalIdr: number;
}

export interface WalletRecord {
  id: string;
  kind: WalletKind;
  name: string;
  accountDetail: string;
  balanceIdr: number;
  iconKey: string;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  txCode: string;
  dateIso: string;
  dateLabel: string;
  timeWib: string;
  type: TransactionType;
  merchant: string;
  subtext: string | null;
  category: string;
  walletId: string;
  walletKind: WalletKind;
  walletName: string;
  amountIdr: number;
  receiptImageUrl: string | null;
  receiptItems: ReceiptLineItem[];
  createdAt: string;
}

export interface BudgetConfigRecord {
  dailyLimitIdr: number;
  weeklyLimitIdr: number;
  warnThresholdPct: number;
}

let isInitialized = false;

export async function ensureFinanceTables() {
  if (isInitialized || !prisma) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_finance_wallets (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      account_detail TEXT NOT NULL DEFAULT '',
      balance_idr BIGINT NOT NULL DEFAULT 0,
      icon_key TEXT NOT NULL DEFAULT 'Wallet',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_finance_transactions (
      id TEXT PRIMARY KEY,
      tx_code TEXT NOT NULL,
      date_iso TEXT NOT NULL,
      date_label TEXT NOT NULL,
      time_wib TEXT NOT NULL,
      type TEXT NOT NULL,
      merchant TEXT NOT NULL,
      subtext TEXT,
      category TEXT NOT NULL,
      wallet_id TEXT NOT NULL,
      wallet_kind TEXT NOT NULL,
      wallet_name TEXT NOT NULL,
      amount_idr BIGINT NOT NULL,
      receipt_image_url TEXT,
      receipt_items JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_finance_budgets (
      id INT PRIMARY KEY DEFAULT 1,
      daily_limit_idr BIGINT NOT NULL DEFAULT 50000,
      weekly_limit_idr BIGINT NOT NULL DEFAULT 350000,
      warn_threshold_pct INT NOT NULL DEFAULT 80
    );
  `);

  await prisma.$executeRawUnsafe(`
    INSERT INTO pelita_finance_budgets (id, daily_limit_idr, weekly_limit_idr, warn_threshold_pct)
    VALUES (1, 50000, 350000, 80)
    ON CONFLICT (id) DO NOTHING;
  `);

  isInitialized = true;
}

export async function getAllFinanceData(): Promise<{
  wallets: WalletRecord[];
  transactions: TransactionRecord[];
  budgetConfig: BudgetConfigRecord;
}> {
  await ensureFinanceTables();

  const rawWallets = await prisma.$queryRawUnsafe(`
    SELECT id, kind, name, account_detail, balance_idr, icon_key, created_at
    FROM pelita_finance_wallets
    ORDER BY created_at ASC;
  `);

  const rawTransactions = await prisma.$queryRawUnsafe(`
    SELECT id, tx_code, date_iso, date_label, time_wib, type, merchant, subtext,
           category, wallet_id, wallet_kind, wallet_name, amount_idr,
           receipt_image_url, receipt_items, created_at
    FROM pelita_finance_transactions
    ORDER BY date_iso DESC, created_at DESC;
  `);

  const rawBudgets = await prisma.$queryRawUnsafe(`
    SELECT daily_limit_idr, weekly_limit_idr, warn_threshold_pct
    FROM pelita_finance_budgets
    WHERE id = 1
    LIMIT 1;
  `);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wallets: WalletRecord[] = (rawWallets as any[]).map((r) => ({
    id: String(r.id),
    kind: String(r.kind || "General"),
    name: String(r.name),
    accountDetail: String(r.account_detail || ""),
    balanceIdr: Number(r.balance_idr || 0),
    iconKey: String(r.icon_key || "Wallet"),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const transactions: TransactionRecord[] = (rawTransactions as any[]).map(
    (t) => ({
      id: String(t.id),
      txCode: String(t.tx_code),
      dateIso: String(t.date_iso),
      dateLabel: String(t.date_label),
      timeWib: String(t.time_wib),
      type: (t.type === "Income" ? "Income" : "Expense") as TransactionType,
      merchant: String(t.merchant),
      subtext: t.subtext ? String(t.subtext) : null,
      category: String(t.category),
      walletId: String(t.wallet_id),
      walletKind: String(t.wallet_kind || "General"),
      walletName: String(t.wallet_name),
      amountIdr: Number(t.amount_idr || 0),
      receiptImageUrl: t.receipt_image_url ? String(t.receipt_image_url) : null,
      receiptItems: Array.isArray(t.receipt_items)
        ? t.receipt_items
        : typeof t.receipt_items === "string"
        ? JSON.parse(t.receipt_items)
        : [],
      createdAt: new Date(t.created_at).toISOString(),
    })
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bRow = (rawBudgets as any[])[0];
  const budgetConfig: BudgetConfigRecord = bRow
    ? {
        dailyLimitIdr: Number(bRow.daily_limit_idr),
        weeklyLimitIdr: Number(bRow.weekly_limit_idr),
        warnThresholdPct: Number(bRow.warn_threshold_pct),
      }
    : {
        dailyLimitIdr: 50000,
        weeklyLimitIdr: 350000,
        warnThresholdPct: 80,
      };

  return { wallets, transactions, budgetConfig };
}
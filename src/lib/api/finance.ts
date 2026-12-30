// src/lib/api/finance.ts
import { apiFetch } from "@/lib/api-client";

export interface FinanceDataResponse<
  TWallet = unknown,
  TTransaction = unknown,
  TBudget = unknown,
> {
  wallets?: TWallet[];
  transactions?: TTransaction[];
  budgetConfig?: TBudget;
  error?: string;
}

export interface CreateWalletPayload {
  name: string;
  kind: string;
  accountDetail: string;
  balanceIdr: number;
  iconKey: string;
}

export interface CreateTransactionPayload {
  type: "Expense" | "Income";
  walletId: string;
  amountIdr: number;
  merchant: string;
  subtext: string | null;
  category: string;
  dateIso: string;
  timeWib: string;
  receiptImageUrl: string | null;
  receiptItems: {
    qty: number;
    name: string;
    unitPriceIdr: number;
    subtotalIdr: number;
  }[];
}

export interface UpdateBudgetsPayload {
  dailyLimitIdr: number;
  weeklyLimitIdr: number;
  warnThresholdPct: number;
}

export const financeApi = {
  get<TWallet = unknown, TTransaction = unknown, TBudget = unknown>() {
    return apiFetch<FinanceDataResponse<TWallet, TTransaction, TBudget>>(
      "/api/finance"
    );
  },

  createWallet<TWallet = unknown, TTransaction = unknown>(
    payload: CreateWalletPayload
  ) {
    return apiFetch<FinanceDataResponse<TWallet, TTransaction>>(
      "/api/finance/wallets",
      {
        method: "POST",
        json: payload,
      }
    );
  },

  deleteWallet<TWallet = unknown, TTransaction = unknown>(id: string) {
    return apiFetch<FinanceDataResponse<TWallet, TTransaction>>(
      "/api/finance/wallets",
      {
        method: "DELETE",
        query: { id },
      }
    );
  },

  createTransaction<TWallet = unknown, TTransaction = unknown>(
    payload: CreateTransactionPayload
  ) {
    return apiFetch<FinanceDataResponse<TWallet, TTransaction>>(
      "/api/finance/transactions",
      {
        method: "POST",
        json: payload,
      }
    );
  },

  deleteTransaction<TWallet = unknown, TTransaction = unknown>(id: string) {
    return apiFetch<FinanceDataResponse<TWallet, TTransaction>>(
      "/api/finance/transactions",
      {
        method: "DELETE",
        query: { id },
      }
    );
  },

  updateBudgets<TBudget = unknown>(payload: UpdateBudgetsPayload) {
    return apiFetch<FinanceDataResponse<unknown, unknown, TBudget>>(
      "/api/finance/budgets",
      {
        method: "PUT",
        json: payload,
      }
    );
  },
};

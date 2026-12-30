// src/app/(app)/finance/page.tsx
"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Plus,
  Wallet,
  Landmark,
  Banknote,
  TrendingUp,
  TrendingDown,
  Coins,
  CreditCard,
  PiggyBank,
  Briefcase,
  Gem,
  Smartphone,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertCircle,
  Search,
  Calendar,
  ChevronDown,
  Paperclip,
  MoreHorizontal,
  Eye,
  EyeOff,
  Tag,
  X,
  SlidersHorizontal,
  LayoutGrid,
  BarChart3,
  Receipt,
  Filter,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { ApiError, financeApi } from "@/lib/api";
import { compressImageFile } from "@/lib/image-compress";

type FinanceViewMode = "overview" | "analytics";
type WalletKind = string;
type TransactionType = "Expense" | "Income";
type PeriodFilter = "all" | "today" | "7d" | "30d" | "1y";
type ChartRange = "7d" | "30d" | "6m" | "1y";

interface WalletItem {
  id: string;
  kind: WalletKind;
  name: string;
  accountDetail: string;
  balanceIdr: number;
  iconKey: string;
}

interface ReceiptLineItem {
  qty: number;
  name: string;
  unitPriceIdr: number;
  subtotalIdr: number;
}

interface TransactionItem {
  id: string;
  txCode: string;
  /** YYYY-MM-DD */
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
  receiptImageUrl?: string | null;
  receiptItems?: ReceiptLineItem[];
}

interface ChartPoint {
  label: string;
  sublabel: string;
  amountIdr: number;
}

interface BudgetConfig {
  dailyLimitIdr: number;
  weeklyLimitIdr: number;
  warnThresholdPct: number;
}

const HIDE_BALANCE_STORAGE_KEY = "pelita-finance-hide-balance";

const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  dailyLimitIdr: 50000,
  weeklyLimitIdr: 350000,
  warnThresholdPct: 80,
};

// Katalog Pilihan Icon untuk Popup Add Wallet (Ditampilkan tanpa label teks)
const WALLET_ICON_OPTIONS: {
  key: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "Landmark", icon: Landmark },
  { key: "Banknote", icon: Banknote },
  { key: "Wallet", icon: Wallet },
  { key: "CreditCard", icon: CreditCard },
  { key: "TrendingUp", icon: TrendingUp },
  { key: "Coins", icon: Coins },
  { key: "PiggyBank", icon: PiggyBank },
  { key: "Briefcase", icon: Briefcase },
  { key: "Gem", icon: Gem },
  { key: "Smartphone", icon: Smartphone },
];

const EXPENSE_CATEGORIES = [
  "Food & drinks",
  "Shopping",
  "Transport",
  "Utilities",
  "Investment",
  "Health",
  "Entertainment",
  "Other",
];

const INCOME_CATEGORIES = [
  "Salary",
  "Work / Freelance",
  "Investment",
  "Dividend",
  "Business",
  "Other",
];

function getWalletIconComponent(
  iconKey: string
): React.ComponentType<{ className?: string }> {
  const found = WALLET_ICON_OPTIONS.find((item) => item.key === iconKey);
  return found ? found.icon : Wallet;
}

function formatRupiah(
  amount: number,
  hidden: boolean,
  withPrefix = true
): string {
  if (hidden) {
    return withPrefix ? "Rp ••••••••" : "••••••••";
  }
  const formatted = new Intl.NumberFormat("id-ID").format(amount);
  return withPrefix ? `Rp ${formatted}` : formatted;
}

function getTodayIsoString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentTimeHm(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function buildChartDatasetsFromTransactions(
  transactions: TransactionItem[],
  targetType: TransactionType
): Record<ChartRange, ChartPoint[]> {
  const today = new Date();
  const filtered = transactions.filter((t) => t.type === targetType);

  // 1. 7 Days
  const days7: ChartPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { weekday: "short" });
    const sublabel = d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
    });
    const sum = filtered
      .filter((t) => t.dateIso === iso)
      .reduce((acc, t) => acc + t.amountIdr, 0);
    days7.push({ label, sublabel, amountIdr: sum });
  }

  // 2. 30 Days
  const weeks30: ChartPoint[] = [];
  for (let w = 3; w >= 0; w--) {
    const endDay = new Date(today);
    endDay.setDate(today.getDate() - w * 7);
    const startDay = new Date(endDay);
    startDay.setDate(endDay.getDate() - 6);

    const startStr = `${startDay.getFullYear()}-${String(
      startDay.getMonth() + 1
    ).padStart(2, "0")}-${String(startDay.getDate()).padStart(2, "0")}`;
    const endStr = `${endDay.getFullYear()}-${String(
      endDay.getMonth() + 1
    ).padStart(2, "0")}-${String(endDay.getDate()).padStart(2, "0")}`;

    const sum = filtered
      .filter((t) => t.dateIso >= startStr && t.dateIso <= endStr)
      .reduce((acc, t) => acc + t.amountIdr, 0);

    weeks30.push({
      label: `W${4 - w}`,
      sublabel: `${startDay.getDate()}–${endDay.getDate()} ${endDay.toLocaleDateString(
        "en-US",
        { month: "short" }
      )}`,
      amountIdr: sum,
    });
  }

  // 3. 6 Months
  const months6: ChartPoint[] = [];
  for (let m = 5; m >= 0; m--) {
    const d = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}`;
    const sum = filtered
      .filter((t) => t.dateIso.startsWith(ym))
      .reduce((acc, t) => acc + t.amountIdr, 0);
    months6.push({
      label: d.toLocaleDateString("en-US", { month: "short" }),
      sublabel: d.toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      }),
      amountIdr: sum,
    });
  }

  // 4. 1 Year
  const months12: ChartPoint[] = [];
  for (let m = 11; m >= 0; m--) {
    const d = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}`;
    const sum = filtered
      .filter((t) => t.dateIso.startsWith(ym))
      .reduce((acc, t) => acc + t.amountIdr, 0);
    months12.push({
      label: d.toLocaleDateString("en-US", { month: "short" }),
      sublabel: d.toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      }),
      amountIdr: sum,
    });
  }

  return {
    "7d": days7,
    "30d": weeks30,
    "6m": months6,
    "1y": months12,
  };
}

// ============================================================================
// KOMPONEN GRAFIK GARIS REUSABLE (7D, 30D, 6M, 1Y)
// ============================================================================
interface CashflowChartCardProps {
  title: string;
  subtitle: string;
  gradientId: string;
  datasets: Record<ChartRange, ChartPoint[]>;
  icon: React.ComponentType<{ className?: string }>;
  isHidden: boolean;
}

function CashflowChartCard({
  title,
  subtitle,
  gradientId,
  datasets,
  icon: Icon,
  isHidden,
}: CashflowChartCardProps) {
  const [range, setRange] = useState<ChartRange>("7d");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const data = datasets[range];

  const chartStats = useMemo(() => {
    const values = data.map((d) => d.amountIdr);
    const maxVal = Math.max(...values, 1);
    const minVal = 0;
    const total = values.reduce((a, b) => a + b, 0);
    const avg = Math.round(total / values.length);

    const width = 480;
    const height = 165;
    const padX = 24;
    const padTop = 18;
    const padBottom = 28;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const coords = data.map((pt, i) => {
      const x =
        data.length === 1
          ? width / 2
          : padX + (i / (data.length - 1)) * usableW;
      const ratio = (pt.amountIdr - minVal) / (maxVal - minVal || 1);
      const y = padTop + usableH - ratio * usableH;
      return { x, y, ...pt };
    });

    let linePath = "";
    coords.forEach((pt, idx) => {
      if (idx === 0) {
        linePath += `M ${pt.x} ${pt.y}`;
      } else {
        const prev = coords[idx - 1];
        const cpx1 = prev.x + (pt.x - prev.x) / 2;
        const cpy1 = prev.y;
        const cpx2 = prev.x + (pt.x - prev.x) / 2;
        const cpy2 = pt.y;
        linePath += ` C ${cpx1} ${cpy1}, ${cpx2} ${cpy2}, ${pt.x} ${pt.y}`;
      }
    });

    const firstX = coords[0]?.x ?? padX;
    const lastX = coords[coords.length - 1]?.x ?? width - padX;
    const baselineY = padTop + usableH;
    const areaPath = `${linePath} L ${lastX} ${baselineY} L ${firstX} ${baselineY} Z`;

    return {
      width,
      height,
      baselineY,
      total,
      avg,
      coords,
      linePath,
      areaPath,
    };
  }, [data]);

  const activePoint =
    hoveredIdx !== null && chartStats.coords[hoveredIdx]
      ? chartStats.coords[hoveredIdx]
      : chartStats.coords[chartStats.coords.length - 1];

  return (
    <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-4 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Icon className="w-4 h-4 text-[var(--text-muted)]" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {title}
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="inline-flex items-center bg-[var(--bg-supporting)] border border-[var(--border-surface)] rounded-xl p-1 text-xs">
          {(
            [
              { key: "7d", label: "7D" },
              { key: "30d", label: "30D" },
              { key: "6m", label: "6M" },
              { key: "1y", label: "1Y" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setRange(tab.key);
                setHoveredIdx(null);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                range === tab.key
                  ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-2xs border border-[var(--border-surface)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--bg-supporting)]/60 border border-[var(--border-surface)]">
        <div>
          <span className="text-[0.6rem] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Selected ({activePoint?.sublabel})
          </span>
          <p className="text-sm font-black text-[var(--text-primary)] tabular-nums mt-0.5">
            {formatRupiah(activePoint?.amountIdr ?? 0, isHidden)}
          </p>
        </div>

        <div className="flex items-center gap-4 text-right">
          <div>
            <span className="text-[0.6rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
              Period Total
            </span>
            <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
              {formatRupiah(chartStats.total, isHidden)}
            </span>
          </div>
          <div className="pl-3.5 border-l border-[var(--border-surface)]">
            <span className="text-[0.6rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
              Average
            </span>
            <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
              {formatRupiah(chartStats.avg, isHidden)}
            </span>
          </div>
        </div>
      </div>

      <div className="relative w-full pt-1">
        <svg
          viewBox={`0 0 ${chartStats.width} ${chartStats.height}`}
          className="w-full h-[165px] overflow-visible select-none"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--text-primary)"
                stopOpacity="0.18"
              />
              <stop
                offset="100%"
                stopColor="var(--text-primary)"
                stopOpacity="0.0"
              />
            </linearGradient>
          </defs>

          {[0.2, 0.5, 0.8].map((ratio, idx) => {
            const y = 18 + ratio * (chartStats.height - 46);
            return (
              <line
                key={idx}
                x1={24}
                x2={chartStats.width - 24}
                y1={y}
                y2={y}
                stroke="var(--border-surface)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
            );
          })}

          <path d={chartStats.areaPath} fill={`url(#${gradientId})`} />

          <path
            d={chartStats.linePath}
            fill="none"
            stroke="var(--action-primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {chartStats.coords.map((pt, idx) => {
            const isActive =
              hoveredIdx === idx ||
              (hoveredIdx === null && idx === chartStats.coords.length - 1);

            return (
              <g
                key={`${pt.label}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {isActive && (
                  <line
                    x1={pt.x}
                    x2={pt.x}
                    y1={pt.y}
                    y2={chartStats.baselineY}
                    stroke="var(--text-muted)"
                    strokeDasharray="2 2"
                    strokeWidth="1"
                  />
                )}
                <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? 5 : 3.2}
                  fill={
                    isActive ? "var(--action-primary)" : "var(--surface)"
                  }
                  stroke="var(--action-primary)"
                  strokeWidth={isActive ? "2.5" : "2"}
                />
                <text
                  x={pt.x}
                  y={chartStats.height - 6}
                  textAnchor="middle"
                  fill={
                    isActive ? "var(--text-primary)" : "var(--text-muted)"
                  }
                  className="text-[9.5px] font-semibold"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// ============================================================================
// HALAMAN UTAMA FINANCE
// ============================================================================
export default function FinancePage() {
  const [viewMode, setViewMode] = useState<FinanceViewMode>("overview");

  // Data Utama (Kosong secara default)
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig>(
    DEFAULT_BUDGET_CONFIG
  );
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);

  // State sembunyikan digit angka (tersimpan di localStorage)
  const [hideDigits, setHideDigits] = useState<boolean>(false);
  const [storageLoaded, setStorageLoaded] = useState<boolean>(false);

  // State Modal 1: Set Budget Limits
  const [showBudgetModal, setShowBudgetModal] = useState<boolean>(false);
  const [draftDailyInput, setDraftDailyInput] = useState<string>("50000");
  const [draftWeeklyInput, setDraftWeeklyInput] = useState<string>("350000");
  const [draftThresholdInput, setDraftThresholdInput] = useState<string>("80");
  const [isSavingBudget, setIsSavingBudget] = useState<boolean>(false);

  // State Modal 2: Add Wallet Popup (Input Kategori Manual + Icon Tanpa Label)
  const [showAddWalletModal, setShowAddWalletModal] = useState<boolean>(false);
  const [walletRedirectNotice, setWalletRedirectNotice] = useState<
    string | null
  >(null);
  const [walletKindInput, setWalletKindInput] = useState<string>("");
  const [walletNameInput, setWalletNameInput] = useState<string>("");
  const [walletDetailInput, setWalletDetailInput] = useState<string>("");
  const [walletBalanceInput, setWalletBalanceInput] = useState<string>("0");
  const [walletIconInput, setWalletIconInput] = useState<string>("Landmark");
  const [walletFormError, setWalletFormError] = useState<string | null>(null);
  const [isSubmittingWallet, setIsSubmittingWallet] = useState<boolean>(false);

  // State Modal 3: Record Transaction Popup (Pemasukan & Pengeluaran Tanpa Refund)
  const [showRecordTxModal, setShowRecordTxModal] = useState<boolean>(false);
  const [txTypeInput, setTxTypeInput] = useState<TransactionType>("Expense");
  const [txWalletIdInput, setTxWalletIdInput] = useState<string>("");
  const [txAmountInput, setTxAmountInput] = useState<string>("");
  const [txMerchantInput, setTxMerchantInput] = useState<string>("");
  const [txSubtextInput, setTxSubtextInput] = useState<string>("");
  const [txCategoryInput, setTxCategoryInput] =
    useState<string>("Food & drinks");
  const [txDateInput, setTxDateInput] = useState<string>(getTodayIsoString());
  const [txTimeInput, setTxTimeInput] = useState<string>(getCurrentTimeHm());
  const [txReceiptImage, setTxReceiptImage] = useState<string | null>(null);
  const [txReceiptFileName, setTxReceiptFileName] = useState<string | null>(
    null
  );
  const [txFormError, setTxFormError] = useState<string | null>(null);
  const [isSubmittingTx, setIsSubmittingTx] = useState<boolean>(false);
  const receiptFileInputRef = useRef<HTMLInputElement>(null);

  // State Action Menu Titik Tiga & Modal Konfirmasi Hapus Baris Transaksi
  const [openActionRowId, setOpenActionRowId] = useState<string | null>(null);
  const [txToDelete, setTxToDelete] = useState<TransactionItem | null>(null);
  const [isDeletingTx, setIsDeletingTx] = useState<boolean>(false);

  // State Modal Preview Receipt
  const [selectedReceiptTx, setSelectedReceiptTx] =
    useState<TransactionItem | null>(null);

  // State Filter Tabel Transaksi
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TransactionType | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [walletFilter, setWalletFilter] = useState<string>("all");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

  // Load data dari Backend API & preferensi hideDigits dari localStorage
  // Fungsi fetch data Finance dengan dukungan silent realtime refresh
  const fetchFinanceData = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingData(true);
    try {
      const data = await financeApi.get<
        WalletItem,
        TransactionItem,
        BudgetConfig
      >();
      if (Array.isArray(data.wallets)) setWallets(data.wallets);
      if (Array.isArray(data.transactions))
        setTransactions(data.transactions);
      if (data.budgetConfig) setBudgetConfig(data.budgetConfig);
    } catch (err) {
      console.error("Error fetching finance data:", err);
    } finally {
      if (!silent) setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    try {
      const savedHide = localStorage.getItem(HIDE_BALANCE_STORAGE_KEY);
      if (savedHide === "true") {
        setHideDigits(true);
      }
    } catch (e) {
      console.error("Failed to read hide-balance state:", e);
    } finally {
      setStorageLoaded(true);
    }

    fetchFinanceData(false);
  }, [fetchFinanceData]);

  // REALTIME LISTENER: Langsung perbarui saldo wallet, grafik & tabel transaksi
  useEffect(() => {
    const handleRealtimeFinanceUpdate = () => {
      fetchFinanceData(true);
    };

    window.addEventListener(
      "pelita-finance-updated",
      handleRealtimeFinanceUpdate
    );
    window.addEventListener("pelita-data-updated", handleRealtimeFinanceUpdate);
    window.addEventListener("storage", handleRealtimeFinanceUpdate);

    return () => {
      window.removeEventListener(
        "pelita-finance-updated",
        handleRealtimeFinanceUpdate
      );
      window.removeEventListener(
        "pelita-data-updated",
        handleRealtimeFinanceUpdate
      );
      window.removeEventListener("storage", handleRealtimeFinanceUpdate);
    };
  }, [fetchFinanceData]);

  // Tutup modal / dropdown saat tekan Escape atau klik di luar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowBudgetModal(false);
        setShowAddWalletModal(false);
        setShowRecordTxModal(false);
        setSelectedReceiptTx(null);
        setTxToDelete(null);
        setOpenActionRowId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!openActionRowId) return;
    const handleClickOutside = () => setOpenActionRowId(null);
    window.addEventListener("click", handleClickOutside);
    return () => window.removeEventListener("click", handleClickOutside);
  }, [openActionRowId]);

  function toggleHideDigits() {
    setHideDigits((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_BALANCE_STORAGE_KEY, String(next));
      } catch (e) {
        console.error("Failed to save hide-balance state:", e);
      }
      return next;
    });
  }

  // =========================================================================
  // HANDLER 1: OPEN & SUBMIT ADD WALLET POPUP
  // =========================================================================
  function openAddWalletPopup(redirectNotice?: string) {
    setWalletRedirectNotice(redirectNotice || null);
    setWalletKindInput("");
    setWalletNameInput("");
    setWalletDetailInput("");
    setWalletBalanceInput("0");
    setWalletIconInput("Landmark");
    setWalletFormError(null);
    setShowAddWalletModal(true);
  }

  async function handleAddWalletSubmit(e: React.FormEvent) {
    e.preventDefault();
    setWalletFormError(null);

    const trimmedKind = walletKindInput.trim();
    const trimmedName = walletNameInput.trim();

    if (!trimmedKind) {
      setWalletFormError("Please enter a wallet category.");
      return;
    }

    if (!trimmedName) {
      setWalletFormError("Please enter a wallet name.");
      return;
    }

    const parsedBalance = Math.max(0, Number(walletBalanceInput) || 0);
    setIsSubmittingWallet(true);

    try {
      const data = await financeApi.createWallet<WalletItem, TransactionItem>({
        name: trimmedName,
        kind: trimmedKind,
        accountDetail: walletDetailInput.trim() || `${trimmedKind} Account`,
        balanceIdr: parsedBalance,
        iconKey: walletIconInput,
      });

      if (Array.isArray(data.wallets)) setWallets(data.wallets);
      if (Array.isArray(data.transactions)) setTransactions(data.transactions);
      setShowAddWalletModal(false);
      setWalletRedirectNotice(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setWalletFormError(err.message || "Failed to add wallet.");
      } else {
        console.error("Add wallet error:", err);
        setWalletFormError("Network error while saving wallet.");
      }
    } finally {
      setIsSubmittingWallet(false);
    }
  }

  async function handleDeleteWallet(walletId: string) {
    try {
      const data = await financeApi.deleteWallet<WalletItem, TransactionItem>(
        walletId
      );
      if (Array.isArray(data.wallets)) setWallets(data.wallets);
      if (Array.isArray(data.transactions))
        setTransactions(data.transactions);
    } catch (err) {
      console.error("Delete wallet error:", err);
    }
  }

  // =========================================================================
  // HANDLER 2: OPEN & SUBMIT RECORD TRANSACTION POPUP
  // Jika belum ada wallet, otomatis diarahkan ke Add Wallet First
  // =========================================================================
  function openRecordTransactionPopup() {
    if (wallets.length === 0) {
      openAddWalletPopup(
        "You don't have any wallets yet. Please add a wallet first before recording a transaction."
      );
      return;
    }

    setTxTypeInput("Expense");
    setTxWalletIdInput(wallets[0]?.id || "");
    setTxAmountInput("");
    setTxMerchantInput("");
    setTxSubtextInput("");
    setTxCategoryInput(EXPENSE_CATEGORIES[0]);
    setTxDateInput(getTodayIsoString());
    setTxTimeInput(getCurrentTimeHm());
    setTxReceiptImage(null);
    setTxReceiptFileName(null);
    setTxFormError(null);
    setShowRecordTxModal(true);
  }

  async function handleReceiptFileChange(file: File | null) {
    if (!file) return;
    const processed = await compressImageFile(file);
    setTxReceiptFileName(processed.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setTxReceiptImage(reader.result);
      }
    };
    reader.readAsDataURL(processed);
  }

  async function handleRecordTransactionSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTxFormError(null);

    if (wallets.length === 0) {
      setShowRecordTxModal(false);
      openAddWalletPopup(
        "Please add a wallet first before recording a transaction."
      );
      return;
    }

    if (!txWalletIdInput) {
      setTxFormError("Please select a target wallet.");
      return;
    }

    const amountNum = Math.round(Number(txAmountInput) || 0);
    if (amountNum <= 0) {
      setTxFormError("Amount must be greater than Rp 0.");
      return;
    }

    if (!txMerchantInput.trim()) {
      setTxFormError("Please enter a merchant or description.");
      return;
    }

    setIsSubmittingTx(true);

    try {
      const data = await financeApi.createTransaction<
        WalletItem,
        TransactionItem
      >({
        type: txTypeInput,
        walletId: txWalletIdInput,
        amountIdr: amountNum,
        merchant: txMerchantInput.trim(),
        subtext: txSubtextInput.trim() || null,
        category: txCategoryInput,
        dateIso: txDateInput || getTodayIsoString(),
        timeWib: `${txTimeInput || "12:00"} WIB`,
        receiptImageUrl: txReceiptImage,
        receiptItems: txReceiptImage
          ? [
              {
                qty: 1,
                name: txMerchantInput.trim(),
                unitPriceIdr: amountNum,
                subtotalIdr: amountNum,
              },
            ]
          : [],
      });

      if (Array.isArray(data.wallets)) setWallets(data.wallets);
      if (Array.isArray(data.transactions)) setTransactions(data.transactions);
      setShowRecordTxModal(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setTxFormError(err.message || "Failed to record transaction.");
      } else {
        console.error("Record transaction error:", err);
        setTxFormError("Network error while recording transaction.");
      }
    } finally {
      setIsSubmittingTx(false);
    }
  }

  // =========================================================================
  // HANDLER 3: CONFIRM DELETE TRANSACTION ROW (DARI TITIK TIGA)
  // =========================================================================
  async function handleConfirmDeleteTransaction() {
    if (!txToDelete) return;
    setIsDeletingTx(true);

    try {
      const data = await financeApi.deleteTransaction<
        WalletItem,
        TransactionItem
      >(txToDelete.id);
      if (Array.isArray(data.wallets)) setWallets(data.wallets);
      if (Array.isArray(data.transactions))
        setTransactions(data.transactions);
      setTxToDelete(null);
    } catch (err) {
      console.error("Delete transaction error:", err);
    } finally {
      setIsDeletingTx(false);
    }
  }

  // =========================================================================
  // HANDLER 4: SAVE BUDGET LIMITS
  // =========================================================================
  function openBudgetSettingsModal() {
    setDraftDailyInput(String(budgetConfig.dailyLimitIdr));
    setDraftWeeklyInput(String(budgetConfig.weeklyLimitIdr));
    setDraftThresholdInput(String(budgetConfig.warnThresholdPct));
    setShowBudgetModal(true);
  }

  async function handleSaveBudgetLimits(e: React.FormEvent) {
    e.preventDefault();
    const parsedDaily = Math.max(
      1000,
      parseInt(draftDailyInput.replace(/\D/g, ""), 10) ||
        DEFAULT_BUDGET_CONFIG.dailyLimitIdr
    );
    const parsedWeekly = Math.max(
      1000,
      parseInt(draftWeeklyInput.replace(/\D/g, ""), 10) ||
        DEFAULT_BUDGET_CONFIG.weeklyLimitIdr
    );
    const parsedThreshold = Math.min(
      100,
      Math.max(50, parseInt(draftThresholdInput, 10) || 80)
    );

    setIsSavingBudget(true);
    try {
      const data = await financeApi.updateBudgets<BudgetConfig>({
        dailyLimitIdr: parsedDaily,
        weeklyLimitIdr: parsedWeekly,
        warnThresholdPct: parsedThreshold,
      });
      if (data.budgetConfig) {
        setBudgetConfig(data.budgetConfig);
      } else {
        setBudgetConfig({
          dailyLimitIdr: parsedDaily,
          weeklyLimitIdr: parsedWeekly,
          warnThresholdPct: parsedThreshold,
        });
      }
      setShowBudgetModal(false);
    } catch (err) {
      console.error("Save budget limits error:", err);
    } finally {
      setIsSavingBudget(false);
    }
  }

  // =========================================================================
  // KALKULASI DINAMIS SALDO, PEMASUKAN, PENGELUARAN, DAN ANGGARAN
  // =========================================================================
  const totalBalanceIdr = useMemo(
    () => wallets.reduce((acc, w) => acc + w.balanceIdr, 0),
    [wallets]
  );

  const totalIncomeIdr = useMemo(
    () =>
      transactions
        .filter((t) => t.type === "Income")
        .reduce((acc, t) => acc + t.amountIdr, 0),
    [transactions]
  );

  const totalExpensesIdr = useMemo(
    () =>
      transactions
        .filter((t) => t.type === "Expense")
        .reduce((acc, t) => acc + t.amountIdr, 0),
    [transactions]
  );

  const { currentDailySpentIdr, currentWeeklySpentIdr } = useMemo(() => {
    const todayStr = getTodayIsoString();
    const todayDate = new Date(`${todayStr}T00:00:00`);
    const dayOfWeek = (todayDate.getDay() + 6) % 7;
    const mondayDate = new Date(todayDate);
    mondayDate.setDate(todayDate.getDate() - dayOfWeek);
    const mondayStr = `${mondayDate.getFullYear()}-${String(
      mondayDate.getMonth() + 1
    ).padStart(2, "0")}-${String(mondayDate.getDate()).padStart(2, "0")}`;

    let daily = 0;
    let weekly = 0;

    transactions.forEach((tx) => {
      if (tx.type === "Expense") {
        if (tx.dateIso === todayStr) daily += tx.amountIdr;
        if (tx.dateIso >= mondayStr && tx.dateIso <= todayStr) {
          weekly += tx.amountIdr;
        }
      }
    });

    return { currentDailySpentIdr: daily, currentWeeklySpentIdr: weekly };
  }, [transactions]);

  const dailyPctRaw = Math.round(
    (currentDailySpentIdr / (budgetConfig.dailyLimitIdr || 1)) * 100
  );
  const dailyBarWidth = Math.min(100, dailyPctRaw);
  const dailyExceededBy = Math.max(
    0,
    currentDailySpentIdr - budgetConfig.dailyLimitIdr
  );

  const weeklyPctRaw = Math.round(
    (currentWeeklySpentIdr / (budgetConfig.weeklyLimitIdr || 1)) * 100
  );
  const weeklyBarWidth = Math.min(100, weeklyPctRaw);
  const weeklyExceededBy = Math.max(
    0,
    currentWeeklySpentIdr - budgetConfig.weeklyLimitIdr
  );

  const incomeChartDatasets = useMemo(
    () => buildChartDatasetsFromTransactions(transactions, "Income"),
    [transactions]
  );
  const expenseChartDatasets = useMemo(
    () => buildChartDatasetsFromTransactions(transactions, "Expense"),
    [transactions]
  );

  const categoriesList = useMemo(() => {
    const set = new Set<string>([
      ...EXPENSE_CATEGORIES,
      ...INCOME_CATEGORIES,
    ]);
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set);
  }, [transactions]);

  // Daftar kategori wallet dinamis dari input manual user untuk filter tabel
  const walletCategoriesList = useMemo(() => {
    const set = new Set<string>();
    wallets.forEach((w) => {
      if (w.kind.trim()) set.add(w.kind.trim());
    });
    transactions.forEach((t) => {
      if (t.walletKind.trim()) set.add(t.walletKind.trim());
    });
    return Array.from(set);
  }, [wallets, transactions]);

  const filteredTransactions = useMemo(() => {
    const todayStr = getTodayIsoString();
    const todayDate = new Date(`${todayStr}T00:00:00`);
    const sevenDaysAgo = new Date(todayDate);
    sevenDaysAgo.setDate(todayDate.getDate() - 7);
    const thirtyDaysAgo = new Date(todayDate);
    thirtyDaysAgo.setDate(todayDate.getDate() - 30);

    return transactions.filter((tx) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchMerchant = tx.merchant.toLowerCase().includes(q);
        const matchCat = tx.category.toLowerCase().includes(q);
        const matchWallet = tx.walletName.toLowerCase().includes(q);
        const matchKind = tx.walletKind.toLowerCase().includes(q);
        const matchCode = tx.txCode.toLowerCase().includes(q);
        if (
          !matchMerchant &&
          !matchCat &&
          !matchWallet &&
          !matchKind &&
          !matchCode
        )
          return false;
      }

      if (periodFilter !== "all") {
        const txDate = new Date(`${tx.dateIso}T00:00:00`);
        if (periodFilter === "today" && tx.dateIso !== todayStr) {
          return false;
        }
        if (
          periodFilter === "7d" &&
          (txDate < sevenDaysAgo || txDate > todayDate)
        ) {
          return false;
        }
        if (
          periodFilter === "30d" &&
          (txDate < thirtyDaysAgo || txDate > todayDate)
        ) {
          return false;
        }
        if (
          periodFilter === "1y" &&
          !tx.dateIso.startsWith(String(todayDate.getFullYear()))
        ) {
          return false;
        }
      }

      if (typeFilter !== "all" && tx.type !== typeFilter) {
        return false;
      }

      if (categoryFilter !== "all" && tx.category !== categoryFilter) {
        return false;
      }

      if (walletFilter !== "all" && tx.walletKind !== walletFilter) {
        return false;
      }

      return true;
    });
  }, [
    transactions,
    searchQuery,
    periodFilter,
    typeFilter,
    categoryFilter,
    walletFilter,
  ]);

  const isHidden = storageLoaded ? hideDigits : false;

  const activeDropdownFilterCount =
    (periodFilter !== "all" ? 1 : 0) +
    (typeFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (walletFilter !== "all" ? 1 : 0);

  const hasActiveFilters =
    Boolean(searchQuery) || activeDropdownFilterCount > 0;

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-6 text-[var(--text-primary)]">
      {/* =====================================================================
          1. PAGE HEADER & PRIMARY CTA
         ===================================================================== */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[1.85rem] sm:text-[2rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
            Finance
          </h1>
          <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
            Know where you stand. Make every rupiah count.
          </p>
        </div>

        <button
          type="button"
          onClick={openRecordTransactionPopup}
          className="flex items-center gap-2 bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xs active:translate-y-px transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Record Transaction</span>
        </button>
      </div>

      {/* =====================================================================
          2. VIEW SWITCHER TABS (2 HALAMAN)
         ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-[var(--surface)] border border-[var(--border-surface)] rounded-xl p-1 text-xs font-medium text-[var(--text-secondary)] shadow-2xs">
          <button
            type="button"
            onClick={() => setViewMode("overview")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
              viewMode === "overview"
                ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] font-semibold shadow-2xs"
                : "hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Overview &amp; Wallets</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("analytics")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
              viewMode === "analytics"
                ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] font-semibold shadow-2xs"
                : "hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytics &amp; Transactions</span>
          </button>
        </div>

        <button
          type="button"
          onClick={toggleHideDigits}
          title={isHidden ? "Show digits" : "Hide digits"}
          aria-label={isHidden ? "Show digits" : "Hide digits"}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-2xs transition cursor-pointer"
        >
          {isHidden ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              <span>Digits Hidden</span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" />
              <span>Digits Visible</span>
            </>
          )}
        </button>
      </div>

      {/* =====================================================================
          HALAMAN 1: OVERVIEW & WALLETS
         ===================================================================== */}
      {viewMode === "overview" ? (
        <div className="flex flex-col gap-7 animate-in fade-in duration-150">
          {/* ROW 1: LEFT (Total Balance, Income, Expenses) & RIGHT (Daily & Weekly Budget) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-4">
              {/* Card 1: Total Balance */}
              <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-4 flex-1 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                      <Wallet className="w-4 h-4 text-[var(--icon-important)]" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        Total Balance
                      </p>
                      <p className="text-[0.65rem] text-[var(--text-muted)]">
                        Combined across all active wallets
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={toggleHideDigits}
                    className="p-2 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/70 hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                    title={isHidden ? "Show digits" : "Hide digits"}
                  >
                    {isHidden ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="my-1">
                  <p className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                    {formatRupiah(totalBalanceIdr, isHidden)}
                  </p>
                  <p className="text-[0.7rem] text-[var(--text-muted)] mt-1">
                    Deterministic balance · {wallets.length} active{" "}
                    {wallets.length === 1 ? "wallet" : "wallets"}
                  </p>
                </div>
              </div>

              {/* Bottom Row: Total Income & Total Expenses */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Total Income
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center">
                      <ArrowDownLeft className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                    </span>
                  </div>
                  <div>
                    <p className="text-lg sm:text-xl font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                      {formatRupiah(totalIncomeIdr, isHidden)}
                    </p>
                    <p className="text-[0.65rem] text-[var(--text-muted)] mt-1">
                      Recorded inflows
                    </p>
                  </div>
                </div>

                <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Total Expenses
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center">
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                    </span>
                  </div>
                  <div>
                    <p className="text-lg sm:text-xl font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                      {formatRupiah(totalExpensesIdr, isHidden)}
                    </p>
                    <p className="text-[0.65rem] text-[var(--text-muted)] mt-1">
                      Recorded outflows
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN (6 Cols): Daily Budget & Weekly Budget */}
            <div className="lg:col-span-6 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-6 sm:p-7 shadow-2xs flex flex-col justify-between gap-5 transition-colors">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Budget Guardrails
                  </h2>
                  <p className="text-[0.7rem] text-[var(--text-secondary)] mt-0.5">
                    Alert threshold at {budgetConfig.warnThresholdPct}% · Weekly
                    cycle Mon–Sun
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openBudgetSettingsModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/70 hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Set Limits</span>
                </button>
              </div>

              {/* Daily Budget Bar */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-[var(--text-primary)]">
                    Daily budget
                  </span>
                  <span className="text-[var(--text-secondary)] font-semibold tabular-nums">
                    {isHidden
                      ? "Rp •••••• / ••••••"
                      : `${formatRupiah(
                          currentDailySpentIdr,
                          false
                        )} / ${formatRupiah(
                          budgetConfig.dailyLimitIdr,
                          false,
                          false
                        )}`}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[var(--progress-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action-primary)] rounded-full transition-all duration-300"
                    style={{ width: `${dailyBarWidth}%` }}
                  />
                </div>
                {dailyExceededBy > 0 ? (
                  <p className="text-xs text-[var(--text-primary)] font-semibold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isHidden
                        ? "Daily limit exceeded"
                        : `Daily limit exceeded by ${formatRupiah(
                            dailyExceededBy,
                            false
                          )}`}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)] font-medium">
                    » Daily budget at {dailyPctRaw}%{" "}
                    {dailyPctRaw >= budgetConfig.warnThresholdPct
                      ? "threshold"
                      : "of daily limit"}
                  </p>
                )}
              </div>

              <div className="h-px w-full bg-[var(--border-surface)]" />

              {/* Weekly Budget Bar */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-[var(--text-primary)]">
                    Weekly budget
                  </span>
                  <span className="text-[var(--text-secondary)] font-semibold tabular-nums">
                    {isHidden
                      ? "Rp •••••• / ••••••"
                      : `${formatRupiah(
                          currentWeeklySpentIdr,
                          false
                        )} / ${formatRupiah(
                          budgetConfig.weeklyLimitIdr,
                          false,
                          false
                        )}`}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[var(--progress-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action-primary)] rounded-full transition-all duration-300"
                    style={{ width: `${weeklyBarWidth}%` }}
                  />
                </div>
                {weeklyExceededBy > 0 ? (
                  <p className="text-xs text-[var(--text-primary)] font-semibold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isHidden
                        ? "Weekly limit exceeded"
                        : `Weekly limit exceeded by ${formatRupiah(
                            weeklyExceededBy,
                            false
                          )}`}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)] font-medium">
                    » Weekly budget at {weeklyPctRaw}%{" "}
                    {weeklyPctRaw >= budgetConfig.warnThresholdPct
                      ? "threshold"
                      : "of weekly limit"}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* ROW 2: YOUR WALLETS */}
          <section className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)]">
                Your Wallets
              </h2>
              <button
                type="button"
                onClick={() => openAddWalletPopup()}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 font-semibold transition cursor-pointer"
              >
                <span>+ Add wallet</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {isLoadingData ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)]" />
                        <div className="space-y-1.5">
                          <div className="h-3.5 w-24 rounded-full bg-[var(--progress-track)]" />
                          <div className="h-2.5 w-16 rounded-full bg-[var(--bg-supporting)]" />
                        </div>
                      </div>
                      <div className="h-5 w-12 rounded-md bg-[var(--bg-supporting)]" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-6 w-32 rounded-lg bg-[var(--progress-track)]" />
                      <div className="h-2.5 w-24 rounded-full bg-[var(--bg-supporting)]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : wallets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-input)] bg-[var(--surface)] p-10 flex flex-col items-center justify-center text-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center">
                  <Wallet className="w-5 h-5 text-[var(--text-muted)]" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    No wallets added yet
                  </p>
                  <p className="text-xs text-[var(--text-muted)] mt-1 max-w-sm">
                    Create your first wallet with a custom category and icon to
                    start tracking your balance.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddWalletPopup()}
                  className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Wallet</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {wallets.map((wallet) => {
                  const Icon = getWalletIconComponent(wallet.iconKey);
                  const allocationPct =
                    totalBalanceIdr > 0
                      ? `${((wallet.balanceIdr / totalBalanceIdr) * 100).toFixed(
                          1
                        )}%`
                      : "0.0%";

                  return (
                    <div
                      key={wallet.id}
                      className="group rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4 shadow-2xs transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-[var(--icon-important)]" />
                          </div>
                          <div>
                            <span className="text-[0.62rem] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
                              {wallet.kind}
                            </span>
                            <p className="text-sm font-bold text-[var(--text-primary)]">
                              {wallet.name}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--border-surface)] text-[0.62rem] font-semibold text-[var(--text-secondary)] bg-[var(--bg-supporting)]">
                            <CheckCircle2 className="w-2.5 h-2.5 text-[var(--icon-important)]" />
                            Active
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteWallet(wallet.id)}
                            title="Delete wallet"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[var(--border-surface)] flex items-end justify-between">
                        <div>
                          <p className="text-lg font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                            {formatRupiah(wallet.balanceIdr, isHidden)}
                          </p>
                          <p className="text-[0.68rem] text-[var(--text-muted)] mt-0.5">
                            {wallet.accountDetail}
                          </p>
                        </div>
                        <span className="text-[0.68rem] font-bold text-[var(--text-secondary)] bg-[var(--bg-supporting)] border border-[var(--border-surface)] px-2 py-0.5 rounded-md tabular-nums">
                          {allocationPct}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* ===================================================================
           HALAMAN 2: ANALYTICS (INCOME & SPENDING CHARTS) & TRANSACTIONS TABLE
           =================================================================== */
        <div className="flex flex-col gap-7 animate-in fade-in duration-150">
          {/* ROW 1: DUAL ANALYTICS CHARTS */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <CashflowChartCard
              title="Income Trajectory"
              subtitle="Inflows & dividends across 7D, 30D, 6M, or 1Y"
              gradientId="pelitaIncomeArea"
              datasets={incomeChartDatasets}
              icon={TrendingUp}
              isHidden={isHidden}
            />

            <CashflowChartCard
              title="Spending Trajectory"
              subtitle="Total expenses across 7D, 30D, 6M, or 1Y"
              gradientId="pelitaExpenseArea"
              datasets={expenseChartDatasets}
              icon={TrendingDown}
              isHidden={isHidden}
            />
          </section>

          {/* ROW 2: TRANSACTIONS TABLE */}
          <section className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)]">
                  Transactions
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Showing {filteredTransactions.length} of {transactions.length}{" "}
                  recorded entries
                </p>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setPeriodFilter("all");
                    setTypeFilter("all");
                    setCategoryFilter("all");
                    setWalletFilter("all");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-surface)] px-3 py-1.5 rounded-xl transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>

            {/* Mobile Filter Bar (< md) */}
            <div className="md:hidden flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center gap-2 bg-[var(--surface)] border border-[var(--border-surface)] focus-within:border-[var(--text-primary)] rounded-xl px-3 h-10 shadow-2xs text-xs transition">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search merchant, category, wallet..."
                    className="w-full min-w-0 bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((prev) => !prev)}
                  aria-expanded={mobileFiltersOpen}
                  className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer shadow-2xs ${
                    mobileFiltersOpen || activeDropdownFilterCount > 0
                      ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                      : "bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-surface)] hover:bg-[var(--bg-supporting)]"
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Filters</span>
                  {activeDropdownFilterCount > 0 && (
                    <span
                      className={`min-w-[18px] h-[18px] px-1 rounded-full text-[0.62rem] font-bold flex items-center justify-center tabular-nums ${
                        mobileFiltersOpen || activeDropdownFilterCount > 0
                          ? "bg-[var(--action-primary-text)] text-[var(--action-primary)]"
                          : "bg-[var(--bg-supporting)] text-[var(--text-primary)]"
                      }`}
                    >
                      {activeDropdownFilterCount}
                    </span>
                  )}
                </button>
              </div>

              {mobileFiltersOpen && (
                <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] p-3 flex flex-col gap-2.5 shadow-2xs animate-in fade-in duration-150">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <select
                        aria-label="Filter by time period"
                        value={periodFilter}
                        onChange={(e) =>
                          setPeriodFilter(e.target.value as PeriodFilter)
                        }
                        className="w-full h-9 appearance-none bg-[var(--bg-supporting)] border border-[var(--border-surface)] pl-7 pr-6 rounded-lg text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] truncate"
                      >
                        <option value="all">All Periods</option>
                        <option value="today">Today</option>
                        <option value="7d">7 Days</option>
                        <option value="30d">30 Days</option>
                        <option value="1y">1 Year</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                    </div>

                    <div className="relative">
                      <Filter className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <select
                        aria-label="Filter by transaction type"
                        value={typeFilter}
                        onChange={(e) =>
                          setTypeFilter(e.target.value as TransactionType | "all")
                        }
                        className="w-full h-9 appearance-none bg-[var(--bg-supporting)] border border-[var(--border-surface)] pl-7 pr-6 rounded-lg text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] truncate"
                      >
                        <option value="all">All Types</option>
                        <option value="Expense">Expense</option>
                        <option value="Income">Income</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                    </div>

                    <div className="relative">
                      <Tag className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <select
                        aria-label="Filter by category"
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="w-full h-9 appearance-none bg-[var(--bg-supporting)] border border-[var(--border-surface)] pl-7 pr-6 rounded-lg text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] truncate"
                      >
                        <option value="all">All Categories</option>
                        {categoriesList.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                    </div>

                    <div className="relative">
                      <Wallet className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <select
                        aria-label="Filter by wallet category"
                        value={walletFilter}
                        onChange={(e) => setWalletFilter(e.target.value)}
                        className="w-full h-9 appearance-none bg-[var(--bg-supporting)] border border-[var(--border-surface)] pl-7 pr-6 rounded-lg text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] truncate"
                      >
                        <option value="all">All Wallets</option>
                        {walletCategoriesList.map((wKind) => (
                          <option key={wKind} value={wKind}>
                            {wKind}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {hasActiveFilters && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setPeriodFilter("all");
                          setTypeFilter("all");
                          setCategoryFilter("all");
                          setWalletFilter("all");
                        }}
                        className="text-[0.72rem] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-2 cursor-pointer"
                      >
                        Reset filters
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Filter Toolbar: Search Panjang + 4 Filter Kompak Seragam (Tablet & Desktop) */}
            <div className="hidden md:flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
              <div className="flex-1 flex items-center gap-2.5 bg-[var(--surface)] border border-[var(--border-surface)] focus-within:border-[var(--text-primary)] rounded-xl px-3.5 h-10 shadow-2xs text-xs transition min-w-0">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search merchant, #TX code, category, or wallet..."
                  className="w-full bg-transparent outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
                {/* 1. Period Filter */}
                <div className="relative w-full lg:w-[132px]">
                  <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <select
                    aria-label="Filter by time period"
                    value={periodFilter}
                    onChange={(e) =>
                      setPeriodFilter(e.target.value as PeriodFilter)
                    }
                    className="w-full h-10 appearance-none bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] pl-7 pr-6 rounded-xl text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] transition cursor-pointer shadow-2xs truncate"
                  >
                    <option value="all">All Periods</option>
                    <option value="today">Today</option>
                    <option value="7d">7 Days</option>
                    <option value="30d">30 Days</option>
                    <option value="1y">1 Year</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>

                {/* 2. Type Filter */}
                <div className="relative w-full lg:w-[132px]">
                  <Filter className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <select
                    aria-label="Filter by transaction type"
                    value={typeFilter}
                    onChange={(e) =>
                      setTypeFilter(e.target.value as TransactionType | "all")
                    }
                    className="w-full h-10 appearance-none bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] pl-7 pr-6 rounded-xl text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] transition cursor-pointer shadow-2xs truncate"
                  >
                    <option value="all">All Types</option>
                    <option value="Expense">Expense</option>
                    <option value="Income">Income</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>

                {/* 3. Category Filter */}
                <div className="relative w-full lg:w-[132px]">
                  <Tag className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full h-10 appearance-none bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] pl-7 pr-6 rounded-xl text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] transition cursor-pointer shadow-2xs truncate"
                  >
                    <option value="all">All Categories</option>
                    {categoriesList.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>

                {/* 4. Wallet Category Filter (Dinamis sesuai input manual user) */}
                <div className="relative w-full lg:w-[132px]">
                  <Wallet className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <select
                    aria-label="Filter by wallet category"
                    value={walletFilter}
                    onChange={(e) => setWalletFilter(e.target.value)}
                    className="w-full h-10 appearance-none bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] pl-7 pr-6 rounded-xl text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] transition cursor-pointer shadow-2xs truncate"
                  >
                    <option value="all">All Wallets</option>
                    {walletCategoriesList.map((wKind) => (
                      <option key={wKind} value={wKind}>
                        {wKind}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            {/* Transactions Table */}
            <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl overflow-visible shadow-2xs transition-colors">
              {/* Mobile Transaction Card List (< md) */}
              <div className="md:hidden flex flex-col divide-y divide-[var(--border-surface)]">
                {filteredTransactions.length > 0 ? (
                  filteredTransactions.map((tx) => {
                    const hasReceipt =
                      Boolean(tx.receiptImageUrl) ||
                      (tx.receiptItems && tx.receiptItems.length > 0);

                    return (
                      <div key={tx.id} className="p-4 flex flex-col">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2 min-w-0">
                            {tx.merchant}
                          </p>
                          <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                            {tx.type === "Expense" ? "− " : "+ "}
                            {formatRupiah(tx.amountIdr, isHidden, false)}
                          </span>
                        </div>

                        {tx.subtext && (
                          <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-1">
                            {tx.subtext}
                          </p>
                        )}

                        <div className="flex items-end justify-between gap-2 mt-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-[0.7rem] text-[var(--text-muted)] tabular-nums">
                              {tx.dateLabel}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--border-surface)] text-[0.62rem] font-semibold bg-[var(--bg-supporting)] text-[var(--text-primary)]">
                              {tx.type === "Income" ? (
                                <ArrowDownLeft className="w-2.5 h-2.5 text-[var(--icon-important)]" />
                              ) : (
                                <ArrowUpRight className="w-2.5 h-2.5 text-[var(--text-secondary)]" />
                              )}
                              {tx.type}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.62rem] font-medium text-[var(--text-secondary)]">
                              {tx.category}
                            </span>
                            <span className="text-[0.66rem] font-medium text-[var(--text-secondary)] truncate">
                              {tx.walletName}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {hasReceipt && (
                              <button
                                type="button"
                                onClick={() => setSelectedReceiptTx(tx)}
                                aria-label="View receipt"
                                className="h-8 px-2.5 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[var(--text-primary)] text-[0.68rem] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Paperclip className="w-3 h-3" />
                                <span>Receipt</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setTxToDelete(tx)}
                              aria-label="Delete transaction"
                              className="h-8 w-8 rounded-lg border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-10 px-4 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-1.5">
                    <p className="font-semibold text-[var(--text-primary)]">
                      No transactions recorded yet
                    </p>
                    <p className="text-[0.7rem]">
                      Tap &ldquo;Record Transaction&rdquo; to log an income or expense.
                    </p>
                  </div>
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Merchant / Description</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Wallet</th>
                      <th className="py-3 px-4 text-right">Amount (IDR)</th>
                      <th className="py-3 px-4 text-center">Receipt</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-surface)]">
                    {filteredTransactions.length > 0 ? (
                      filteredTransactions.map((tx) => {
                        const hasReceipt =
                          Boolean(tx.receiptImageUrl) ||
                          (tx.receiptItems && tx.receiptItems.length > 0);
                        const isMenuOpen = openActionRowId === tx.id;

                        return (
                          <tr
                            key={tx.id}
                            className="hover:bg-[var(--bg-supporting)]/60 transition-colors text-[0.76rem]"
                          >
                            <td className="py-3.5 px-4 text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                              {tx.dateLabel}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[var(--border-surface)] text-[0.65rem] font-semibold bg-[var(--bg-supporting)] text-[var(--text-primary)]">
                                {tx.type === "Income" ? (
                                  <ArrowDownLeft className="w-3 h-3 text-[var(--icon-important)]" />
                                ) : (
                                  <ArrowUpRight className="w-3 h-3 text-[var(--text-secondary)]" />
                                )}
                                {tx.type}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-[var(--text-primary)]">
                                {tx.merchant}
                              </p>
                              {tx.subtext && (
                                <p className="text-[0.68rem] text-[var(--text-muted)] mt-0.5">
                                  {tx.subtext}
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-[var(--text-secondary)] whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-md bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.68rem] font-medium">
                                {tx.category}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-[var(--text-secondary)] whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[0.62rem] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[var(--text-muted)]">
                                  {tx.walletKind}
                                </span>
                                <span className="font-medium text-[var(--text-primary)]">
                                  {tx.walletName}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[var(--text-primary)] text-right whitespace-nowrap tabular-nums">
                              {tx.type === "Expense" ? "− " : "+ "}
                              {formatRupiah(tx.amountIdr, isHidden, false)}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              {hasReceipt ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedReceiptTx(tx)}
                                  title="Click to view receipt"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] hover:border-[var(--text-primary)] text-[var(--text-primary)] text-[0.68rem] font-semibold transition cursor-pointer"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  <span>View</span>
                                </button>
                              ) : (
                                <span className="text-[var(--text-muted)] select-none">
                                  —
                                </span>
                              )}
                            </td>

                            {/* Tombol Titik Tiga dengan Popup Hapus Baris */}
                            <td className="py-3.5 px-4 text-right relative">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenActionRowId((prev) =>
                                    prev === tx.id ? null : tx.id
                                  );
                                }}
                                aria-label="Transaction actions"
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-supporting)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {isMenuOpen && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-4 mt-1 w-40 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] shadow-xl p-1 z-50 text-left animate-in fade-in zoom-in-95 duration-100"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionRowId(null);
                                      setTxToDelete(tx);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                                    <span>Delete Row</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-12 px-4 text-center text-xs text-[var(--text-muted)]"
                        >
                          <div className="flex flex-col items-center justify-center gap-2">
                            <p className="font-semibold text-[var(--text-primary)]">
                              No transactions recorded yet
                            </p>
                            <p className="text-[0.7rem] text-[var(--text-muted)]">
                              Click &ldquo;Record Transaction&rdquo; in the top
                              right to log an income or expense.
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: ADD WALLET POPUP (INPUT KATEGORI MANUAL + ICON TANPA LABEL)
         ===================================================================== */}
      {showAddWalletModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-wallet-modal-title"
          onClick={() => {
            setShowAddWalletModal(false);
            setWalletRedirectNotice(null);
          }}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-surface)]">
              <div>
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  CREATE NEW WALLET
                </p>
                <h3
                  id="add-wallet-modal-title"
                  className="text-base font-bold text-[var(--text-primary)] mt-0.5"
                >
                  Add Wallet
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddWalletModal(false);
                  setWalletRedirectNotice(null);
                }}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Peringatan ketika diarahkan otomatis dari klik Record Transaction */}
            {walletRedirectNotice && (
              <div className="rounded-xl border border-[var(--border-input)] bg-[var(--bg-supporting)] p-3 text-xs font-medium text-[var(--text-primary)] flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--icon-important)]" />
                <span>{walletRedirectNotice}</span>
              </div>
            )}

            {walletFormError && (
              <div className="rounded-xl border border-[var(--border-input)] bg-[var(--bg-supporting)] p-3 text-xs font-medium text-[var(--text-primary)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{walletFormError}</span>
              </div>
            )}

            <form
              onSubmit={handleAddWalletSubmit}
              className="flex flex-col gap-4"
            >
              {/* Input Manual Kategori Wallet */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="wallet-category-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Wallet Category
                </label>
                <input
                  id="wallet-category-input"
                  type="text"
                  value={walletKindInput}
                  onChange={(e) => setWalletKindInput(e.target.value)}
                  placeholder="e.g. Bank, Cash, E-Wallet, Stock, Crypto, Gold..."
                  required
                  className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3.5 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                />
              </div>

              {/* Wallet Name */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="wallet-name-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Wallet Name
                </label>
                <input
                  id="wallet-name-input"
                  type="text"
                  value={walletNameInput}
                  onChange={(e) => setWalletNameInput(e.target.value)}
                  placeholder="e.g. Bank BRI, GoPay, Cash Wallet, NVIDIA"
                  required
                  className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3.5 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                />
              </div>

              {/* Account / Asset Detail */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="wallet-detail-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Account / Asset Subtitle (Optional)
                </label>
                <input
                  id="wallet-detail-input"
                  type="text"
                  value={walletDetailInput}
                  onChange={(e) => setWalletDetailInput(e.target.value)}
                  placeholder="e.g. Payroll & Debit, Daily Physical Cash"
                  className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                />
              </div>

              {/* Initial Balance (IDR) */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="wallet-balance-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Initial Balance (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-xs font-bold text-[var(--text-muted)]">
                    Rp
                  </span>
                  <input
                    id="wallet-balance-input"
                    type="number"
                    min={0}
                    step="any"
                    value={walletBalanceInput}
                    onChange={(e) => setWalletBalanceInput(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent pl-9 pr-3 text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                  />
                </div>
              </div>

              {/* Icon Picker Grid (Hanya menampilkan icon tanpa teks label) */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Select Wallet Icon
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {WALLET_ICON_OPTIONS.map((opt) => {
                    const IconComp = opt.icon;
                    const isSelected = walletIconInput === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setWalletIconInput(opt.key)}
                        aria-label={opt.key}
                        className={`h-11 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                          isSelected
                            ? "border-[var(--text-primary)] bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-2xs"
                            : "border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-surface)]">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddWalletModal(false);
                    setWalletRedirectNotice(null);
                  }}
                  className="px-4 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingWallet}
                  className="px-4 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingWallet ? "Saving..." : "Create Wallet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: RECORD TRANSACTION POPUP (MANUAL INCOME & EXPENSE)
         ===================================================================== */}
      {showRecordTxModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-tx-modal-title"
          onClick={() => setShowRecordTxModal(false)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-surface)]">
              <div>
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  MANUAL WALLET ENTRY
                </p>
                <h3
                  id="record-tx-modal-title"
                  className="text-base font-bold text-[var(--text-primary)] mt-0.5"
                >
                  Record Transaction
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRecordTxModal(false)}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {txFormError && (
              <div className="rounded-xl border border-[var(--border-input)] bg-[var(--bg-supporting)] p-3 text-xs font-medium text-[var(--text-primary)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{txFormError}</span>
              </div>
            )}

            <form
              onSubmit={handleRecordTransactionSubmit}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Transaction Type
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)]">
                  <button
                    type="button"
                    onClick={() => {
                      setTxTypeInput("Expense");
                      setTxCategoryInput(EXPENSE_CATEGORIES[0]);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      txTypeInput === "Expense"
                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-2xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Expense (Outflow)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTxTypeInput("Income");
                      setTxCategoryInput(INCOME_CATEGORIES[0]);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      txTypeInput === "Income"
                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-2xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>Income (Inflow)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="tx-wallet-select"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Target Wallet
                  </label>
                  <div className="relative">
                    <select
                      id="tx-wallet-select"
                      value={txWalletIdInput}
                      onChange={(e) => setTxWalletIdInput(e.target.value)}
                      className="w-full h-10 appearance-none rounded-xl border border-[var(--border-input)] bg-[var(--surface)] pl-3.5 pr-8 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] cursor-pointer"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.kind} · {formatRupiah(w.balanceIdr, false)})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="tx-amount-input"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Amount (IDR)
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 text-xs font-bold text-[var(--text-muted)]">
                      Rp
                    </span>
                    <input
                      id="tx-amount-input"
                      type="number"
                      min={1}
                      step="any"
                      value={txAmountInput}
                      onChange={(e) => setTxAmountInput(e.target.value)}
                      placeholder="0"
                      required
                      className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent pl-9 pr-3 text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="tx-merchant-input"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Merchant / Title
                  </label>
                  <input
                    id="tx-merchant-input"
                    type="text"
                    value={txMerchantInput}
                    onChange={(e) => setTxMerchantInput(e.target.value)}
                    placeholder={
                      txTypeInput === "Expense"
                        ? "e.g. Nasi Goreng, Supermarket"
                        : "e.g. Monthly Salary, Dividend"
                    }
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3.5 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="tx-category-select"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Category
                  </label>
                  <div className="relative">
                    <select
                      id="tx-category-select"
                      value={txCategoryInput}
                      onChange={(e) => setTxCategoryInput(e.target.value)}
                      className="w-full h-10 appearance-none rounded-xl border border-[var(--border-input)] bg-[var(--surface)] pl-3.5 pr-8 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] cursor-pointer"
                    >
                      {(txTypeInput === "Expense"
                        ? EXPENSE_CATEGORIES
                        : INCOME_CATEGORIES
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="tx-date-input"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Date
                  </label>
                  <input
                    id="tx-date-input"
                    type="date"
                    value={txDateInput}
                    onChange={(e) => setTxDateInput(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="tx-time-input"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Time (WIB)
                  </label>
                  <input
                    id="tx-time-input"
                    type="time"
                    value={txTimeInput}
                    onChange={(e) => setTxTimeInput(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="tx-subtext-input"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Note (Optional)
                  </label>
                  <input
                    id="tx-subtext-input"
                    type="text"
                    value={txSubtextInput}
                    onChange={(e) => setTxSubtextInput(e.target.value)}
                    placeholder="Optional note"
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Attach Receipt Photo (Optional)
                </label>
                <input
                  ref={receiptFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleReceiptFileChange(e.target.files?.[0] || null)
                  }
                  className="hidden"
                />
                <div
                  onClick={() => receiptFileInputRef.current?.click()}
                  className="rounded-xl border border-dashed border-[var(--border-input)] bg-[var(--bg-supporting)]/40 hover:bg-[var(--bg-supporting)] p-3 flex items-center justify-between cursor-pointer transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UploadCloud className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <span className="text-xs text-[var(--text-secondary)] truncate">
                      {txReceiptFileName
                        ? `Attached: ${txReceiptFileName}`
                        : "Click to attach receipt image"}
                    </span>
                  </div>
                  {txReceiptImage && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTxReceiptImage(null);
                        setTxReceiptFileName(null);
                      }}
                      className="text-[0.68rem] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-surface)]">
                <button
                  type="button"
                  onClick={() => setShowRecordTxModal(false)}
                  className="px-4 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTx}
                  className="px-4 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingTx ? "Recording..." : "Save Transaction"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: KONFIRMASI HAPUS BARIS TRANSAKSI (DARI TITIK TIGA)
         ===================================================================== */}
      {txToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setTxToDelete(null)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center">
                <Trash2 className="w-4 h-4 text-[var(--icon-important)]" />
              </div>
              <button
                type="button"
                onClick={() => setTxToDelete(null)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Delete Transaction?
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                Are you sure you want to delete{" "}
                <strong className="text-[var(--text-primary)]">
                  {txToDelete.merchant}
                </strong>{" "}
                ({formatRupiah(txToDelete.amountIdr, false)})? The balance of{" "}
                <strong className="text-[var(--text-primary)]">
                  {txToDelete.walletName}
                </strong>{" "}
                will be automatically adjusted.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={isDeletingTx}
                onClick={() => setTxToDelete(null)}
                className="flex-1 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingTx}
                onClick={handleConfirmDeleteTransaction}
                className="flex-1 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
              >
                {isDeletingTx ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: MANUAL DAILY & WEEKLY BUDGET LIMIT SETTINGS
         ===================================================================== */}
      {showBudgetModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="budget-modal-title"
          onClick={() => setShowBudgetModal(false)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-surface)]">
              <div>
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  MANUAL BUDGET CONFIGURATION
                </p>
                <h3
                  id="budget-modal-title"
                  className="text-base font-bold text-[var(--text-primary)] mt-0.5"
                >
                  Set Daily &amp; Weekly Limits
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBudgetModal(false)}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveBudgetLimits}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="daily-limit-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Daily Budget Limit (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-xs font-bold text-[var(--text-muted)]">
                    Rp
                  </span>
                  <input
                    id="daily-limit-input"
                    type="number"
                    min={0}
                    step={1000}
                    value={draftDailyInput}
                    onChange={(e) => setDraftDailyInput(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent pl-9 pr-3 text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="weekly-limit-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Weekly Budget Limit · Mon–Sun (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-xs font-bold text-[var(--text-muted)]">
                    Rp
                  </span>
                  <input
                    id="weekly-limit-input"
                    type="number"
                    min={0}
                    step={1000}
                    value={draftWeeklyInput}
                    onChange={(e) => setDraftWeeklyInput(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent pl-9 pr-3 text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="warn-threshold-input"
                    className="font-semibold text-[var(--text-secondary)]"
                  >
                    Early Warning Threshold (%)
                  </label>
                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                    {draftThresholdInput}%
                  </span>
                </div>
                <input
                  id="warn-threshold-input"
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={draftThresholdInput}
                  onChange={(e) => setDraftThresholdInput(e.target.value)}
                  className="w-full accent-[var(--action-primary)] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-surface)]">
                <button
                  type="button"
                  onClick={() => {
                    setDraftDailyInput(
                      String(DEFAULT_BUDGET_CONFIG.dailyLimitIdr)
                    );
                    setDraftWeeklyInput(
                      String(DEFAULT_BUDGET_CONFIG.weeklyLimitIdr)
                    );
                    setDraftThresholdInput(
                      String(DEFAULT_BUDGET_CONFIG.warnThresholdPct)
                    );
                  }}
                  className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                >
                  Reset defaults
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBudgetModal(false)}
                    className="px-4 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingBudget}
                    className="px-4 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    {isSavingBudget ? "Saving..." : "Save Limits"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: RECEIPT IMAGE PREVIEW POPUP
         ===================================================================== */}
      {selectedReceiptTx && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedReceiptTx(null)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4 text-[var(--icon-important)]" />
                </div>
                <div>
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                    ATTACHED RECEIPT PREVIEW · {selectedReceiptTx.txCode}
                  </p>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {selectedReceiptTx.merchant}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceiptTx(null)}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedReceiptTx.receiptImageUrl && (
              <div className="rounded-xl overflow-hidden border border-[var(--border-surface)] bg-[var(--bg-supporting)] max-h-64 flex items-center justify-center">
                <img
                  src={selectedReceiptTx.receiptImageUrl}
                  alt={selectedReceiptTx.merchant}
                  className="w-full h-full object-contain max-h-64"
                />
              </div>
            )}

            <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] p-5 font-mono text-xs flex flex-col gap-3 shadow-inner">
              <div className="text-center border-b border-dashed border-[var(--border-input)] pb-3">
                <p className="text-sm font-black tracking-widest uppercase text-[var(--text-primary)]">
                  PELITA VERIFIED RECEIPT
                </p>
                <p className="text-[0.68rem] text-[var(--text-secondary)] mt-0.5">
                  {selectedReceiptTx.merchant}
                </p>
                <p className="text-[0.62rem] text-[var(--text-muted)] mt-0.5">
                  {selectedReceiptTx.dateLabel} · {selectedReceiptTx.timeWib}
                </p>
              </div>

              <div className="border-t border-dashed border-[var(--border-input)] pt-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-black text-[var(--text-primary)]">
                  <span>TOTAL ({selectedReceiptTx.type.toUpperCase()})</span>
                  <span className="tabular-nums">
                    {formatRupiah(selectedReceiptTx.amountIdr, false)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[0.65rem] text-[var(--text-secondary)]">
                  <span>Wallet / Method</span>
                  <span>
                    {selectedReceiptTx.walletName} (
                    {selectedReceiptTx.walletKind})
                  </span>
                </div>
                <div className="flex items-center justify-between text-[0.65rem] text-[var(--text-secondary)]">
                  <span>Category</span>
                  <span>{selectedReceiptTx.category}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setSelectedReceiptTx(null)}
                className="px-4 py-2 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
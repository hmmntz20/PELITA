// src/app/(app)/dashboard/page.tsx
"use client";

import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  Wallet,
  Apple,
  Flame,
  Check,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Eye,
  EyeOff,
  Plus,
} from "lucide-react";
import { financeApi, nutritionApi, scheduleApi } from "@/lib/api";

// ============================================================================
// TIPE DATA SINKRON DENGAN SCHEDULE, FINANCE, & NUTRITION
// ============================================================================
type PriorityLevel = "not_important" | "important" | "very_important";

interface ScheduleAgenda {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  priority: PriorityLevel;
  isCompleted: boolean;
}

interface WalletItem {
  id: string;
  kind: string;
  name: string;
  accountDetail: string;
  balanceIdr: number;
  iconKey: string;
}

interface TransactionItem {
  id: string;
  txCode: string;
  dateIso: string;
  dateLabel: string;
  timeWib: string;
  type: "Expense" | "Income";
  merchant: string;
  subtext: string | null;
  category: string;
  walletId: string;
  walletKind: string;
  walletName: string;
  amountIdr: number;
}

interface BudgetConfig {
  dailyLimitIdr: number;
  weeklyLimitIdr: number;
  warnThresholdPct: number;
}

type NutrientKey =
  | "protein"
  | "fat"
  | "calories"
  | "fiber"
  | "sugar"
  | "sodium"
  | "carbs"
  | "water";

interface BodyAndGoalsConfig {
  heightCm: number;
  weightKg: number;
  ageYears: number;
  targetWeightKg: number;
  goalMode: "Bulking" | "Maintenance" | "Cutting";
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
  targetFiberG: number;
  targetWaterMl: number;
  limitSugarG: number;
  limitSodiumMg: number;
}

interface NutritionLogEntry {
  id: string;
  logCode: string;
  dateIso: string;
  timeWib: string;
  mealTime: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  mealTitle: string;
  itemsSummary: string;
  proteinG: number;
  fatG: number;
  calories: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  carbsG: number;
  waterMl: number;
}

// Konfigurasi Dot Prioritas (Identik dengan schedule/page.tsx)
const PRIORITY_CONFIG: Record<
  PriorityLevel,
  {
    label: string;
    dotClass: string;
  }
> = {
  not_important: {
    label: "Not Important",
    dotClass: "bg-sky-800 dark:bg-sky-400",
  },
  important: {
    label: "Important",
    dotClass: "bg-amber-700 dark:bg-amber-500",
  },
  very_important: {
    label: "Very Important",
    dotClass: "bg-rose-800 dark:bg-rose-500",
  },
};

const COMPLETED_DOT_CLASS = "bg-zinc-400 dark:bg-zinc-500";

// Konfigurasi 8 Nutrisi (Identik dengan nutrition/page.tsx)
const NUTRIENT_META: Record<
  NutrientKey,
  {
    label: string;
    shortLabel: string;
    unit: string;
    kind: "minimum" | "maximum" | "energy";
    description: string;
  }
> = {
  protein: {
    label: "Protein",
    shortLabel: "Protein",
    unit: "g",
    kind: "minimum",
    description: "Muscle synthesis & recovery target",
  },
  fat: {
    label: "Dietary Fat",
    shortLabel: "Fat",
    unit: "g",
    kind: "energy",
    description: "Essential fatty acids & hormone balance",
  },
  calories: {
    label: "Calories",
    shortLabel: "Calories",
    unit: "kcal",
    kind: "energy",
    description: "Total daily energy intake",
  },
  fiber: {
    label: "Dietary Fiber",
    shortLabel: "Fiber",
    unit: "g",
    kind: "minimum",
    description: "Digestive health & satiety minimum",
  },
  sugar: {
    label: "Sugar",
    shortLabel: "Sugar",
    unit: "g",
    kind: "maximum",
    description: "Daily maximum added/free sugar limit",
  },
  sodium: {
    label: "Sodium",
    shortLabel: "Sodium",
    unit: "mg",
    kind: "maximum",
    description: "Daily maximum sodium intake limit",
  },
  carbs: {
    label: "Carbohydrates",
    shortLabel: "Carbs",
    unit: "g",
    kind: "energy",
    description: "Primary daily fuel & glycogen source",
  },
  water: {
    label: "Water Hydration",
    shortLabel: "Water",
    unit: "ml",
    kind: "minimum",
    description: "Daily fluid & hydration target",
  },
};

const NUTRIENT_ORDER: NutrientKey[] = [
  "protein",
  "fat",
  "calories",
  "fiber",
  "sugar",
  "sodium",
  "carbs",
  "water",
];

const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  dailyLimitIdr: 50000,
  weeklyLimitIdr: 350000,
  warnThresholdPct: 80,
};

const DEFAULT_NUTRITION_CONFIG: BodyAndGoalsConfig = {
  heightCm: 172,
  weightKg: 65,
  ageYears: 21,
  targetWeightKg: 68,
  goalMode: "Bulking",
  targetCalories: 2400,
  targetProteinG: 130,
  targetCarbsG: 280,
  targetFatG: 75,
  targetFiberG: 30,
  targetWaterMl: 2500,
  limitSugarG: 50,
  limitSodiumMg: 2000,
};

const HIDE_BALANCE_STORAGE_KEY = "pelita-finance-hide-balance";
const SETTINGS_STORAGE_KEY = "pelita-settings-v2";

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

function formatHeaderDate(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatShortDateLabel(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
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

function formatCompactRupiah(amount: number, hidden: boolean): string {
  if (hidden) return "Rp ••••";
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)}K`;
  }
  return `Rp ${amount}`;
}

function checkIsAgendaOverdue(
  agenda: ScheduleAgenda,
  nowDateIso: string,
  nowTimeHm: string
): boolean {
  if (agenda.isCompleted) return false;
  if (agenda.date < nowDateIso) return true;
  if (agenda.date === nowDateIso && agenda.time < nowTimeHm) return true;
  return false;
}

export default function DashboardPage() {
  // Waktu & Tanggal Real-time
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIsoString());
  const [nowTimeHm, setNowTimeHm] = useState<string>(() => getCurrentTimeHm());
  const [displayName, setDisplayName] = useState<string>("Hamam");

  // State Data dari Ketiga Modul Backend
  const [agendas, setAgendas] = useState<ScheduleAgenda[]>([]);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig>(
    DEFAULT_BUDGET_CONFIG
  );
  const [nutritionConfig, setNutritionConfig] = useState<BodyAndGoalsConfig>(
    DEFAULT_NUTRITION_CONFIG
  );
  const [extraWaterMl, setExtraWaterMl] = useState<number>(0);
  const [nutritionLogs, setNutritionLogs] = useState<NutritionLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatingAgendaId, setUpdatingAgendaId] = useState<string | null>(null);

  // State Sembunyikan Nominal Finance (Tersinkronisasi dengan finance/page.tsx)
  const [hideDigits, setHideDigits] = useState<boolean>(false);
  const [storageLoaded, setStorageLoaded] = useState<boolean>(false);

  // State Nutrisi yang Sedang Aktif di Donut Ring Kiri (Default: "protein")
  const [selectedOverviewMetric, setSelectedOverviewMetric] =
    useState<NutrientKey>("protein");

  // Ref & State untuk Horizontal Scroll Upcoming Schedule
  const scheduleScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDraggingScroll, setIsDraggingScroll] = useState(false);
  const dragStartXRef = useRef(0);
  const scrollStartLeftRef = useRef(0);

  // Load semua data dari API (silent = true agar tidak berkedip saat realtime refresh)
  const fetchDashboardData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [sData, fData, nData] = await Promise.all([
        scheduleApi.list<ScheduleAgenda>().catch(() => null),
        financeApi
          .get<WalletItem, TransactionItem, BudgetConfig>()
          .catch(() => null),
        nutritionApi.get<BodyAndGoalsConfig, NutritionLogEntry>().catch(() => null),
      ]);

      if (sData && Array.isArray(sData.agendas)) {
        setAgendas(sData.agendas);
      }

      if (fData) {
        if (Array.isArray(fData.wallets)) setWallets(fData.wallets);
        if (Array.isArray(fData.transactions))
          setTransactions(fData.transactions);
        if (fData.budgetConfig) setBudgetConfig(fData.budgetConfig);
      }

      if (nData) {
        if (nData.config) setNutritionConfig(nData.config);
        if (typeof nData.extraWaterMl === "number")
          setExtraWaterMl(nData.extraWaterMl);
        if (Array.isArray(nData.logs)) setNutritionLogs(nData.logs);
      }
    } catch (err) {
      console.error("Failed to load dashboard data:", err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const savedHide = localStorage.getItem(HIDE_BALANCE_STORAGE_KEY);
      if (savedHide === "true") setHideDigits(true);

      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings);
        if (parsed.displayName && String(parsed.displayName).trim()) {
          setDisplayName(String(parsed.displayName).trim());
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setStorageLoaded(true);
    }

    fetchDashboardData(false);

    const timer = setInterval(() => {
      setTodayIso(getTodayIsoString());
      setNowTimeHm(getCurrentTimeHm());
    }, 30000);

    return () => clearInterval(timer);
  }, [fetchDashboardData]);

  // REALTIME LISTENER: Perbarui semua seksi Dashboard secara instan saat AI mencatat data
  useEffect(() => {
    const handleRealtimeDashboardUpdate = () => {
      setTodayIso(getTodayIsoString());
      setNowTimeHm(getCurrentTimeHm());
      fetchDashboardData(true);
    };

    const handleSettingsSync = (e: Event) => {
      const customEvent = e as CustomEvent<{ displayName?: string }>;
      if (customEvent.detail?.displayName) {
        setDisplayName(String(customEvent.detail.displayName).trim());
      }
    };

    window.addEventListener(
      "pelita-data-updated",
      handleRealtimeDashboardUpdate
    );
    window.addEventListener(
      "pelita-nutrition-updated",
      handleRealtimeDashboardUpdate
    );
    window.addEventListener(
      "pelita-finance-updated",
      handleRealtimeDashboardUpdate
    );
    window.addEventListener(
      "pelita-schedule-updated",
      handleRealtimeDashboardUpdate
    );
    window.addEventListener("pelita-settings-updated", handleSettingsSync);
    window.addEventListener("storage", handleRealtimeDashboardUpdate);

    return () => {
      window.removeEventListener(
        "pelita-data-updated",
        handleRealtimeDashboardUpdate
      );
      window.removeEventListener(
        "pelita-nutrition-updated",
        handleRealtimeDashboardUpdate
      );
      window.removeEventListener(
        "pelita-finance-updated",
        handleRealtimeDashboardUpdate
      );
      window.removeEventListener(
        "pelita-schedule-updated",
        handleRealtimeDashboardUpdate
      );
      window.removeEventListener("pelita-settings-updated", handleSettingsSync);
      window.removeEventListener("storage", handleRealtimeDashboardUpdate);
    };
  }, [fetchDashboardData]);

  function toggleHideDigits() {
    setHideDigits((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_BALANCE_STORAGE_KEY, String(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  }

  // Handler: Tandai Agenda Selesai langsung dari Dashboard
  async function handleCompleteAgenda(agenda: ScheduleAgenda) {
    setUpdatingAgendaId(agenda.id);
    try {
      const data = await scheduleApi.update<ScheduleAgenda>({
        id: agenda.id,
        isCompleted: true,
      });
      if (Array.isArray(data.agendas)) setAgendas(data.agendas);
    } catch (err) {
      console.error("Error completing agenda:", err);
    } finally {
      setUpdatingAgendaId(null);
    }
  }

  // Handler: Tambah/Kurangi Air Minum langsung dari Dashboard
  async function handleAdjustExtraWater(deltaMl: number) {
    const nextWater = extraWaterMl + deltaMl;
    setExtraWaterMl(nextWater);
    try {
      await nutritionApi.updateExtraWater(nextWater);
    } catch (e) {
      console.error("Failed to update water:", e);
    }
  }

  // =========================================================================
  // 1. KALKULASI DATA SCHEDULE UNTUK DASHBOARD
  // =========================================================================
  // Hanya menampilkan agenda yang belum selesai (!isCompleted), diurutkan berdasarkan waktu
  const activeUpcomingAgendas = useMemo(() => {
    return agendas
      .filter((a) => !a.isCompleted)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [agendas]);

  const overdueCount = useMemo(() => {
    return activeUpcomingAgendas.filter((a) =>
      checkIsAgendaOverdue(a, todayIso, nowTimeHm)
    ).length;
  }, [activeUpcomingAgendas, todayIso, nowTimeHm]);

  // Strip 5 Hari untuk Kartu Visual Schedule (H-2, H-1, Hari Ini, H+1, H+2)
  const fiveDayStrip = useMemo(() => {
    const [y, m, d] = todayIso.split("-").map(Number);
    const baseDate = new Date(y, m - 1, d);
    const days: {
      dayLetter: string;
      dateNum: string;
      iso: string;
      active: boolean;
      agendasOnDay: ScheduleAgenda[];
    }[] = [];

    for (let offset = -2; offset <= 2; offset++) {
      const dt = new Date(baseDate);
      dt.setDate(baseDate.getDate() + offset);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(dt.getDate()).padStart(2, "0")}`;
      const dayLetter = dt
        .toLocaleDateString("en-US", { weekday: "short" })
        .slice(0, 1);
      const dateNum = String(dt.getDate()).padStart(2, "0");

      days.push({
        dayLetter,
        dateNum,
        iso,
        active: offset === 0,
        agendasOnDay: agendas.filter((a) => a.date === iso),
      });
    }
    return days;
  }, [todayIso, agendas]);

  // =========================================================================
  // 2. KALKULASI DATA FINANCE UNTUK DASHBOARD (TANPA REFUND)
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

  const { currentDailySpentIdr, currentWeeklySpentIdr, sevenDayBars } =
    useMemo(() => {
      const [y, m, d] = todayIso.split("-").map(Number);
      const todayDate = new Date(y, m - 1, d);
      const dayOfWeek = (todayDate.getDay() + 6) % 7; // Senin = 0 .. Minggu = 6
      const mondayDate = new Date(todayDate);
      mondayDate.setDate(todayDate.getDate() - dayOfWeek);
      const mondayStr = `${mondayDate.getFullYear()}-${String(
        mondayDate.getMonth() + 1
      ).padStart(2, "0")}-${String(mondayDate.getDate()).padStart(2, "0")}`;

      let daily = 0;
      let weekly = 0;

      transactions.forEach((tx) => {
        if (tx.type === "Expense") {
          if (tx.dateIso === todayIso) daily += tx.amountIdr;
          if (tx.dateIso >= mondayStr && tx.dateIso <= todayIso) {
            weekly += tx.amountIdr;
          }
        }
      });

      // 7-Bar Visual Illustration untuk Kartu Finance
      const rawBars: { label: string; amount: number; isToday: boolean }[] = [];
      for (let i = 6; i >= 0; i--) {
        const dt = new Date(todayDate);
        dt.setDate(todayDate.getDate() - i);
        const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
          2,
          "0"
        )}-${String(dt.getDate()).padStart(2, "0")}`;
        const spent = transactions
          .filter((t) => t.type === "Expense" && t.dateIso === iso)
          .reduce((acc, t) => acc + t.amountIdr, 0);
        rawBars.push({
          label: dt.toLocaleDateString("en-US", { weekday: "short" }),
          amount: spent,
          isToday: i === 0,
        });
      }

      const maxSpent = Math.max(...rawBars.map((b) => b.amount), 0);
      const fallbackHeights = [34, 52, 44, 68, 48, 84, 62];

      const bars = rawBars.map((b, idx) => ({
        label: b.label,
        heightPct:
          maxSpent > 0
            ? Math.max(18, Math.round((b.amount / maxSpent) * 95))
            : fallbackHeights[idx],
        highlight: maxSpent > 0 ? b.amount === maxSpent || b.isToday : b.isToday,
      }));

      return {
        currentDailySpentIdr: daily,
        currentWeeklySpentIdr: weekly,
        sevenDayBars: bars,
      };
    }, [transactions, todayIso]);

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

  // =========================================================================
  // 3. KALKULASI DATA NUTRITION UNTUK DASHBOARD (8 NUTRISI INTERAKTIF)
  // =========================================================================
  const todayNutritionLogs = useMemo(
    () => nutritionLogs.filter((l) => l.dateIso === todayIso),
    [nutritionLogs, todayIso]
  );

  const todayNutritionTotals = useMemo(() => {
    const base = todayNutritionLogs.reduce(
      (acc, item) => ({
        protein: acc.protein + item.proteinG,
        fat: acc.fat + item.fatG,
        calories: acc.calories + item.calories,
        fiber: acc.fiber + item.fiberG,
        sugar: acc.sugar + item.sugarG,
        sodium: acc.sodium + item.sodiumMg,
        carbs: acc.carbs + item.carbsG,
        water: acc.water + item.waterMl,
      }),
      {
        protein: 0,
        fat: 0,
        calories: 0,
        fiber: 0,
        sugar: 0,
        sodium: 0,
        carbs: 0,
        water: 0,
      }
    );
    return {
      ...base,
      water: Math.max(0, base.water + extraWaterMl),
    };
  }, [todayNutritionLogs, extraWaterMl]);

  const overviewMetricsMap = useMemo(() => {
    const targets: Record<NutrientKey, number> = {
      protein: nutritionConfig.targetProteinG,
      fat: nutritionConfig.targetFatG,
      calories: nutritionConfig.targetCalories,
      fiber: nutritionConfig.targetFiberG,
      sugar: nutritionConfig.limitSugarG,
      sodium: nutritionConfig.limitSodiumMg,
      carbs: nutritionConfig.targetCarbsG,
      water: nutritionConfig.targetWaterMl,
    };

    const result = {} as Record<
      NutrientKey,
      {
        key: NutrientKey;
        label: string;
        shortLabel: string;
        unit: string;
        current: number;
        target: number;
        pct: number;
        remaining: number;
        kind: "minimum" | "maximum" | "energy";
        description: string;
      }
    >;

    for (const k of NUTRIENT_ORDER) {
      const current = Math.round(todayNutritionTotals[k] * 10) / 10;
      const target = targets[k] || 1;
      const pct = Math.min(100, Math.round((current / target) * 100));
      const remaining = Math.max(0, Math.round((target - current) * 10) / 10);
      result[k] = {
        key: k,
        ...NUTRIENT_META[k],
        current,
        target,
        pct,
        remaining,
      };
    }
    return result;
  }, [nutritionConfig, todayNutritionTotals]);

  const activeRingMetric = overviewMetricsMap[selectedOverviewMetric];
  const ringCircumference = 251.2;
  const ringDashOffset =
    ringCircumference - (activeRingMetric.pct / 100) * ringCircumference;

  const topCardNutritionPct = overviewMetricsMap.protein.pct;
  const miniRingCircumference = 150.8;
  const miniRingOffset =
    miniRingCircumference -
    (topCardNutritionPct / 100) * miniRingCircumference;

  // =========================================================================
  // 4. SCROLL FADE DETECTOR UNTUK UPCOMING SCHEDULE
  // =========================================================================
  const updateScrollFadeState = useCallback(() => {
    const el = scheduleScrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateScrollFadeState();
    const el = scheduleScrollRef.current;
    if (!el) return;

    const resizeObserver = new ResizeObserver(() => {
      updateScrollFadeState();
    });
    resizeObserver.observe(el);

    return () => resizeObserver.disconnect();
  }, [updateScrollFadeState, activeUpcomingAgendas.length]);

  const scheduleMaskImage =
    canScrollLeft && canScrollRight
      ? "linear-gradient(to right, transparent 0%, black 64px, black calc(100% - 64px), transparent 100%)"
      : canScrollLeft
      ? "linear-gradient(to right, transparent 0%, black 64px, black 100%)"
      : canScrollRight
      ? "linear-gradient(to right, black 0%, black calc(100% - 64px), transparent 100%)"
      : "none";

  const isHidden = storageLoaded ? hideDigits : false;

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-7 text-[var(--text-primary)]">
      {/* =====================================================================
          1. TOP WELCOME HEADER & DYNAMIC STATUS PILL BAR
         ===================================================================== */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[1.9rem] sm:text-[2.1rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
              Hi, {displayName}!
            </h1>
            <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
              A bright start. A little more balance.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[0.75rem] text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-surface)] rounded-xl px-3.5 py-2 shadow-2xs">
            <Clock className="w-4 h-4 text-[var(--text-muted)]" />
            <span className="font-semibold">{formatHeaderDate(todayIso)}</span>
          </div>
        </div>

        {/* Dynamic Status Bar */}
        <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs text-[0.78rem]">
          {isLoading ? (
            <>
              <div className="flex items-center gap-2.5 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-[var(--progress-track)] shrink-0" />
                <div className="h-3.5 w-52 rounded-full bg-[var(--progress-track)]" />
              </div>
              <div className="flex items-center gap-3 animate-pulse">
                <div className="h-3.5 w-24 rounded-full bg-[var(--bg-supporting)]" />
                <div className="h-3.5 w-24 rounded-full bg-[var(--bg-supporting)]" />
                <div className="h-3.5 w-20 rounded-full bg-[var(--bg-supporting)]" />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-[var(--action-primary)] shrink-0" />
                <span className="text-[var(--text-primary)] font-medium">
                  {overdueCount > 0
                    ? `You have ${overdueCount} overdue ${
                        overdueCount === 1 ? "agenda" : "agendas"
                      } requiring attention.`
                    : "You're all set for today."}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3.5 text-[var(--text-secondary)]">
                <span>
                  <strong className="text-[var(--text-primary)] font-semibold">
                    {activeUpcomingAgendas.length} active{" "}
                    {activeUpcomingAgendas.length === 1 ? "agenda" : "agendas"}
                  </strong>
                </span>
                <span className="text-[var(--border-input)]">·</span>
                <span>
                  <strong className="text-[var(--text-primary)] font-semibold">
                    {topCardNutritionPct}%
                  </strong>{" "}
                  protein goal
                </span>
                <span className="text-[var(--border-input)]">·</span>
                <span>
                  <strong className="text-[var(--text-primary)] font-semibold">
                    {wallets.length} active{" "}
                    {wallets.length === 1 ? "wallet" : "wallets"}
                  </strong>
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* =====================================================================
          2. UPCOMING SCHEDULE (KONSISTEN DENGAN SCHEDULE/PAGE.TSX)
             - Hanya menampilkan yang belum selesai (!isCompleted)
             - Waktu pasti HH:mm WIB, Priority Dot, Overdue badge, & Checkbox Done
         ===================================================================== */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--text-muted)]" />
            <span>Upcoming schedule</span>
          </h2>
          <Link
            href="/schedule"
            className="text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 font-semibold transition"
          >
            <span>Open schedule</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {isLoading ? (
          <div className="flex gap-4 overflow-x-auto no-scrollbar py-1">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="min-w-[310px] max-w-[340px] shrink-0 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-4 flex items-start justify-between gap-3 shadow-2xs animate-pulse"
              >
                <div className="flex flex-col items-start shrink-0 pr-3.5 border-r border-[var(--border-surface)] space-y-2">
                  <div className="h-6 w-14 rounded-lg bg-[var(--progress-track)]" />
                  <div className="h-2.5 w-8 rounded-full bg-[var(--bg-supporting)]" />
                  <div className="h-2.5 w-12 rounded-full bg-[var(--bg-supporting)]" />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="h-3.5 w-36 rounded-full bg-[var(--progress-track)]" />
                  <div className="h-2.5 w-24 rounded-full bg-[var(--bg-supporting)]" />
                  <div className="h-4 w-16 rounded-full bg-[var(--bg-supporting)]" />
                </div>
                <div className="w-7 h-7 rounded-lg bg-[var(--bg-supporting)] shrink-0" />
              </div>
            ))}
          </div>
        ) : activeUpcomingAgendas.length > 0 ? (
          <div className="relative">
            <div
              ref={scheduleScrollRef}
              onScroll={updateScrollFadeState}
              onMouseDown={(e) => {
                const el = scheduleScrollRef.current;
                if (!el) return;
                setIsDraggingScroll(true);
                dragStartXRef.current = e.pageX - el.offsetLeft;
                scrollStartLeftRef.current = el.scrollLeft;
              }}
              onMouseLeave={() => setIsDraggingScroll(false)}
              onMouseUp={() => setIsDraggingScroll(false)}
              onMouseMove={(e) => {
                if (!isDraggingScroll || !scheduleScrollRef.current) return;
                e.preventDefault();
                const x = e.pageX - scheduleScrollRef.current.offsetLeft;
                const walk = (x - dragStartXRef.current) * 1.25;
                scheduleScrollRef.current.scrollLeft =
                  scrollStartLeftRef.current - walk;
              }}
              style={{
                maskImage: scheduleMaskImage,
                WebkitMaskImage: scheduleMaskImage,
              }}
              className={`flex gap-4 overflow-x-auto no-scrollbar py-1 select-none ${
                isDraggingScroll ? "cursor-grabbing" : "cursor-grab"
              }`}
            >
              {activeUpcomingAgendas.map((agenda) => {
                const pConfig = PRIORITY_CONFIG[agenda.priority];
                const isOverdue = checkIsAgendaOverdue(
                  agenda,
                  todayIso,
                  nowTimeHm
                );
                const isUpdating = updatingAgendaId === agenda.id;

                return (
                  <div
                    key={agenda.id}
                    className="min-w-[310px] max-w-[340px] shrink-0 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-4 flex items-start justify-between gap-3 shadow-2xs hover:border-[var(--border-input)] transition-all group"
                  >
                    {/* Left: Exact Time + WIB + Date */}
                    <div className="flex flex-col items-start shrink-0 pr-3.5 border-r border-[var(--border-surface)]">
                      <span className="text-[1.3rem] font-black text-[var(--text-primary)] leading-none tracking-tight tabular-nums">
                        {agenda.time}
                      </span>
                      <span className="text-[0.6rem] text-[var(--text-muted)] font-bold mt-1 tracking-wider uppercase">
                        WIB
                      </span>
                      <span className="text-[0.62rem] text-[var(--text-secondary)] font-semibold mt-1.5 px-1.5 py-0.5 rounded bg-[var(--bg-supporting)] border border-[var(--border-surface)]">
                        {agenda.date === todayIso
                          ? "Today"
                          : formatShortDateLabel(agenda.date)}
                      </span>
                    </div>

                    {/* Middle: Priority Dot Badge + Overdue Badge + Title & Description */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.62rem] font-semibold text-[var(--text-primary)]">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${pConfig.dotClass}`}
                          />
                          {pConfig.label}
                        </span>

                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.6rem] font-bold">
                            <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                            <span>Overdue</span>
                          </span>
                        )}
                      </div>

                      <p className="text-[0.84rem] font-bold text-[var(--text-primary)] truncate leading-tight">
                        {agenda.title}
                      </p>
                      <p className="text-[0.72rem] text-[var(--text-secondary)] truncate mt-1">
                        {agenda.description || "No additional description"}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--border-surface)] bg-[var(--surface)] p-7 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                No active agendas scheduled
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                All tasks are completed or you haven&apos;t added a new agenda
                yet.
              </p>
            </div>
            <Link
              href="/schedule"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Agenda</span>
            </Link>
          </div>
        )}
      </section>

      {/* =====================================================================
          3. FINANCE SNAPSHOT (KONSISTEN DENGAN FINANCE/PAGE.TSX TANPA REFUND)
             - Kiri (6 Cols): Total Balance + Total Income & Total Expenses
             - Kanan (6 Cols): Daily Budget & Weekly Budget Guardrails
         ===================================================================== */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[var(--text-muted)]" />
            <span>Finance snapshot</span>
          </h2>
          <Link
            href="/finance"
            className="text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 font-semibold transition"
          >
            <span>Open finance</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* LEFT COLUMN (6 Cols): Total Balance + Total Income & Total Expenses */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            {/* Total Balance Card */}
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
                  aria-label={isHidden ? "Show digits" : "Hide digits"}
                >
                  {isHidden ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              {isLoading ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-8 w-44 rounded-lg bg-[var(--progress-track)]" />
                  <div className="h-3 w-36 rounded-full bg-[var(--bg-supporting)]" />
                </div>
              ) : (
                <div>
                  <p className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                    {formatRupiah(totalBalanceIdr, isHidden)}
                  </p>
                  <p className="text-[0.7rem] text-[var(--text-muted)] mt-1">
                    Deterministic balance · {wallets.length} active{" "}
                    {wallets.length === 1 ? "wallet" : "wallets"}
                  </p>
                </div>
              )}
            </div>

            {/* Total Income & Total Expenses */}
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

          {/* RIGHT COLUMN (6 Cols): Budget Guardrails (Daily & Weekly Budget) */}
          <div className="lg:col-span-6 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-6 sm:p-7 shadow-2xs flex flex-col justify-between gap-5 transition-colors">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Budget Guardrails
                </h3>
                <p className="text-[0.7rem] text-[var(--text-secondary)] mt-0.5">
                  Alert threshold at {budgetConfig.warnThresholdPct}% · Weekly
                  cycle Mon–Sun
                </p>
              </div>
              <Link
                href="/finance"
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
              >
                Manage limits
              </Link>
            </div>

            {/* Daily Budget */}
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

            {/* Weekly Budget */}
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
        </div>
      </section>

      {/* =====================================================================
          4. TODAY'S NUTRITION (KONSISTEN DENGAN NUTRITION/PAGE.TSX)
             - 3 Kolom Interaktif: Ring Dinamis (Default: Protein) + 8 Nutrisi
         ===================================================================== */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Apple className="w-4 h-4 text-[var(--text-muted)]" />
              <span>Today&apos;s nutrition</span>
            </h2>
          </div>
          <Link
            href="/nutrition"
            className="text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 font-semibold transition"
          >
            <span>Open nutrition</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-6 shadow-2xs transition-colors">
          {isLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center animate-pulse">
              <div className="lg:col-span-4 flex flex-col items-center justify-center gap-3 lg:border-r border-[var(--border-surface)] lg:pr-6">
                <div className="h-5 w-32 rounded-full bg-[var(--bg-supporting)]" />
                <div className="w-36 h-36 rounded-full border-8 border-[var(--bg-supporting)]" />
                <div className="h-3 w-28 rounded-full bg-[var(--bg-supporting)]" />
              </div>
              <div className="lg:col-span-8 grid grid-cols-2 gap-3">
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <div
                    key={item}
                    className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 space-y-2"
                  >
                    <div className="h-3 w-20 rounded-full bg-[var(--progress-track)]" />
                    <div className="h-4 w-24 rounded-lg bg-[var(--progress-track)]" />
                    <div className="h-2 w-full rounded-full bg-[var(--bg-supporting)]" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
            {/* Kolom Kiri (4 Cols): Dynamic Donut Ring (Default: Protein) */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center text-center lg:border-r border-[var(--border-surface)] lg:pr-6">
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.62rem] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
                Active Metric · {activeRingMetric.shortLabel}
              </span>

              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg
                  className="w-full h-full -rotate-90"
                  viewBox="0 0 100 100"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="var(--progress-track)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="var(--action-primary)"
                    strokeWidth="9"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                    strokeLinecap="round"
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-3">
                  <span className="text-[1.8rem] font-black text-[var(--text-primary)] leading-none tabular-nums">
                    {activeRingMetric.current.toLocaleString("en-US")}
                  </span>
                  <span className="text-[0.68rem] text-[var(--text-muted)] font-semibold mt-1 tabular-nums">
                    / {activeRingMetric.target.toLocaleString("en-US")}{" "}
                    {activeRingMetric.unit}
                  </span>
                </div>
              </div>

              <p className="text-sm font-bold text-[var(--text-primary)] mt-3">
                {activeRingMetric.label} ({activeRingMetric.pct}%)
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {activeRingMetric.kind === "maximum"
                  ? `${activeRingMetric.remaining.toLocaleString("en-US")} ${
                      activeRingMetric.unit
                    } below daily max limit`
                  : `${activeRingMetric.remaining.toLocaleString("en-US")} ${
                      activeRingMetric.unit
                    } remaining to hit target`}
              </p>
              <p className="text-[0.68rem] text-[var(--text-muted)] mt-1">
                {activeRingMetric.description}
              </p>

              {selectedOverviewMetric === "water" && (
                <div className="flex items-center gap-2 mt-3 pt-2 border-t border-[var(--border-surface)]">
                  <button
                    type="button"
                    onClick={() => handleAdjustExtraWater(-250)}
                    className="px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                  >
                    −250 ml
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustExtraWater(250)}
                    className="px-2.5 py-1 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-xs font-bold transition cursor-pointer"
                  >
                    +250 ml Water
                  </button>
                </div>
              )}
            </div>

            {/* Kolom Tengah (4 Cols): Daily Minimum & Energy */}
            <div className="lg:col-span-4 flex flex-col gap-2.5 lg:px-1 lg:border-r border-[var(--border-surface)] lg:pr-6">
              <div className="flex items-center justify-between mb-0.5">
                <p className="text-[0.65rem] tracking-[0.16em] uppercase text-[var(--text-muted)] font-bold">
                  DAILY MINIMUM &amp; ENERGY
                </p>
                <span className="text-[0.6rem] text-[var(--text-muted)]">
                  Click to inspect
                </span>
              </div>

              {(
                ["protein", "calories", "fiber", "water"] as NutrientKey[]
              ).map((key) => {
                const item = overviewMetricsMap[key];
                const isSelected = selectedOverviewMetric === key;

                return (
                  <div
                    key={key}
                    onClick={() => setSelectedOverviewMetric(key)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedOverviewMetric(key);
                      }
                    }}
                    className={`rounded-xl border p-3 transition-all cursor-pointer select-none ${
                      isSelected
                        ? "border-[var(--text-primary)] bg-[var(--bg-supporting)] ring-1 ring-[var(--text-primary)] shadow-2xs"
                        : "border-[var(--border-surface)] bg-[var(--bg-supporting)]/35 hover:bg-[var(--bg-supporting)]/75 hover:border-[var(--border-input)]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isSelected
                              ? "bg-[var(--action-primary)]"
                              : "bg-[var(--border-input)]"
                          }`}
                        />
                        <span className="font-bold text-[var(--text-primary)]">
                          {item.shortLabel}
                        </span>
                        {isSelected && (
                          <span className="px-1.5 py-0.2 rounded bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.58rem] font-bold uppercase">
                            Selected
                          </span>
                        )}
                      </div>
                      <span className="text-[var(--text-secondary)] font-semibold tabular-nums">
                        {item.current.toLocaleString("en-US")} /{" "}
                        {item.target.toLocaleString("en-US")} {item.unit}
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--action-primary)] rounded-full transition-all duration-300"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Kolom Kanan (4 Cols): Macros & Maximum Limits */}
            <div className="lg:col-span-4 flex flex-col gap-2.5 lg:pl-1">
              <div className="flex items-center justify-between mb-0.5">
                <p className="text-[0.65rem] tracking-[0.16em] uppercase text-[var(--text-muted)] font-bold">
                  MACROS &amp; MAXIMUM LIMITS
                </p>
                <span className="text-[0.6rem] text-[var(--text-muted)]">
                  Click to inspect
                </span>
              </div>

              {(["carbs", "fat", "sugar", "sodium"] as NutrientKey[]).map(
                (key) => {
                  const item = overviewMetricsMap[key];
                  const isSelected = selectedOverviewMetric === key;

                  return (
                    <div
                      key={key}
                      onClick={() => setSelectedOverviewMetric(key)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedOverviewMetric(key);
                        }
                      }}
                      className={`rounded-xl border p-3 transition-all cursor-pointer select-none ${
                        isSelected
                          ? "border-[var(--text-primary)] bg-[var(--bg-supporting)] ring-1 ring-[var(--text-primary)] shadow-2xs"
                          : "border-[var(--border-surface)] bg-[var(--bg-supporting)]/35 hover:bg-[var(--bg-supporting)]/75 hover:border-[var(--border-input)]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isSelected
                                ? "bg-[var(--action-primary)]"
                                : "bg-[var(--border-input)]"
                            }`}
                          />
                          <span className="font-bold text-[var(--text-primary)]">
                            {item.shortLabel}
                          </span>
                          {item.kind === "maximum" && !isSelected && (
                            <span className="text-[0.58rem] text-[var(--text-muted)] uppercase font-semibold">
                              Max
                            </span>
                          )}
                          {isSelected && (
                            <span className="px-1.5 py-0.2 rounded bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.58rem] font-bold uppercase">
                              Selected
                            </span>
                          )}
                        </div>
                        <span className="text-[var(--text-secondary)] font-semibold tabular-nums">
                          {item.current.toLocaleString("en-US")} /{" "}
                          {item.target.toLocaleString("en-US")} {item.unit}
                        </span>
                      </div>

                      <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--action-primary)] rounded-full transition-all duration-300"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>
          )}
        </div>
      </section>
    </div>
  );
}
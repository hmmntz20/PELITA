// src/app/(app)/nutrition/page.tsx
"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Plus,
  Apple,
  Flame,
  User,
  Ruler,
  Scale,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
  LayoutGrid,
  BarChart3,
  TrendingUp,
  Activity,
  Camera,
  Download,
  FileText,
  X,
  Sparkles,
  MoreHorizontal,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { ApiError, nutritionApi } from "@/lib/api";
import { compressImageFile } from "@/lib/image-compress";

type NutritionViewMode = "overview" | "analytics";
type GoalMode = "Bulking" | "Maintenance" | "Cutting";
type MealTimeType = "Breakfast" | "Lunch" | "Dinner" | "Snack";
type ChartRange = "7d" | "30d" | "6m" | "1y";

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
  goalMode: GoalMode;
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
  /** YYYY-MM-DD */
  dateIso: string;
  timeWib: string;
  mealTime: MealTimeType;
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
  photoUrl: string;
  photoCaption: string;
}

interface DraftSubItem {
  id: string;
  name: string;
  portion: string;
}

interface ChartPoint {
  label: string;
  sublabel: string;
  value: number;
}

const DEFAULT_CONFIG: BodyAndGoalsConfig = {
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

function formatScheduleStyleDate(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatReadableFullDate(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function shiftIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, "0");
  const nd = String(dt.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

function getNutrientValueFromLog(
  log: NutritionLogEntry,
  key: NutrientKey
): number {
  switch (key) {
    case "protein":
      return log.proteinG;
    case "fat":
      return log.fatG;
    case "calories":
      return log.calories;
    case "fiber":
      return log.fiberG;
    case "sugar":
      return log.sugarG;
    case "sodium":
      return log.sodiumMg;
    case "carbs":
      return log.carbsG;
    case "water":
      return log.waterMl;
  }
}

// Membangun dataset grafik secara dinamis dari log makanan nyata di database
function buildDynamicNutrientChartData(
  logs: NutritionLogEntry[],
  nutrientKey: NutrientKey,
  range: ChartRange
): ChartPoint[] {
  const today = new Date();

  if (range === "7d") {
    const pts: ChartPoint[] = [];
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
      const sum = logs
        .filter((l) => l.dateIso === iso)
        .reduce(
          (acc, l) => acc + getNutrientValueFromLog(l, nutrientKey),
          0
        );
      pts.push({ label, sublabel, value: Math.round(sum) });
    }
    return pts;
  }

  if (range === "30d") {
    const pts: ChartPoint[] = [];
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

      const sum = logs
        .filter((l) => l.dateIso >= startStr && l.dateIso <= endStr)
        .reduce(
          (acc, l) => acc + getNutrientValueFromLog(l, nutrientKey),
          0
        );

      pts.push({
        label: `W${4 - w}`,
        sublabel: `${startDay.getDate()}–${endDay.getDate()} ${endDay.toLocaleDateString(
          "en-US",
          { month: "short" }
        )}`,
        value: Math.round(sum),
      });
    }
    return pts;
  }

  const monthCount = range === "6m" ? 6 : 12;
  const pts: ChartPoint[] = [];
  for (let m = monthCount - 1; m >= 0; m--) {
    const d = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}`;
    const sum = logs
      .filter((l) => l.dateIso.startsWith(ym))
      .reduce(
        (acc, l) => acc + getNutrientValueFromLog(l, nutrientKey),
        0
      );
    pts.push({
      label: d.toLocaleDateString("en-US", { month: "short" }),
      sublabel: d.toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      }),
      value: Math.round(sum),
    });
  }
  return pts;
}

export default function NutritionPage() {
  const [viewMode, setViewMode] = useState<NutritionViewMode>("overview");

  // Data Utama dari Database PostgreSQL
  const [config, setConfig] = useState<BodyAndGoalsConfig>(DEFAULT_CONFIG);
  const [extraWaterMl, setExtraWaterMl] = useState<number>(0);
  const [logs, setLogs] = useState<NutritionLogEntry[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);

  // State Pilihan Nutrisi Aktif di Kolom Kiri Overview (DEFAULT: "protein")
  const [selectedOverviewMetric, setSelectedOverviewMetric] =
    useState<NutrientKey>("protein");

  // State Grafik Tunggal di Halaman Analytics (DEFAULT: "protein")
  const [selectedChartNutrient, setSelectedChartNutrient] =
    useState<NutrientKey>("protein");
  const [chartRange, setChartRange] = useState<ChartRange>("7d");
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);

  // State Penanggalan Tabel Nutrisi Harian (Default: Hari Ini)
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIsoString());
  const [selectedTableDate, setSelectedTableDate] = useState<string>(() =>
    getTodayIsoString()
  );
  const dateInputRef = useRef<HTMLInputElement>(null);

  // State Modal 1: Edit Profile & Goals
  const [showGoalsModal, setShowGoalsModal] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] =
    useState<BodyAndGoalsConfig>(DEFAULT_CONFIG);
  const [isSavingGoals, setIsSavingGoals] = useState<boolean>(false);

  // State Modal 2: Manual Log Meal (Multi-Item) Popup
  const [showLogMealModal, setShowLogMealModal] = useState<boolean>(false);
  const [mealTimeInput, setMealTimeInput] = useState<MealTimeType>("Lunch");
  const [mealDateInput, setMealDateInput] = useState<string>(() =>
    getTodayIsoString()
  );
  const [mealClockInput, setMealClockInput] = useState<string>(() =>
    getCurrentTimeHm()
  );
  const [mealTitleInput, setMealTitleInput] = useState<string>("");
  const [subItems, setSubItems] = useState<DraftSubItem[]>([
    { id: "item-1", name: "", portion: "100g" },
  ]);
  const [proteinInput, setProteinInput] = useState<string>("");
  const [fatInput, setFatInput] = useState<string>("");
  const [caloriesInput, setCaloriesInput] = useState<string>("");
  const [fiberInput, setFiberInput] = useState<string>("");
  const [sugarInput, setSugarInput] = useState<string>("");
  const [sodiumInput, setSodiumInput] = useState<string>("");
  const [carbsInput, setCarbsInput] = useState<string>("");
  const [waterInput, setWaterInput] = useState<string>("250");
  const [mealPhotoDataUrl, setMealPhotoDataUrl] = useState<string | null>(null);
  const [mealPhotoFileName, setMealPhotoFileName] = useState<string | null>(
    null
  );
  const [mealFormError, setMealFormError] = useState<string | null>(null);
  const [isSubmittingMeal, setIsSubmittingMeal] = useState<boolean>(false);
  const mealPhotoInputRef = useRef<HTMLInputElement>(null);

  // State Modal 3: Popup Foto Makanan (Saat tombol Photo di tabel diklik)
  const [selectedPhotoMeal, setSelectedPhotoMeal] =
    useState<NutritionLogEntry | null>(null);
  const [imgError, setImgError] = useState<boolean>(false);

  // State Menu Titik Tiga & Modal Konfirmasi Hapus Baris Makanan
  const [openActionRowId, setOpenActionRowId] = useState<string | null>(null);
  const [mealToDelete, setMealToDelete] = useState<NutritionLogEntry | null>(
    null
  );
  const [isDeletingMeal, setIsDeletingMeal] = useState<boolean>(false);

  // Fetch data dari Backend API
  const fetchNutritionData = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingData(true);
    try {
      const data = await nutritionApi.get<BodyAndGoalsConfig, NutritionLogEntry>();
      if (data.config) setConfig(data.config);
      if (typeof data.extraWaterMl === "number")
        setExtraWaterMl(data.extraWaterMl);
      if (Array.isArray(data.logs)) setLogs(data.logs);
    } catch (err) {
      console.error("Failed to fetch nutrition data:", err);
    } finally {
      if (!silent) setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchNutritionData(false);
  }, [fetchNutritionData]);

  useEffect(() => {
    const handleRealtimeNutritionUpdate = () => {
      const currentToday = getTodayIsoString();
      setTodayIso(currentToday);
      setSelectedTableDate(currentToday); // Pastikan tabel menampilkan hari ini
      fetchNutritionData(true); // true = silent update tanpa kedip loading
    };

    window.addEventListener(
      "pelita-nutrition-updated",
      handleRealtimeNutritionUpdate
    );
    window.addEventListener(
      "pelita-data-updated",
      handleRealtimeNutritionUpdate
    );
    window.addEventListener("storage", handleRealtimeNutritionUpdate);

    return () => {
      window.removeEventListener(
        "pelita-nutrition-updated",
        handleRealtimeNutritionUpdate
      );
      window.removeEventListener(
        "pelita-data-updated",
        handleRealtimeNutritionUpdate
      );
      window.removeEventListener("storage", handleRealtimeNutritionUpdate);
    };
  }, [fetchNutritionData]);

  // Tutup modal / dropdown saat tekan Escape atau klik di luar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowGoalsModal(false);
        setShowLogMealModal(false);
        setSelectedPhotoMeal(null);
        setMealToDelete(null);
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

  // =========================================================================
  // HANDLER 1: TAMBAH / KURANGI EXTRA WATER (+250ml / -250ml)
  // =========================================================================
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
  // HANDLER 2: EDIT BODY METRICS & NUTRITION GOALS
  // =========================================================================
  function openEditGoalsModal() {
    setDraftConfig(config);
    setShowGoalsModal(true);
  }

  function handleAutoCalculateTargets() {
    const bmr =
      10 * draftConfig.weightKg +
      6.25 * draftConfig.heightCm -
      5 * draftConfig.ageYears +
      5;
    const tdee = Math.round(bmr * 1.45);
    const goalAdjustment =
      draftConfig.goalMode === "Bulking"
        ? 300
        : draftConfig.goalMode === "Cutting"
        ? -350
        : 0;
    const recCalories = Math.round((tdee + goalAdjustment) / 50) * 50;
    const recProtein = Math.round(draftConfig.weightKg * 2.0);
    const recFat = Math.round((recCalories * 0.27) / 9);
    const recCarbs = Math.max(
      100,
      Math.round((recCalories - recProtein * 4 - recFat * 9) / 4)
    );
    const recWater = Math.round((draftConfig.weightKg * 38) / 100) * 100;

    setDraftConfig((prev) => ({
      ...prev,
      targetCalories: recCalories,
      targetProteinG: recProtein,
      targetCarbsG: recCarbs,
      targetFatG: recFat,
      targetWaterMl: recWater,
    }));
  }

  async function handleSaveGoals(e: React.FormEvent) {
    e.preventDefault();
    setIsSavingGoals(true);
    try {
      const data = await nutritionApi.updateConfig<BodyAndGoalsConfig>(draftConfig);
      if (data.config) {
        setConfig(data.config);
      } else {
        setConfig(draftConfig);
      }
      setShowGoalsModal(false);
    } catch (err) {
      console.error("Failed to save nutrition goals:", err);
    } finally {
      setIsSavingGoals(false);
    }
  }

  // =========================================================================
  // HANDLER 3: OPEN & SUBMIT MANUAL LOG MEAL (MULTI-ITEM) POPUP
  // =========================================================================
  function openLogMealPopup() {
    setMealTimeInput("Lunch");
    setMealDateInput(selectedTableDate || todayIso);
    setMealClockInput(getCurrentTimeHm());
    setMealTitleInput("");
    setSubItems([{ id: `item-${Date.now()}`, name: "", portion: "150g" }]);
    setProteinInput("");
    setFatInput("");
    setCaloriesInput("");
    setFiberInput("");
    setSugarInput("");
    setSodiumInput("");
    setCarbsInput("");
    setWaterInput("250");
    setMealPhotoDataUrl(null);
    setMealPhotoFileName(null);
    setMealFormError(null);
    setShowLogMealModal(true);
  }

  function handleAddSubItemRow() {
    setSubItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: "",
        portion: "100g",
      },
    ]);
  }

  function handleRemoveSubItemRow(id: string) {
    setSubItems((prev) =>
      prev.length > 1 ? prev.filter((item) => item.id !== id) : prev
    );
  }

  function handleAutoCalcCaloriesFromMacros() {
    const p = Number(proteinInput) || 0;
    const c = Number(carbsInput) || 0;
    const f = Number(fatInput) || 0;
    const estKcal = Math.round(p * 4 + c * 4 + f * 9);
    setCaloriesInput(String(estKcal));
  }

  async function handleMealPhotoChange(file: File | null) {
    if (!file) return;
    const processed = await compressImageFile(file);
    setMealPhotoFileName(processed.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setMealPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(processed);
  }

  async function handleLogMealSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMealFormError(null);

    if (!mealTitleInput.trim()) {
      setMealFormError("Please enter a meal title.");
      return;
    }

    const validSubItems = subItems
      .map((s) => {
        const n = s.name.trim();
        const p = s.portion.trim();
        if (!n) return null;
        return p ? `${n} (${p})` : n;
      })
      .filter(Boolean);

    const summaryText =
      validSubItems.length > 0
        ? validSubItems.join(" · ")
        : mealTitleInput.trim();

    const pVal = Math.max(0, Number(proteinInput) || 0);
    const fVal = Math.max(0, Number(fatInput) || 0);
    const cVal = Math.max(0, Number(carbsInput) || 0);
    const calVal =
      Number(caloriesInput) > 0
        ? Math.round(Number(caloriesInput))
        : Math.round(pVal * 4 + cVal * 4 + fVal * 9);

    setIsSubmittingMeal(true);
    try {
      const data = await nutritionApi.createMealLog<NutritionLogEntry>({
        mealTime: mealTimeInput,
        dateIso: mealDateInput || todayIso,
        timeWib: `${mealClockInput || "12:30"} WIB`,
        mealTitle: mealTitleInput.trim(),
        itemsSummary: summaryText,
        proteinG: pVal,
        fatG: fVal,
        calories: calVal,
        fiberG: Math.max(0, Number(fiberInput) || 0),
        sugarG: Math.max(0, Number(sugarInput) || 0),
        sodiumMg: Math.max(0, Math.round(Number(sodiumInput) || 0)),
        carbsG: cVal,
        waterMl: Math.max(0, Math.round(Number(waterInput) || 0)),
        photoUrl: mealPhotoDataUrl,
        photoCaption: `Logged manually · ${summaryText}`,
      });

      if (Array.isArray(data.logs)) setLogs(data.logs);
      if (mealDateInput) setSelectedTableDate(mealDateInput);
      setShowLogMealModal(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setMealFormError(err.message || "Failed to log meal.");
      } else {
        console.error("Failed to log meal:", err);
        setMealFormError("Network error while saving meal log.");
      }
    } finally {
      setIsSubmittingMeal(false);
    }
  }

  // =========================================================================
  // HANDLER 4: DELETE MEAL LOG ROW
  // =========================================================================
  async function handleConfirmDeleteMeal() {
    if (!mealToDelete) return;
    setIsDeletingMeal(true);
    try {
      const data = await nutritionApi.deleteMealLog<NutritionLogEntry>(
        mealToDelete.id
      );
      if (Array.isArray(data.logs)) setLogs(data.logs);
      setMealToDelete(null);
    } catch (err) {
      console.error("Failed to delete meal log:", err);
    } finally {
      setIsDeletingMeal(false);
    }
  }

  // Kalkulasi BMI
  const bmiStats = useMemo(() => {
    const heightM = config.heightCm / 100;
    if (heightM <= 0) return { value: "0.0", status: "Normal" };
    const bmi = config.weightKg / (heightM * heightM);
    let status = "Normal";
    if (bmi < 18.5) status = "Underweight";
    else if (bmi >= 25 && bmi < 30) status = "Overweight";
    else if (bmi >= 30) status = "Obese";
    return { value: bmi.toFixed(1), status };
  }, [config.heightCm, config.weightKg]);

  // Filter Log Berdasarkan Tanggal yang Dipilih di Tabel
  const logsForSelectedDate = useMemo(
    () => logs.filter((log) => log.dateIso === selectedTableDate),
    [logs, selectedTableDate]
  );

  // Log Hari Ini untuk Overview
  const todayLogs = useMemo(
    () => logs.filter((log) => log.dateIso === todayIso),
    [logs, todayIso]
  );

  const todayTotals = useMemo(() => {
    const base = todayLogs.reduce(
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
  }, [todayLogs, extraWaterMl]);

  const tableDayTotals = useMemo(() => {
    return logsForSelectedDate.reduce(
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
  }, [logsForSelectedDate]);

  // Pemetaan Nilai Saat Ini vs Target/Limit untuk ke-8 Nutrisi di Overview
  const overviewMetricsMap = useMemo(() => {
    const targets: Record<NutrientKey, number> = {
      protein: config.targetProteinG,
      fat: config.targetFatG,
      calories: config.targetCalories,
      fiber: config.targetFiberG,
      sugar: config.limitSugarG,
      sodium: config.limitSodiumMg,
      carbs: config.targetCarbsG,
      water: config.targetWaterMl,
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
      const current = Math.round(todayTotals[k] * 10) / 10;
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
  }, [config, todayTotals]);

  const activeRingMetric = overviewMetricsMap[selectedOverviewMetric];
  const ringCircumference = 251.2;
  const ringDashOffset =
    ringCircumference - (activeRingMetric.pct / 100) * ringCircumference;

  // Perhitungan Grafik Tunggal Dinamis di Tab 2 (Analytics)
  const activeChartData = useMemo(
    () =>
      buildDynamicNutrientChartData(logs, selectedChartNutrient, chartRange),
    [logs, selectedChartNutrient, chartRange]
  );
  const activeChartMeta = overviewMetricsMap[selectedChartNutrient];

  const chartStats = useMemo(() => {
    const values = activeChartData.map((d) => d.value);
    const targetVal = activeChartMeta.target;
    const maxVal = Math.max(...values, targetVal, 1);
    const minVal = 0;
    const total = values.reduce((a, b) => a + b, 0);
    const avg = Math.round(total / (values.length || 1));

    const width = 920;
    const height = 210;
    const padX = 32;
    const padTop = 22;
    const padBottom = 32;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const coords = activeChartData.map((pt, i) => {
      const x =
        activeChartData.length === 1
          ? width / 2
          : padX + (i / (activeChartData.length - 1)) * usableW;
      const ratio = (pt.value - minVal) / (maxVal - minVal || 1);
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

    const targetRatio = Math.min(1, Math.max(0, targetVal / (maxVal || 1)));
    const targetY = padTop + usableH - targetRatio * usableH;

    return {
      width,
      height,
      baselineY,
      targetY,
      total,
      avg,
      coords,
      linePath,
      areaPath,
    };
  }, [activeChartData, activeChartMeta.target]);

  const activeChartPoint =
    hoveredPointIdx !== null && chartStats.coords[hoveredPointIdx]
      ? chartStats.coords[hoveredPointIdx]
      : chartStats.coords[chartStats.coords.length - 1];

  // =========================================================================
  // FUNGSI EXPORT KE CSV RAPI
  // =========================================================================
  function handleExportCsv() {
    const readableDate = formatScheduleStyleDate(selectedTableDate);
    const rows: string[][] = [
      ["PELITA — DAILY NUTRITION REPORT"],
      ["Date", readableDate],
      [
        "Body Profile",
        `Height: ${config.heightCm} cm | Weight: ${config.weightKg} kg | Age: ${config.ageYears} yrs | BMI: ${bmiStats.value} (${bmiStats.status}) | Goal: ${config.goalMode} (${config.targetWeightKg} kg)`,
      ],
      [],
      [
        "Meal",
        "Food / Meal Items",
        "Protein (g)",
        "Fat (g)",
        "Calories (kcal)",
        "Fiber (g)",
        "Sugar (g)",
        "Sodium (mg)",
        "Carbs (g)",
        "Water (ml)",
      ],
    ];

    logsForSelectedDate.forEach((log) => {
      rows.push([
        log.mealTime,
        `${log.mealTitle} (${log.itemsSummary})`,
        String(log.proteinG),
        String(log.fatG),
        String(log.calories),
        String(log.fiberG),
        String(log.sugarG),
        String(log.sodiumMg),
        String(log.carbsG),
        String(log.waterMl),
      ]);
    });

    rows.push([]);
    rows.push([
      "DAILY TOTAL",
      `${logsForSelectedDate.length} Meals Recorded`,
      String(tableDayTotals.protein),
      String(tableDayTotals.fat),
      String(tableDayTotals.calories),
      String(tableDayTotals.fiber),
      String(tableDayTotals.sugar),
      String(tableDayTotals.sodium),
      String(tableDayTotals.carbs),
      String(tableDayTotals.water),
    ]);
    rows.push([
      "DAILY TARGET / LIMIT",
      `Goal Mode: ${config.goalMode}`,
      String(config.targetProteinG),
      String(config.targetFatG),
      String(config.targetCalories),
      String(config.targetFiberG),
      String(config.limitSugarG),
      String(config.limitSodiumMg),
      String(config.targetCarbsG),
      String(config.targetWaterMl),
    ]);

    const csvContent =
      "\uFEFF" +
      rows
        .map((r) =>
          r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `PELITA_Nutrition_${selectedTableDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // =========================================================================
  // FUNGSI EXPORT KE PDF RAPI (PRINT-READY REPORT)
  // =========================================================================
  function handleExportPdf() {
    const readableDate = formatScheduleStyleDate(selectedTableDate);
    const printWindow = window.open("", "_blank", "width=960,height=720");
    if (!printWindow) return;

    const rowsHtml =
      logsForSelectedDate.length > 0
        ? logsForSelectedDate
            .map(
              (log) => `
          <tr>
            <td><strong>${log.mealTime}</strong><br/><span style="color:#626269;font-size:10px;">${log.timeWib}</span></td>
            <td><strong>${log.mealTitle}</strong><br/><span style="color:#626269;font-size:10px;">${log.itemsSummary}</span></td>
            <td style="text-align:right;font-weight:700;">${log.proteinG} g</td>
            <td style="text-align:right;">${log.fatG} g</td>
            <td style="text-align:right;font-weight:700;">${log.calories} kcal</td>
            <td style="text-align:right;">${log.fiberG} g</td>
            <td style="text-align:right;">${log.sugarG} g</td>
            <td style="text-align:right;">${log.sodiumMg} mg</td>
            <td style="text-align:right;">${log.carbsG} g</td>
            <td style="text-align:right;">${log.waterMl} ml</td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="10" style="text-align:center;padding:20px;color:#71717A;">No meal logs recorded on ${readableDate}</td></tr>`;

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>PELITA Nutrition Report — ${readableDate}</title>
          <style>
            * { box-sizing: border-box; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
            body { margin: 0; padding: 32px; color: #18181B; background: #FFFFFF; }
            .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #18181B; padding-bottom: 16px; margin-bottom: 20px; }
            .brand { font-size: 20px; font-weight: 900; letter-spacing: 0.25em; }
            .subtitle { font-size: 11px; color: #626269; margin-top: 4px; }
            .meta-box { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 22px; }
            .meta-card { border: 1px solid #E5E5E7; border-radius: 10px; padding: 10px 12px; background: #F6F6F7; }
            .meta-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.12em; color: #71717A; font-weight: 700; }
            .meta-val { font-size: 14px; font-weight: 800; margin-top: 3px; color: #18181B; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th { background: #18181B; color: #FFFFFF; text-align: left; padding: 9px 10px; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.08em; }
            td { padding: 9px 10px; border-bottom: 1px solid #E5E5E7; vertical-align: top; }
            tfoot td { background: #F6F6F7; font-weight: 800; border-top: 2px solid #18181B; }
            .footer { margin-top: 24px; font-size: 10px; color: #71717A; display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="brand">PELITA</div>
              <div class="subtitle">Personal Life Assistant · Daily Nutrition &amp; Macro Report</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:13px;font-weight:800;">${readableDate}</div>
              <div class="subtitle">Goal Mode: ${config.goalMode}</div>
            </div>
          </div>

          <div class="meta-box">
            <div class="meta-card"><div class="meta-label">Height</div><div class="meta-val">${config.heightCm} cm</div></div>
            <div class="meta-card"><div class="meta-label">Weight</div><div class="meta-val">${config.weightKg} kg</div></div>
            <div class="meta-card"><div class="meta-label">Age</div><div class="meta-val">${config.ageYears} yrs</div></div>
            <div class="meta-card"><div class="meta-label">Target Weight</div><div class="meta-val">${config.targetWeightKg} kg</div></div>
            <div class="meta-card"><div class="meta-label">BMI Score</div><div class="meta-val">${bmiStats.value} (${bmiStats.status})</div></div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Meal</th>
                <th>Food / Meal Items</th>
                <th style="text-align:right;">Protein</th>
                <th style="text-align:right;">Fat</th>
                <th style="text-align:right;">Calories</th>
                <th style="text-align:right;">Fiber</th>
                <th style="text-align:right;">Sugar</th>
                <th style="text-align:right;">Sodium</th>
                <th style="text-align:right;">Carbs</th>
                <th style="text-align:right;">Water</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2">DAILY TOTAL (${logsForSelectedDate.length} Meals)</td>
                <td style="text-align:right;">${tableDayTotals.protein} / ${config.targetProteinG} g</td>
                <td style="text-align:right;">${tableDayTotals.fat} / ${config.targetFatG} g</td>
                <td style="text-align:right;">${tableDayTotals.calories} / ${config.targetCalories} kcal</td>
                <td style="text-align:right;">${tableDayTotals.fiber} / ${config.targetFiberG} g</td>
                <td style="text-align:right;">${tableDayTotals.sugar} / ${config.limitSugarG} g</td>
                <td style="text-align:right;">${tableDayTotals.sodium} / ${config.limitSodiumMg} mg</td>
                <td style="text-align:right;">${tableDayTotals.carbs} / ${config.targetCarbsG} g</td>
                <td style="text-align:right;">${tableDayTotals.water} / ${config.targetWaterMl} ml</td>
              </tr>
            </tfoot>
          </table>

          <div class="footer">
            <span>Generated by PELITA Workspace</span>
            <span>Timezone: Asia/Jakarta (WIB)</span>
          </div>
          <script>
            window.onload = function() { window.print(); };
          </script>
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  }

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-6 text-[var(--text-primary)]">
      {/* =====================================================================
          1. PAGE HEADER & PRIMARY CTA (+ LOG MEAL MULTI-ITEM)
         ===================================================================== */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[1.85rem] sm:text-[2rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
            Nutrition Tracking
          </h1>
          <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
            A balanced view of your body metrics, daily targets, and meal logs.
          </p>
        </div>

        <button
          type="button"
          onClick={openLogMealPopup}
          className="flex items-center gap-2 bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xs active:translate-y-px transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Log Meal (Multi-Item)</span>
        </button>
      </div>

      {/* =====================================================================
          2. VIEW SWITCHER TABS & EDIT GOALS BUTTON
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
            <span>Overview &amp; Daily Targets</span>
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
            <span>Analytics &amp; Nutrition Table</span>
          </button>
        </div>

        <button
          type="button"
          onClick={openEditGoalsModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] shadow-2xs transition cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Edit Profile &amp; Goals</span>
        </button>
      </div>

      {/* =====================================================================
          HALAMAN 1: OVERVIEW & DAILY TARGETS (INTERACTIVE 3-COLUMN CARD)
         ===================================================================== */}
      {isLoadingData ? (
        <div className="flex flex-col gap-6 animate-pulse">
          <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-supporting)] shrink-0" />
              <div className="space-y-2">
                <div className="h-4 w-48 rounded-full bg-[var(--progress-track)]" />
                <div className="h-3 w-32 rounded-full bg-[var(--bg-supporting)]" />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 p-3.5 space-y-2"
                >
                  <div className="h-2.5 w-16 rounded-full bg-[var(--progress-track)]" />
                  <div className="h-5 w-20 rounded-lg bg-[var(--progress-track)]" />
                </div>
              ))}
            </div>
          </div>
          <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-4 flex flex-col items-center gap-3">
              <div className="w-40 h-40 rounded-full border-8 border-[var(--bg-supporting)]" />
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
        </div>
      ) : viewMode === "overview" ? (
        <div className="flex flex-col gap-6 animate-in fade-in duration-150">
          {/* SECTION 1: PERSONAL BODY PROFILE (HEIGHT, WEIGHT, AGE, TARGET, BMI) */}
          <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-5 transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-[var(--text-primary)]">
                      Personal Body Profile &amp; Active Goal
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.65rem] font-bold text-[var(--text-primary)]">
                      <CheckCircle2 className="w-3 h-3 text-[var(--icon-important)]" />
                      Goal: {config.goalMode}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Your physical metrics determine your recommended daily
                    energy and macro targets
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wider">
                    Height
                  </span>
                  <Ruler className="w-3.5 h-3.5" />
                </div>
                <p className="text-lg font-black text-[var(--text-primary)] tabular-nums mt-1">
                  {config.heightCm}{" "}
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    cm
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wider">
                    Weight
                  </span>
                  <Scale className="w-3.5 h-3.5" />
                </div>
                <p className="text-lg font-black text-[var(--text-primary)] tabular-nums mt-1">
                  {config.weightKg}{" "}
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    kg
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wider">
                    Age
                  </span>
                  <User className="w-3.5 h-3.5" />
                </div>
                <p className="text-lg font-black text-[var(--text-primary)] tabular-nums mt-1">
                  {config.ageYears}{" "}
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    yrs
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wider">
                    Target Weight
                  </span>
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
                <p className="text-lg font-black text-[var(--text-primary)] tabular-nums mt-1">
                  {config.targetWeightKg}{" "}
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    kg
                  </span>
                </p>
              </div>

              <div className="col-span-2 sm:col-span-1 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wider">
                    BMI Score
                  </span>
                  <Activity className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <p className="text-lg font-black text-[var(--text-primary)] tabular-nums">
                    {bmiStats.value}
                  </p>
                  <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                    ({bmiStats.status})
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 2: UNIFIED 3-SECTION DAILY OVERVIEW (DEFAULT: PROTEIN SELECTED) */}
          <section className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[var(--text-muted)]" />
                  <span>Daily Overview &amp; Interactive Targets</span>
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Click any nutrient card on the right to inspect it in the main
                  ring chart
                </p>
              </div>
              <span className="text-xs text-[var(--text-secondary)] font-medium">
                {formatReadableFullDate(todayIso)}
              </span>
            </div>

            <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-6 shadow-2xs transition-colors">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                {/* SECTION KIRI (4 COLS): DYNAMIC DONUT RING */}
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
                      ? `${activeRingMetric.remaining.toLocaleString(
                          "en-US"
                        )} ${activeRingMetric.unit} below daily max limit`
                      : `${activeRingMetric.remaining.toLocaleString(
                          "en-US"
                        )} ${activeRingMetric.unit} remaining to hit target`}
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

                {/* SECTION TENGAH (4 COLS): CORE MINIMUM & ENERGY TARGETS */}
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

                {/* SECTION KANAN (4 COLS): MACROS & DAILY MAXIMUM LIMITS */}
                <div className="lg:col-span-4 flex flex-col gap-2.5 lg:pl-1">
                  <div className="flex items-center justify-between mb-0.5">
                    <p className="text-[0.65rem] tracking-[0.16em] uppercase text-[var(--text-muted)] font-bold">
                      MACROS &amp; MAXIMUM LIMITS
                    </p>
                    <span className="text-[0.6rem] text-[var(--text-muted)]">
                      Click to inspect
                    </span>
                  </div>

                  {(
                    ["carbs", "fat", "sugar", "sodium"] as NutrientKey[]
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
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* ===================================================================
           HALAMAN 2: SINGLE MULTI-NUTRIENT CHART & SCHEDULE-STYLE TABLE
           =================================================================== */
        <div className="flex flex-col gap-7 animate-in fade-in duration-150">
          {/* SECTION 1: SINGLE UNIFIED CHART FILTERABLE BY ALL 8 NUTRIENTS */}
          <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-5 transition-colors">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[var(--text-muted)]" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    {activeChartMeta.label} Trajectory (
                    {activeChartMeta.unit})
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {activeChartMeta.description} · Filter across all 8 nutrition
                  metrics below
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
                      setChartRange(tab.key);
                      setHoveredPointIdx(null);
                    }}
                    className={`px-3 py-1 rounded-lg font-semibold transition cursor-pointer ${
                      chartRange === tab.key
                        ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-2xs border border-[var(--border-surface)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {NUTRIENT_ORDER.map((key) => {
                const meta = NUTRIENT_META[key];
                const isSelected = selectedChartNutrient === key;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedChartNutrient(key);
                      setHoveredPointIdx(null);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      isSelected
                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)] shadow-2xs"
                        : "bg-[var(--bg-supporting)]/60 text-[var(--text-secondary)] border-[var(--border-surface)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
                    }`}
                  >
                    {meta.shortLabel} ({meta.unit})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[var(--bg-supporting)]/60 border border-[var(--border-surface)]">
              <div>
                <span className="text-[0.62rem] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Selected ({activeChartPoint?.sublabel})
                </span>
                <p className="text-base font-black text-[var(--text-primary)] tabular-nums mt-0.5">
                  {activeChartPoint?.value.toLocaleString("en-US")}{" "}
                  {activeChartMeta.unit}
                </p>
              </div>

              <div className="flex items-center gap-5 text-right">
                <div>
                  <span className="text-[0.62rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
                    {activeChartMeta.kind === "maximum"
                      ? "Daily Max Limit"
                      : "Daily Target"}
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                    {activeChartMeta.target.toLocaleString("en-US")}{" "}
                    {activeChartMeta.unit}
                  </span>
                </div>
                <div className="pl-4 border-l border-[var(--border-surface)]">
                  <span className="text-[0.62rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
                    Period Average
                  </span>
                  <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                    {chartStats.avg.toLocaleString("en-US")}{" "}
                    {activeChartMeta.unit}
                  </span>
                </div>
              </div>
            </div>

            <div className="relative w-full pt-1">
              <svg
                viewBox={`0 0 ${chartStats.width} ${chartStats.height}`}
                className="w-full h-[210px] overflow-visible select-none"
              >
                <defs>
                  <linearGradient
                    id="pelitaSingleNutrientArea"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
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

                <line
                  x1={32}
                  x2={chartStats.width - 32}
                  y1={chartStats.targetY}
                  y2={chartStats.targetY}
                  stroke="var(--text-muted)"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />

                <path
                  d={chartStats.areaPath}
                  fill="url(#pelitaSingleNutrientArea)"
                />

                <path
                  d={chartStats.linePath}
                  fill="none"
                  stroke="var(--action-primary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {chartStats.coords.map((pt, idx) => {
                  const isActive =
                    hoveredPointIdx === idx ||
                    (hoveredPointIdx === null &&
                      idx === chartStats.coords.length - 1);

                  return (
                    <g
                      key={`${pt.label}-${idx}`}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredPointIdx(idx)}
                      onMouseLeave={() => setHoveredPointIdx(null)}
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
                      <circle cx={pt.x} cy={pt.y} r={16} fill="transparent" />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5.5 : 3.5}
                        fill={
                          isActive
                            ? "var(--action-primary)"
                            : "var(--surface)"
                        }
                        stroke="var(--action-primary)"
                        strokeWidth={isActive ? "2.5" : "2"}
                      />
                      <text
                        x={pt.x}
                        y={chartStats.height - 8}
                        textAnchor="middle"
                        fill={
                          isActive
                            ? "var(--text-primary)"
                            : "var(--text-muted)"
                        }
                        className="text-[11px] font-semibold"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* SECTION 2: DAILY NUTRITION TABLE (SCHEDULE-STYLE DATE HEADER + EXPORT) */}
          <section className="flex flex-col gap-4 transition-colors">
            <div>
              <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)]">
                Daily Nutrition Logs
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Showing {logsForSelectedDate.length} meal records on{" "}
                {formatScheduleStyleDate(selectedTableDate)} · Click Photo to
                preview meal image
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-surface)]">
              <div className="relative flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    dateInputRef.current?.showPicker?.();
                    dateInputRef.current?.focus();
                  }}
                  className="group inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] transition cursor-pointer shadow-2xs"
                  title="Click to jump to a specific date"
                >
                  <CalendarIcon className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition" />
                  <span className="text-sm sm:text-base font-bold text-[var(--text-primary)] tracking-tight">
                    {formatScheduleStyleDate(selectedTableDate)}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)]" />
                </button>

                <input
                  ref={dateInputRef}
                  type="date"
                  aria-label="Select nutrition log date"
                  value={selectedTableDate}
                  onChange={(e) => {
                    if (e.target.value) setSelectedTableDate(e.target.value);
                  }}
                  className="sr-only"
                />

                <span className="text-xs text-[var(--text-muted)] hidden sm:inline">
                  {logsForSelectedDate.length}{" "}
                  {logsForSelectedDate.length === 1 ? "meal" : "meals"} logged
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-2xs"
                  title="Export table to CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-2xs"
                  title="Export formatted PDF report"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>

                <div className="h-5 w-px bg-[var(--border-surface)] mx-0.5 hidden sm:block" />

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTableDate((prev) => shiftIsoDate(prev, -1))
                    }
                    className="h-9 w-9 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer shadow-2xs"
                    title="Previous Day"
                    aria-label="Previous Day"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTableDate((prev) => shiftIsoDate(prev, 1))
                    }
                    className="h-9 w-9 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer shadow-2xs"
                    title="Next Day"
                    aria-label="Next Day"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Table with Separated 8 Nutrient Columns + Action Delete */}
            <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl overflow-visible shadow-2xs transition-colors">
              {/* Mobile Meal Card List (< md) */}
              <div className="md:hidden flex flex-col divide-y divide-[var(--border-surface)]">
                {logsForSelectedDate.length > 0 ? (
                  <>
                    {logsForSelectedDate.map((log) => (
                      <div key={log.id} className="p-4 flex flex-col gap-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[var(--border-surface)] text-[0.62rem] font-semibold bg-[var(--bg-supporting)] text-[var(--text-primary)] mb-1">
                              {log.mealTime}
                            </span>
                            <p className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2">
                              {log.mealTitle}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                            {log.calories} kcal
                          </span>
                        </div>

                        {log.itemsSummary && (
                          <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                            {log.itemsSummary}
                          </p>
                        )}

                        <div className="grid grid-cols-4 gap-1.5 text-[0.66rem] tabular-nums">
                          <div className="rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] px-2 py-1">
                            <span className="block text-[0.58rem] text-[var(--text-muted)]">Protein</span>
                            <span className="font-bold text-[var(--text-primary)]">{log.proteinG}g</span>
                          </div>
                          <div className="rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] px-2 py-1">
                            <span className="block text-[0.58rem] text-[var(--text-muted)]">Carbs</span>
                            <span className="font-semibold text-[var(--text-secondary)]">{log.carbsG}g</span>
                          </div>
                          <div className="rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] px-2 py-1">
                            <span className="block text-[0.58rem] text-[var(--text-muted)]">Fat</span>
                            <span className="font-semibold text-[var(--text-secondary)]">{log.fatG}g</span>
                          </div>
                          <div className="rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] px-2 py-1">
                            <span className="block text-[0.58rem] text-[var(--text-muted)]">Water</span>
                            <span className="font-semibold text-[var(--text-secondary)]">{log.waterMl}ml</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.66rem] text-[var(--text-muted)] tabular-nums">
                            <span>Fiber {log.fiberG}g</span>
                            <span>Sugar {log.sugarG}g</span>
                            <span>Na {log.sodiumMg}mg</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setImgError(false);
                                setSelectedPhotoMeal(log);
                              }}
                              aria-label="View meal photo"
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[var(--text-primary)] text-[0.68rem] font-semibold cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>Photo</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMealToDelete(log)}
                              aria-label="Delete meal"
                              className="h-8 w-8 rounded-lg border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}

                    <div className="p-4 bg-[var(--bg-supporting)]/75 rounded-b-2xl flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                        <span>Daily Total ({logsForSelectedDate.length} Meals)</span>
                        <span className="tabular-nums">{tableDayTotals.calories} kcal</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-[var(--text-secondary)] tabular-nums">
                        <span>P: <strong className="text-[var(--text-primary)]">{tableDayTotals.protein}g</strong></span>
                        <span>C: {tableDayTotals.carbs}g</span>
                        <span>F: {tableDayTotals.fat}g</span>
                        <span>Fiber: {tableDayTotals.fiber}g</span>
                        <span>Sugar: {tableDayTotals.sugar}g</span>
                        <span>Na: {tableDayTotals.sodium}mg</span>
                        <span>Water: {tableDayTotals.water}ml</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-10 px-4 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-1.5">
                    <p className="font-semibold text-[var(--text-primary)]">
                      No meal logs recorded on{" "}
                      {formatScheduleStyleDate(selectedTableDate)}
                    </p>
                    <p className="text-[0.7rem]">
                      Tap &ldquo;Log Meal (Multi-Item)&rdquo; to add a meal entry manually.
                    </p>
                  </div>
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-3 px-3.5">Meal</th>
                      <th className="py-3 px-3.5">Food / Meal Items</th>
                      <th className="py-3 px-3 text-right">Protein</th>
                      <th className="py-3 px-3 text-right">Fat</th>
                      <th className="py-3 px-3 text-right">Calories</th>
                      <th className="py-3 px-3 text-right">Fiber</th>
                      <th className="py-3 px-3 text-right">Sugar</th>
                      <th className="py-3 px-3 text-right">Sodium</th>
                      <th className="py-3 px-3 text-right">Carbs</th>
                      <th className="py-3 px-3 text-right">Water</th>
                      <th className="py-3 px-3.5 text-center">Photo</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-surface)]">
                    {logsForSelectedDate.length > 0 ? (
                      logsForSelectedDate.map((log) => {
                        const isMenuOpen = openActionRowId === log.id;

                        return (
                          <tr
                            key={log.id}
                            className="hover:bg-[var(--bg-supporting)]/60 transition-colors text-[0.76rem]"
                          >
                            <td className="py-3.5 px-3.5 whitespace-nowrap">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[var(--border-surface)] text-[0.65rem] font-semibold bg-[var(--bg-supporting)] text-[var(--text-primary)]">
                                {log.mealTime}
                              </span>
                            </td>

                            <td className="py-3.5 px-3.5 min-w-[210px]">
                              <p className="font-bold text-[var(--text-primary)]">
                                {log.mealTitle}
                              </p>
                              <p className="text-[0.68rem] text-[var(--text-muted)] mt-0.5 truncate max-w-[260px]">
                                {log.itemsSummary}
                              </p>
                            </td>

                            <td className="py-3.5 px-3 text-right font-bold text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                              {log.proteinG} g
                            </td>
                            <td className="py-3.5 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                              {log.fatG} g
                            </td>
                            <td className="py-3.5 px-3 text-right font-bold text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                              {log.calories} kcal
                            </td>
                            <td className="py-3.5 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                              {log.fiberG} g
                            </td>
                            <td className="py-3.5 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                              {log.sugarG} g
                            </td>
                            <td className="py-3.5 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                              {log.sodiumMg} mg
                            </td>
                            <td className="py-3.5 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                              {log.carbsG} g
                            </td>
                            <td className="py-3.5 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                              {log.waterMl} ml
                            </td>

                            <td className="py-3.5 px-3.5 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setImgError(false);
                                  setSelectedPhotoMeal(log);
                                }}
                                title="View meal photo"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] hover:border-[var(--text-primary)] text-[var(--text-primary)] text-[0.68rem] font-semibold transition cursor-pointer"
                              >
                                <Camera className="w-3 h-3" />
                                <span>Photo</span>
                              </button>
                            </td>

                            {/* Tombol Titik Tiga Hapus Baris */}
                            <td className="py-3.5 px-3 text-right relative">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenActionRowId((prev) =>
                                    prev === log.id ? null : log.id
                                  );
                                }}
                                aria-label="Meal actions"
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
                                      setMealToDelete(log);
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
                          colSpan={12}
                          className="py-12 px-4 text-center text-xs text-[var(--text-muted)]"
                        >
                          <div className="flex flex-col items-center justify-center gap-2">
                            <p className="font-semibold text-[var(--text-primary)]">
                              No meal logs recorded on{" "}
                              {formatScheduleStyleDate(selectedTableDate)}
                            </p>
                            <p className="text-[0.7rem] text-[var(--text-muted)]">
                              Click &ldquo;Log Meal (Multi-Item)&rdquo; in the
                              top right to add a meal entry manually.
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>

                  {logsForSelectedDate.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-[var(--border-input)] bg-[var(--bg-supporting)]/75 text-[0.74rem] font-bold text-[var(--text-primary)]">
                        <td colSpan={2} className="py-3 px-3.5">
                          Daily Total ({logsForSelectedDate.length} Meals)
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.protein} g
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.fat} g
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.calories} kcal
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.fiber} g
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.sugar} g
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.sodium} mg
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.carbs} g
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {tableDayTotals.water} ml
                        </td>
                        <td
                          colSpan={2}
                          className="py-3 px-3.5 text-center text-[0.65rem] text-[var(--text-muted)]"
                        >
                          —
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: MANUAL LOG MEAL (MULTI-ITEM) POPUP
         ===================================================================== */}
      {showLogMealModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-meal-modal-title"
          onClick={() => setShowLogMealModal(false)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-surface)]">
              <div>
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  MANUAL NUTRITION ENTRY
                </p>
                <h3
                  id="log-meal-modal-title"
                  className="text-base font-bold text-[var(--text-primary)] mt-0.5"
                >
                  Log Meal (Multi-Item)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLogMealModal(false)}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mealFormError && (
              <div className="rounded-xl border border-[var(--border-input)] bg-[var(--bg-supporting)] p-3 text-xs font-medium text-[var(--text-primary)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{mealFormError}</span>
              </div>
            )}

            <form onSubmit={handleLogMealSubmit} className="flex flex-col gap-4">
              {/* Meal Time Selector */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Meal Time
                </label>
                <div className="grid grid-cols-4 gap-2 p-1 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)]">
                  {(
                    ["Breakfast", "Lunch", "Dinner", "Snack"] as MealTimeType[]
                  ).map((mTime) => (
                    <button
                      key={mTime}
                      type="button"
                      onClick={() => setMealTimeInput(mTime)}
                      className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        mealTimeInput === mTime
                          ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-2xs"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {mTime}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date, Time & Main Meal Title */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4 flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={mealDateInput}
                    onChange={(e) => setMealDateInput(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
                  />
                </div>

                <div className="sm:col-span-3 flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Time (WIB)
                  </label>
                  <input
                    type="time"
                    value={mealClockInput}
                    onChange={(e) => setMealClockInput(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                  />
                </div>

                <div className="sm:col-span-5 flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Meal Title
                  </label>
                  <input
                    type="text"
                    value={mealTitleInput}
                    onChange={(e) => setMealTitleInput(e.target.value)}
                    placeholder="e.g. Chicken Breast & White Rice"
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3.5 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                  />
                </div>
              </div>

              {/* Multi-Item Food Breakdown Builder */}
              <div className="flex flex-col gap-2 pt-1 border-t border-[var(--border-surface)]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[var(--text-primary)]">
                    Food Items in This Meal
                  </label>
                  <button
                    type="button"
                    onClick={handleAddSubItemRow}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2 max-h-36 overflow-y-auto pr-1">
                  {subItems.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <span className="w-6 h-9 rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.65rem] font-bold text-[var(--text-muted)] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          setSubItems((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? { ...row, name: e.target.value }
                                : row
                            )
                          )
                        }
                        placeholder="Food item (e.g. Grilled Chicken Breast)"
                        className="flex-1 h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                      />
                      <input
                        type="text"
                        value={item.portion}
                        onChange={(e) =>
                          setSubItems((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? { ...row, portion: e.target.value }
                                : row
                            )
                          )
                        }
                        placeholder="Portion (e.g. 150g)"
                        className="w-28 h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                      />
                      {subItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSubItemRow(item.id)}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 8 Nutrient Inputs */}
              <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--border-surface)]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[var(--text-primary)]">
                    Nutrition &amp; Macro Values
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoCalcCaloriesFromMacros}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] hover:border-[var(--text-primary)] text-[0.68rem] font-semibold text-[var(--text-primary)] transition cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-calc kcal from P/C/F</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Protein (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={proteinInput}
                      onChange={(e) => setProteinInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Fat (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={fatInput}
                      onChange={(e) => setFatInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Calories (kcal)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={caloriesInput}
                      onChange={(e) => setCaloriesInput(e.target.value)}
                      placeholder="Auto / 0"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Fiber (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={fiberInput}
                      onChange={(e) => setFiberInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Sugar (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={sugarInput}
                      onChange={(e) => setSugarInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Sodium (mg)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={sodiumInput}
                      onChange={(e) => setSodiumInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Carbs (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={carbsInput}
                      onChange={(e) => setCarbsInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Water (ml)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={waterInput}
                      onChange={(e) => setWaterInput(e.target.value)}
                      placeholder="250"
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Optional Meal Photo Upload */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Meal Photo (Optional)
                </label>
                <input
                  ref={mealPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleMealPhotoChange(e.target.files?.[0] || null)
                  }
                  className="hidden"
                />
                <div
                  onClick={() => mealPhotoInputRef.current?.click()}
                  className="rounded-xl border border-dashed border-[var(--border-input)] bg-[var(--bg-supporting)]/40 hover:bg-[var(--bg-supporting)] p-3 flex items-center justify-between cursor-pointer transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UploadCloud className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <span className="text-xs text-[var(--text-secondary)] truncate">
                      {mealPhotoFileName
                        ? `Attached: ${mealPhotoFileName}`
                        : "Click to upload meal photo (or use automatic preview)"}
                    </span>
                  </div>
                  {mealPhotoDataUrl && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMealPhotoDataUrl(null);
                        setMealPhotoFileName(null);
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
                  onClick={() => setShowLogMealModal(false)}
                  className="px-4 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingMeal}
                  className="px-4 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingMeal ? "Saving..." : "Save Meal Log"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: KONFIRMASI HAPUS BARIS MEAL LOG
         ===================================================================== */}
      {mealToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setMealToDelete(null)}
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
                onClick={() => setMealToDelete(null)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Delete Meal Record?
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                Are you sure you want to delete{" "}
                <strong className="text-[var(--text-primary)]">
                  {mealToDelete.mealTitle}
                </strong>{" "}
                ({mealToDelete.calories} kcal)? Daily nutrition totals will be
                updated automatically.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={isDeletingMeal}
                onClick={() => setMealToDelete(null)}
                className="flex-1 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingMeal}
                onClick={handleConfirmDeleteMeal}
                className="flex-1 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
              >
                {isDeletingMeal ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: EDIT PERSONAL BODY PROFILE & NUTRITION GOALS
         ===================================================================== */}
      {showGoalsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="nutrition-goals-modal-title"
          onClick={() => setShowGoalsModal(false)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-surface)]">
              <div>
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  PERSONAL BODY &amp; TARGET CONFIGURATION
                </p>
                <h3
                  id="nutrition-goals-modal-title"
                  className="text-base font-bold text-[var(--text-primary)] mt-0.5"
                >
                  Edit Body Metrics &amp; Nutrition Goals
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGoalsModal(false)}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoals} className="flex flex-col gap-5">
              <div className="flex flex-col gap-3">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  1. Personal Body Metrics
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Height (cm)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={250}
                      step={1}
                      value={draftConfig.heightCm}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          heightCm: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      min={30}
                      max={250}
                      step={1}
                      value={draftConfig.weightKg}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          weightKg: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Age (years)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      step={1}
                      value={draftConfig.ageYears}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          ageYears: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Target (kg)
                    </label>
                    <input
                      type="number"
                      min={30}
                      max={250}
                      step={1}
                      value={draftConfig.targetWeightKg}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          targetWeightKg: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Fitness Goal Mode
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)]">
                    {(["Bulking", "Maintenance", "Cutting"] as GoalMode[]).map(
                      (mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              goalMode: mode,
                            }))
                          }
                          className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            draftConfig.goalMode === mode
                              ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-2xs"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {mode}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-3 border-t border-[var(--border-surface)]">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    2. Daily Nutrition Targets &amp; Limits
                  </p>
                  <button
                    type="button"
                    onClick={handleAutoCalculateTargets}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] hover:border-[var(--text-primary)] text-[0.68rem] font-semibold text-[var(--text-primary)] transition cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-Calculate from Body Metrics</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Protein (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={draftConfig.targetProteinG}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          targetProteinG: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Fat (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={draftConfig.targetFatG}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          targetFatG: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Calories (kcal)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={draftConfig.targetCalories}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          targetCalories: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Fiber Min (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={draftConfig.targetFiberG}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          targetFiberG: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Sugar Max (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={draftConfig.limitSugarG}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          limitSugarG: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Sodium Max (mg)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={draftConfig.limitSodiumMg}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          limitSodiumMg: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Carbs (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={draftConfig.targetCarbsG}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          targetCarbsG: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[var(--text-secondary)] mb-1">
                      Water (ml)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={draftConfig.targetWaterMl}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          targetWaterMl: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      required
                      className="w-full h-9 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-bold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-surface)]">
                <button
                  type="button"
                  onClick={() => setDraftConfig(DEFAULT_CONFIG)}
                  className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                >
                  Reset defaults
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGoalsModal(false)}
                    className="px-4 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingGoals}
                    className="px-4 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    {isSavingGoals ? "Saving..." : "Save Profile & Goals"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: FOOD PHOTO POPUP (SAAT TOMBOL PHOTO DIKLIK)
         ===================================================================== */}
      {selectedPhotoMeal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="food-photo-modal-title"
          onClick={() => setSelectedPhotoMeal(null)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-5 shadow-2xl flex flex-col gap-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4 text-[var(--icon-important)]" />
                </div>
                <div>
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                    MEAL PHOTO LOG · {selectedPhotoMeal.logCode}
                  </p>
                  <h3
                    id="food-photo-modal-title"
                    className="text-sm font-bold text-[var(--text-primary)]"
                  >
                    {selectedPhotoMeal.mealTitle}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPhotoMeal(null)}
                aria-label="Close food photo preview"
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-full h-60 rounded-xl overflow-hidden border border-[var(--border-surface)] bg-[var(--bg-supporting)] flex items-center justify-center">
              {!imgError && selectedPhotoMeal.photoUrl ? (
                <img
                  src={selectedPhotoMeal.photoUrl}
                  alt={selectedPhotoMeal.mealTitle}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-6">
                  <Apple className="w-10 h-10 text-[var(--text-muted)] mb-2" />
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    {selectedPhotoMeal.mealTitle}
                  </p>
                  <p className="text-[0.68rem] text-[var(--text-muted)] mt-0.5">
                    Meal Photo Preview
                  </p>
                </div>
              )}

              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-xs text-white text-[0.65rem] font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" />
                <span>
                  {selectedPhotoMeal.mealTime} · {selectedPhotoMeal.timeWib}
                </span>
              </div>

              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-xs text-white text-xs font-bold tabular-nums">
                {selectedPhotoMeal.calories} kcal ·{" "}
                {selectedPhotoMeal.proteinG}g Protein
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 p-3.5 flex flex-col gap-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {selectedPhotoMeal.photoCaption}
              </p>
              <p className="text-[0.7rem] text-[var(--text-secondary)]">
                {selectedPhotoMeal.itemsSummary}
              </p>

              <div className="grid grid-cols-4 gap-2 pt-2 mt-1 border-t border-[var(--border-surface)] text-center">
                <div>
                  <span className="text-[0.6rem] text-[var(--text-muted)] uppercase block font-bold">
                    Protein
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                    {selectedPhotoMeal.proteinG}g
                  </span>
                </div>
                <div>
                  <span className="text-[0.6rem] text-[var(--text-muted)] uppercase block font-bold">
                    Carbs
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                    {selectedPhotoMeal.carbsG}g
                  </span>
                </div>
                <div>
                  <span className="text-[0.6rem] text-[var(--text-muted)] uppercase block font-bold">
                    Fat
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                    {selectedPhotoMeal.fatG}g
                  </span>
                </div>
                <div>
                  <span className="text-[0.6rem] text-[var(--text-muted)] uppercase block font-bold">
                    Water
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                    {selectedPhotoMeal.waterMl}ml
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                onClick={() => setSelectedPhotoMeal(null)}
                className="px-4 py-2 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer"
              >
                Close Photo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
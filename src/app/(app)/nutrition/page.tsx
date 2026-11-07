// src/app/(app)/nutrition/page.tsx
"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import {
  Plus,
  Apple,
  Flame,
  Droplets,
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
} from "lucide-react";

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

interface ChartPoint {
  label: string;
  sublabel: string;
  value: number;
}

const NUTRITION_STORAGE_KEY = "pelita-nutrition-config-v2";
const WATER_BONUS_STORAGE_KEY = "pelita-nutrition-water-bonus-ml";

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

// Data Log Nutrisi Harian (Mendukung navigasi antar-tanggal: 29, 30, 31 Oktober 2026)
const NUTRITION_LOGS: NutritionLogEntry[] = [
  // === 31 OKTOBER 2026 (DEFAULT DATE) ===
  {
    id: "ml-31-1",
    logCode: "#AI-208",
    dateIso: "2026-10-31",
    timeWib: "08:00 WIB",
    mealTime: "Breakfast",
    mealTitle: "Oatmeal, Banana & Boiled Eggs",
    itemsSummary: "Rolled oats (180g) · 2 Boiled eggs · 1 Cavendish banana",
    proteinG: 28,
    fatG: 16,
    calories: 540,
    fiberG: 9,
    sugarG: 12,
    sodiumMg: 320,
    carbsG: 68,
    waterMl: 450,
    photoUrl:
      "https://images.unsplash.com/photo-1517673132405-a56a62b18caf?auto=format&fit=crop&w=900&q=80",
    photoCaption:
      "Captured via PELITA AI Chat · 3 items detected (Oats, Eggs, Banana)",
  },
  {
    id: "ml-31-2",
    logCode: "#AI-209",
    dateIso: "2026-10-31",
    timeWib: "12:30 WIB",
    mealTime: "Lunch",
    mealTitle: "Grilled Chicken Breast & White Rice",
    itemsSummary:
      "Steamed rice (160g) · Grilled chicken breast (150g) · Broccoli (90g)",
    proteinG: 46,
    fatG: 14,
    calories: 620,
    fiberG: 6,
    sugarG: 8,
    sodiumMg: 680,
    carbsG: 72,
    waterMl: 600,
    photoUrl:
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
    photoCaption:
      "Captured via PELITA AI Chat · High-protein lunch plate (150g chicken breast)",
  },
  {
    id: "ml-31-3",
    logCode: "#AI-210",
    dateIso: "2026-10-31",
    timeWib: "16:15 WIB",
    mealTime: "Snack",
    mealTitle: "Whey Protein Shake & Roasted Almonds",
    itemsSummary: "Whey isolate 1 scoop (32g) · Whole almonds (24g)",
    proteinG: 30,
    fatG: 11,
    calories: 270,
    fiberG: 3,
    sugarG: 4,
    sodiumMg: 190,
    carbsG: 12,
    waterMl: 500,
    photoUrl:
      "https://images.unsplash.com/photo-1579722821273-0f6c7d44362f?auto=format&fit=crop&w=900&q=80",
    photoCaption:
      "Captured via PELITA AI Chat · Post-workout shake & almond snack",
  },
  {
    id: "ml-31-4",
    logCode: "#AI-211",
    dateIso: "2026-10-31",
    timeWib: "19:30 WIB",
    mealTime: "Dinner",
    mealTitle: "Nasi Goreng Spesial & Iced Tea",
    itemsSummary: "Nasi goreng ayam (220g) · Es teh manis (250ml)",
    proteinG: 20,
    fatG: 18,
    calories: 420,
    fiberG: 4,
    sugarG: 14,
    sodiumMg: 610,
    carbsG: 68,
    waterMl: 550,
    photoUrl:
      "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80",
    photoCaption:
      "Captured via PELITA AI Chat · Indonesian chicken fried rice & iced tea",
  },

  // === 30 OKTOBER 2026 ===
  {
    id: "ml-30-1",
    logCode: "#AI-201",
    dateIso: "2026-10-30",
    timeWib: "08:15 WIB",
    mealTime: "Breakfast",
    mealTitle: "Greek Yogurt Parfait & Granola",
    itemsSummary: "Plain Greek yogurt (200g) · Honey granola (40g) · Berries",
    proteinG: 24,
    fatG: 12,
    calories: 410,
    fiberG: 7,
    sugarG: 15,
    sodiumMg: 140,
    carbsG: 48,
    waterMl: 500,
    photoUrl:
      "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=80",
    photoCaption:
      "Captured via PELITA AI Chat · Morning yogurt bowl with granola",
  },
  {
    id: "ml-30-2",
    logCode: "#AI-202",
    dateIso: "2026-10-30",
    timeWib: "13:00 WIB",
    mealTime: "Lunch",
    mealTitle: "Beef Teriyaki Rice Bowl",
    itemsSummary: "Lean beef teriyaki (160g) · Steamed white rice (180g)",
    proteinG: 42,
    fatG: 20,
    calories: 680,
    fiberG: 5,
    sugarG: 11,
    sodiumMg: 790,
    carbsG: 78,
    waterMl: 650,
    photoUrl:
      "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80",
    photoCaption: "Captured via PELITA AI Chat · Beef teriyaki lunch bowl",
  },
  {
    id: "ml-30-3",
    logCode: "#AI-203",
    dateIso: "2026-10-30",
    timeWib: "19:45 WIB",
    mealTime: "Dinner",
    mealTitle: "Grilled Salmon, Sweet Potato & Greens",
    itemsSummary: "Norwegian salmon (160g) · Baked sweet potato (150g)",
    proteinG: 44,
    fatG: 21,
    calories: 610,
    fiberG: 8,
    sugarG: 6,
    sodiumMg: 430,
    carbsG: 56,
    waterMl: 700,
    photoUrl:
      "https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=900&q=80",
    photoCaption: "Captured via PELITA AI Chat · Grilled salmon dinner plate",
  },

  // === 29 OKTOBER 2026 ===
  {
    id: "ml-29-1",
    logCode: "#AI-195",
    dateIso: "2026-10-29",
    timeWib: "07:45 WIB",
    mealTime: "Breakfast",
    mealTitle: "Whole Wheat Toast, Avocado & Poached Eggs",
    itemsSummary: "2 slices whole wheat bread · Half avocado · 2 poached eggs",
    proteinG: 22,
    fatG: 24,
    calories: 510,
    fiberG: 10,
    sugarG: 4,
    sodiumMg: 390,
    carbsG: 46,
    waterMl: 500,
    photoUrl:
      "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=900&q=80",
    photoCaption: "Captured via PELITA AI Chat · Avocado egg toast breakfast",
  },
  {
    id: "ml-29-2",
    logCode: "#AI-196",
    dateIso: "2026-10-29",
    timeWib: "13:15 WIB",
    mealTime: "Lunch",
    mealTitle: "Soto Ayam Ambengan & Brown Rice",
    itemsSummary: "Shredded chicken soup (350ml) · Brown rice (150g) · Boiled egg",
    proteinG: 38,
    fatG: 15,
    calories: 580,
    fiberG: 6,
    sugarG: 5,
    sodiumMg: 820,
    carbsG: 64,
    waterMl: 600,
    photoUrl:
      "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80",
    photoCaption:
      "Captured via PELITA AI Chat · Soto ayam with brown rice portion",
  },
];

// Dataset Grafik untuk ke-8 Jenis Nutrisi (7D, 30D, 6M, 1Y)
const CHART_DATASETS_BY_NUTRIENT: Record<
  NutrientKey,
  Record<ChartRange, ChartPoint[]>
> = {
  protein: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 128 },
      { label: "Mon", sublabel: "26 Oct", value: 135 },
      { label: "Tue", sublabel: "27 Oct", value: 118 },
      { label: "Wed", sublabel: "28 Oct", value: 142 },
      { label: "Thu", sublabel: "29 Oct", value: 131 },
      { label: "Fri", sublabel: "30 Oct", value: 110 },
      { label: "Sat", sublabel: "31 Oct", value: 124 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 126 },
      { label: "W2", sublabel: "08–14 Oct", value: 134 },
      { label: "W3", sublabel: "15–21 Oct", value: 129 },
      { label: "W4", sublabel: "22–28 Oct", value: 136 },
      { label: "W5", sublabel: "29–31 Oct", value: 122 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 115 },
      { label: "Jun", sublabel: "Jun 2026", value: 122 },
      { label: "Jul", sublabel: "Jul 2026", value: 128 },
      { label: "Aug", sublabel: "Aug 2026", value: 131 },
      { label: "Sep", sublabel: "Sep 2026", value: 135 },
      { label: "Oct", sublabel: "Oct 2026", value: 129 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 108 },
      { label: "Dec", sublabel: "Dec 2025", value: 112 },
      { label: "Jan", sublabel: "Jan 2026", value: 115 },
      { label: "Feb", sublabel: "Feb 2026", value: 118 },
      { label: "Mar", sublabel: "Mar 2026", value: 120 },
      { label: "Apr", sublabel: "Apr 2026", value: 124 },
      { label: "May", sublabel: "May 2026", value: 115 },
      { label: "Jun", sublabel: "Jun 2026", value: 122 },
      { label: "Jul", sublabel: "Jul 2026", value: 128 },
      { label: "Aug", sublabel: "Aug 2026", value: 131 },
      { label: "Sep", sublabel: "Sep 2026", value: 135 },
      { label: "Oct", sublabel: "Oct 2026", value: 129 },
    ],
  },
  fat: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 68 },
      { label: "Mon", sublabel: "26 Oct", value: 72 },
      { label: "Tue", sublabel: "27 Oct", value: 64 },
      { label: "Wed", sublabel: "28 Oct", value: 74 },
      { label: "Thu", sublabel: "29 Oct", value: 61 },
      { label: "Fri", sublabel: "30 Oct", value: 53 },
      { label: "Sat", sublabel: "31 Oct", value: 59 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 66 },
      { label: "W2", sublabel: "08–14 Oct", value: 71 },
      { label: "W3", sublabel: "15–21 Oct", value: 68 },
      { label: "W4", sublabel: "22–28 Oct", value: 70 },
      { label: "W5", sublabel: "29–31 Oct", value: 58 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 62 },
      { label: "Jun", sublabel: "Jun 2026", value: 65 },
      { label: "Jul", sublabel: "Jul 2026", value: 69 },
      { label: "Aug", sublabel: "Aug 2026", value: 71 },
      { label: "Sep", sublabel: "Sep 2026", value: 67 },
      { label: "Oct", sublabel: "Oct 2026", value: 64 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 60 },
      { label: "Dec", sublabel: "Dec 2025", value: 64 },
      { label: "Jan", sublabel: "Jan 2026", value: 63 },
      { label: "Feb", sublabel: "Feb 2026", value: 66 },
      { label: "Mar", sublabel: "Mar 2026", value: 68 },
      { label: "Apr", sublabel: "Apr 2026", value: 65 },
      { label: "May", sublabel: "May 2026", value: 62 },
      { label: "Jun", sublabel: "Jun 2026", value: 65 },
      { label: "Jul", sublabel: "Jul 2026", value: 69 },
      { label: "Aug", sublabel: "Aug 2026", value: 71 },
      { label: "Sep", sublabel: "Sep 2026", value: 67 },
      { label: "Oct", sublabel: "Oct 2026", value: 64 },
    ],
  },
  calories: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 2280 },
      { label: "Mon", sublabel: "26 Oct", value: 2390 },
      { label: "Tue", sublabel: "27 Oct", value: 2150 },
      { label: "Wed", sublabel: "28 Oct", value: 2420 },
      { label: "Thu", sublabel: "29 Oct", value: 2190 },
      { label: "Fri", sublabel: "30 Oct", value: 1700 },
      { label: "Sat", sublabel: "31 Oct", value: 1850 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 2320 },
      { label: "W2", sublabel: "08–14 Oct", value: 2410 },
      { label: "W3", sublabel: "15–21 Oct", value: 2290 },
      { label: "W4", sublabel: "22–28 Oct", value: 2385 },
      { label: "W5", sublabel: "29–31 Oct", value: 1910 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 2180 },
      { label: "Jun", sublabel: "Jun 2026", value: 2240 },
      { label: "Jul", sublabel: "Jul 2026", value: 2310 },
      { label: "Aug", sublabel: "Aug 2026", value: 2360 },
      { label: "Sep", sublabel: "Sep 2026", value: 2410 },
      { label: "Oct", sublabel: "Oct 2026", value: 2290 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 2050 },
      { label: "Dec", sublabel: "Dec 2025", value: 2120 },
      { label: "Jan", sublabel: "Jan 2026", value: 2150 },
      { label: "Feb", sublabel: "Feb 2026", value: 2190 },
      { label: "Mar", sublabel: "Mar 2026", value: 2220 },
      { label: "Apr", sublabel: "Apr 2026", value: 2250 },
      { label: "May", sublabel: "May 2026", value: 2180 },
      { label: "Jun", sublabel: "Jun 2026", value: 2240 },
      { label: "Jul", sublabel: "Jul 2026", value: 2310 },
      { label: "Aug", sublabel: "Aug 2026", value: 2360 },
      { label: "Sep", sublabel: "Sep 2026", value: 2410 },
      { label: "Oct", sublabel: "Oct 2026", value: 2290 },
    ],
  },
  fiber: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 26 },
      { label: "Mon", sublabel: "26 Oct", value: 29 },
      { label: "Tue", sublabel: "27 Oct", value: 24 },
      { label: "Wed", sublabel: "28 Oct", value: 31 },
      { label: "Thu", sublabel: "29 Oct", value: 25 },
      { label: "Fri", sublabel: "30 Oct", value: 20 },
      { label: "Sat", sublabel: "31 Oct", value: 22 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 25 },
      { label: "W2", sublabel: "08–14 Oct", value: 28 },
      { label: "W3", sublabel: "15–21 Oct", value: 27 },
      { label: "W4", sublabel: "22–28 Oct", value: 29 },
      { label: "W5", sublabel: "29–31 Oct", value: 22 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 22 },
      { label: "Jun", sublabel: "Jun 2026", value: 24 },
      { label: "Jul", sublabel: "Jul 2026", value: 26 },
      { label: "Aug", sublabel: "Aug 2026", value: 28 },
      { label: "Sep", sublabel: "Sep 2026", value: 29 },
      { label: "Oct", sublabel: "Oct 2026", value: 26 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 19 },
      { label: "Dec", sublabel: "Dec 2025", value: 21 },
      { label: "Jan", sublabel: "Jan 2026", value: 22 },
      { label: "Feb", sublabel: "Feb 2026", value: 23 },
      { label: "Mar", sublabel: "Mar 2026", value: 24 },
      { label: "Apr", sublabel: "Apr 2026", value: 25 },
      { label: "May", sublabel: "May 2026", value: 22 },
      { label: "Jun", sublabel: "Jun 2026", value: 24 },
      { label: "Jul", sublabel: "Jul 2026", value: 26 },
      { label: "Aug", sublabel: "Aug 2026", value: 28 },
      { label: "Sep", sublabel: "Sep 2026", value: 29 },
      { label: "Oct", sublabel: "Oct 2026", value: 26 },
    ],
  },
  sugar: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 34 },
      { label: "Mon", sublabel: "26 Oct", value: 28 },
      { label: "Tue", sublabel: "27 Oct", value: 41 },
      { label: "Wed", sublabel: "28 Oct", value: 30 },
      { label: "Thu", sublabel: "29 Oct", value: 26 },
      { label: "Fri", sublabel: "30 Oct", value: 32 },
      { label: "Sat", sublabel: "31 Oct", value: 38 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 36 },
      { label: "W2", sublabel: "08–14 Oct", value: 33 },
      { label: "W3", sublabel: "15–21 Oct", value: 39 },
      { label: "W4", sublabel: "22–28 Oct", value: 31 },
      { label: "W5", sublabel: "29–31 Oct", value: 32 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 42 },
      { label: "Jun", sublabel: "Jun 2026", value: 39 },
      { label: "Jul", sublabel: "Jul 2026", value: 37 },
      { label: "Aug", sublabel: "Aug 2026", value: 35 },
      { label: "Sep", sublabel: "Sep 2026", value: 34 },
      { label: "Oct", sublabel: "Oct 2026", value: 34 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 45 },
      { label: "Dec", sublabel: "Dec 2025", value: 46 },
      { label: "Jan", sublabel: "Jan 2026", value: 43 },
      { label: "Feb", sublabel: "Feb 2026", value: 41 },
      { label: "Mar", sublabel: "Mar 2026", value: 40 },
      { label: "Apr", sublabel: "Apr 2026", value: 38 },
      { label: "May", sublabel: "May 2026", value: 42 },
      { label: "Jun", sublabel: "Jun 2026", value: 39 },
      { label: "Jul", sublabel: "Jul 2026", value: 37 },
      { label: "Aug", sublabel: "Aug 2026", value: 35 },
      { label: "Sep", sublabel: "Sep 2026", value: 34 },
      { label: "Oct", sublabel: "Oct 2026", value: 34 },
    ],
  },
  sodium: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 1620 },
      { label: "Mon", sublabel: "26 Oct", value: 1490 },
      { label: "Tue", sublabel: "27 Oct", value: 1710 },
      { label: "Wed", sublabel: "28 Oct", value: 1580 },
      { label: "Thu", sublabel: "29 Oct", value: 1540 },
      { label: "Fri", sublabel: "30 Oct", value: 1360 },
      { label: "Sat", sublabel: "31 Oct", value: 1800 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 1680 },
      { label: "W2", sublabel: "08–14 Oct", value: 1740 },
      { label: "W3", sublabel: "15–21 Oct", value: 1610 },
      { label: "W4", sublabel: "22–28 Oct", value: 1590 },
      { label: "W5", sublabel: "29–31 Oct", value: 1560 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 1810 },
      { label: "Jun", sublabel: "Jun 2026", value: 1760 },
      { label: "Jul", sublabel: "Jul 2026", value: 1720 },
      { label: "Aug", sublabel: "Aug 2026", value: 1690 },
      { label: "Sep", sublabel: "Sep 2026", value: 1650 },
      { label: "Oct", sublabel: "Oct 2026", value: 1640 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 1890 },
      { label: "Dec", sublabel: "Dec 2025", value: 1920 },
      { label: "Jan", sublabel: "Jan 2026", value: 1850 },
      { label: "Feb", sublabel: "Feb 2026", value: 1800 },
      { label: "Mar", sublabel: "Mar 2026", value: 1790 },
      { label: "Apr", sublabel: "Apr 2026", value: 1770 },
      { label: "May", sublabel: "May 2026", value: 1810 },
      { label: "Jun", sublabel: "Jun 2026", value: 1760 },
      { label: "Jul", sublabel: "Jul 2026", value: 1720 },
      { label: "Aug", sublabel: "Aug 2026", value: 1690 },
      { label: "Sep", sublabel: "Sep 2026", value: 1650 },
      { label: "Oct", sublabel: "Oct 2026", value: 1640 },
    ],
  },
  carbs: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 245 },
      { label: "Mon", sublabel: "26 Oct", value: 268 },
      { label: "Tue", sublabel: "27 Oct", value: 230 },
      { label: "Wed", sublabel: "28 Oct", value: 274 },
      { label: "Thu", sublabel: "29 Oct", value: 210 },
      { label: "Fri", sublabel: "30 Oct", value: 182 },
      { label: "Sat", sublabel: "31 Oct", value: 220 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 252 },
      { label: "W2", sublabel: "08–14 Oct", value: 264 },
      { label: "W3", sublabel: "15–21 Oct", value: 248 },
      { label: "W4", sublabel: "22–28 Oct", value: 259 },
      { label: "W5", sublabel: "29–31 Oct", value: 204 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 235 },
      { label: "Jun", sublabel: "Jun 2026", value: 242 },
      { label: "Jul", sublabel: "Jul 2026", value: 255 },
      { label: "Aug", sublabel: "Aug 2026", value: 261 },
      { label: "Sep", sublabel: "Sep 2026", value: 268 },
      { label: "Oct", sublabel: "Oct 2026", value: 248 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 220 },
      { label: "Dec", sublabel: "Dec 2025", value: 228 },
      { label: "Jan", sublabel: "Jan 2026", value: 232 },
      { label: "Feb", sublabel: "Feb 2026", value: 238 },
      { label: "Mar", sublabel: "Mar 2026", value: 240 },
      { label: "Apr", sublabel: "Apr 2026", value: 245 },
      { label: "May", sublabel: "May 2026", value: 235 },
      { label: "Jun", sublabel: "Jun 2026", value: 242 },
      { label: "Jul", sublabel: "Jul 2026", value: 255 },
      { label: "Aug", sublabel: "Aug 2026", value: 261 },
      { label: "Sep", sublabel: "Sep 2026", value: 268 },
      { label: "Oct", sublabel: "Oct 2026", value: 248 },
    ],
  },
  water: {
    "7d": [
      { label: "Sun", sublabel: "25 Oct", value: 2400 },
      { label: "Mon", sublabel: "26 Oct", value: 2550 },
      { label: "Tue", sublabel: "27 Oct", value: 2300 },
      { label: "Wed", sublabel: "28 Oct", value: 2600 },
      { label: "Thu", sublabel: "29 Oct", value: 2200 },
      { label: "Fri", sublabel: "30 Oct", value: 1850 },
      { label: "Sat", sublabel: "31 Oct", value: 2100 },
    ],
    "30d": [
      { label: "W1", sublabel: "01–07 Oct", value: 2380 },
      { label: "W2", sublabel: "08–14 Oct", value: 2490 },
      { label: "W3", sublabel: "15–21 Oct", value: 2420 },
      { label: "W4", sublabel: "22–28 Oct", value: 2510 },
      { label: "W5", sublabel: "29–31 Oct", value: 2050 },
    ],
    "6m": [
      { label: "May", sublabel: "May 2026", value: 2250 },
      { label: "Jun", sublabel: "Jun 2026", value: 2310 },
      { label: "Jul", sublabel: "Jul 2026", value: 2390 },
      { label: "Aug", sublabel: "Aug 2026", value: 2440 },
      { label: "Sep", sublabel: "Sep 2026", value: 2480 },
      { label: "Oct", sublabel: "Oct 2026", value: 2390 },
    ],
    "1y": [
      { label: "Nov", sublabel: "Nov 2025", value: 2100 },
      { label: "Dec", sublabel: "Dec 2025", value: 2150 },
      { label: "Jan", sublabel: "Jan 2026", value: 2200 },
      { label: "Feb", sublabel: "Feb 2026", value: 2240 },
      { label: "Mar", sublabel: "Mar 2026", value: 2280 },
      { label: "Apr", sublabel: "Apr 2026", value: 2300 },
      { label: "May", sublabel: "May 2026", value: 2250 },
      { label: "Jun", sublabel: "Jun 2026", value: 2310 },
      { label: "Jul", sublabel: "Jul 2026", value: 2390 },
      { label: "Aug", sublabel: "Aug 2026", value: 2440 },
      { label: "Sep", sublabel: "Sep 2026", value: 2480 },
      { label: "Oct", sublabel: "Oct 2026", value: 2390 },
    ],
  },
};

function formatScheduleStyleDate(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-GB", {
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

export default function NutritionPage() {
  const [viewMode, setViewMode] = useState<NutritionViewMode>("overview");

  // State Profil Fisik & Target Harian
  const [config, setConfig] = useState<BodyAndGoalsConfig>(DEFAULT_CONFIG);
  const [extraWaterMl, setExtraWaterMl] = useState<number>(0);

  // State Pilihan Nutrisi Aktif di Kolom Kiri Overview (DEFAULT: "protein")
  const [selectedOverviewMetric, setSelectedOverviewMetric] =
    useState<NutrientKey>("protein");

  // State Grafik Tunggal di Halaman Analytics (DEFAULT: "protein")
  const [selectedChartNutrient, setSelectedChartNutrient] =
    useState<NutrientKey>("protein");
  const [chartRange, setChartRange] = useState<ChartRange>("7d");
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);

  // State Penanggalan Tabel Nutrisi Harian (Gaya Schedule: Default 31 October 2026)
  const [selectedTableDate, setSelectedTableDate] =
    useState<string>("2026-10-31");
  const dateInputRef = useRef<HTMLInputElement>(null);

  // State Modal Edit Profile & Goals
  const [showGoalsModal, setShowGoalsModal] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] =
    useState<BodyAndGoalsConfig>(DEFAULT_CONFIG);

  // State Modal Popup Foto Makanan (Saat tombol Photo di tabel diklik)
  const [selectedPhotoMeal, setSelectedPhotoMeal] =
    useState<NutritionLogEntry | null>(null);
  const [imgError, setImgError] = useState<boolean>(false);

  // Load dari localStorage saat mount
  useEffect(() => {
    try {
      const savedCfg = localStorage.getItem(NUTRITION_STORAGE_KEY);
      if (savedCfg) {
        const parsed = JSON.parse(savedCfg) as Partial<BodyAndGoalsConfig>;
        setConfig((prev) => ({ ...prev, ...parsed }));
      }
      const savedWaterBonus = localStorage.getItem(WATER_BONUS_STORAGE_KEY);
      if (savedWaterBonus) {
        const parsedW = parseInt(savedWaterBonus, 10);
        if (!isNaN(parsedW)) setExtraWaterMl(parsedW);
      }
    } catch (e) {
      console.error("Failed to read nutrition config:", e);
    }
  }, []);

  // Tutup modal saat tekan Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowGoalsModal(false);
        setSelectedPhotoMeal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleAdjustExtraWater(deltaMl: number) {
    setExtraWaterMl((prev) => {
      const next = prev + deltaMl;
      try {
        localStorage.setItem(WATER_BONUS_STORAGE_KEY, String(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  }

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

  function handleSaveGoals(e: React.FormEvent) {
    e.preventDefault();
    setConfig(draftConfig);
    try {
      localStorage.setItem(NUTRITION_STORAGE_KEY, JSON.stringify(draftConfig));
    } catch (err) {
      console.error("Failed to save nutrition goals:", err);
    }
    setShowGoalsModal(false);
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

  // Filter Log Berdasarkan Tanggal yang Dipilih
  const logsForSelectedDate = useMemo(
    () => NUTRITION_LOGS.filter((log) => log.dateIso === selectedTableDate),
    [selectedTableDate]
  );

  // Log Hari Ini (31 Oktober 2026) untuk Overview
  const todayLogs = useMemo(
    () => NUTRITION_LOGS.filter((log) => log.dateIso === "2026-10-31"),
    []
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

  // Total untuk tanggal yang dipilih di Tabel (Analytics & Table Tab)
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
      const current = todayTotals[k];
      const target = targets[k] || 1;
      const pct = Math.min(100, Math.round((current / target) * 100));
      const remaining = Math.max(0, target - current);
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

  // Nutrisi yang sedang tampil di Ring Kiri (Default: Protein)
  const activeRingMetric = overviewMetricsMap[selectedOverviewMetric];
  const ringCircumference = 251.2;
  const ringDashOffset =
    ringCircumference - (activeRingMetric.pct / 100) * ringCircumference;

  // Perhitungan Grafik Tunggal di Tab 2 (Analytics)
  const activeChartData =
    CHART_DATASETS_BY_NUTRIENT[selectedChartNutrient][chartRange];
  const activeChartMeta = overviewMetricsMap[selectedChartNutrient];

  const chartStats = useMemo(() => {
    const values = activeChartData.map((d) => d.value);
    const targetVal = activeChartMeta.target;
    const maxVal = Math.max(...values, targetVal, 1);
    const minVal = 0;
    const total = values.reduce((a, b) => a + b, 0);
    const avg = Math.round(total / values.length);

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
          1. PAGE HEADER & PRIMARY CTA
         ===================================================================== */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[0.65rem] tracking-[0.18em] uppercase text-[var(--text-muted)] font-semibold mb-1">
            SMALL HABITS, STRONGER YOU
          </p>
          <h1 className="text-[1.85rem] sm:text-[2rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
            Nutrition Tracking
          </h1>
          <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
            A balanced view of your body metrics, daily targets, and meal logs.
          </p>
        </div>

        <button
          type="button"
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
      {viewMode === "overview" ? (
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
                Saturday, 31 October 2026
              </span>
            </div>

            <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-6 shadow-2xs transition-colors">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                {/* =============================================================
                    SECTION KIRI (4 COLS): DYNAMIC DONUT RING (DEFAULT: PROTEIN)
                   ============================================================= */}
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

                  {/* Quick Water Log Buttons when Water is active or always accessible */}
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

                {/* =============================================================
                    SECTION TENGAH (4 COLS): CORE MINIMUM & ENERGY TARGETS
                    (Protein [Default Active], Calories, Fiber, Water)
                   ============================================================= */}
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

                {/* =============================================================
                    SECTION KANAN (4 COLS): MACROS & DAILY MAXIMUM LIMITS
                    (Carbohydrates, Fat, Sugar, Sodium)
                   ============================================================= */}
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
          {/* =================================================================
              SECTION 1: SINGLE UNIFIED CHART FILTERABLE BY ALL 8 NUTRIENTS
             ================================================================= */}
          <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-5 transition-colors">
            {/* Top Row: Title & Period Range Selector (7D, 30D, 6M, 1Y) */}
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

              {/* Period Range Tabs */}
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

            {/* 8-Nutrient Filter Pills */}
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

            {/* Selected Point & Target Summary Strip */}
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

            {/* Full-Width SVG Smooth Line Chart */}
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

                {/* Horizontal Target Reference Line */}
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

          {/* =================================================================
              SECTION 2: DAILY NUTRITION TABLE (SCHEDULE-STYLE DATE HEADER + EXPORT)
             ================================================================= */}
          <section className=" shadow-2xs flex flex-col gap-4 transition-colors">
            <div>
              <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)]">
                Daily Nutrition Logs
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Showing of meal records · Click Details to view
                multi-item breakdown
              </p>
            </div>
            {/* Schedule-Style Date Navigation Header + Export CSV/PDF */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-surface)]">
              {/* Left: Unified Date Selector Button (e.g. "31 October 2026") */}
              <div className="relative flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    dateInputRef.current?.showPicker?.();
                    dateInputRef.current?.focus();
                  }}
                  className="group inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] transition cursor-pointer"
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

              {/* Right: Export CSV, Export PDF & Left/Right Day Switcher Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Export CSV */}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
                  title="Export table to CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>

                {/* Export PDF */}
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
                  title="Export formatted PDF report"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>

                {/* Divider */}
                <div className="h-5 w-px bg-[var(--border-surface)] mx-0.5 hidden sm:block" />

                {/* Previous Day (<) & Next Day (>) Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTableDate((prev) => shiftIsoDate(prev, -1))
                    }
                    className="h-9 w-9 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer"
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
                    className="h-9 w-9 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer"
                    title="Next Day"
                    aria-label="Next Day"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Table with Separated 8 Nutrient Columns (No Date/Time & No Category Columns) */}
            <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl overflow-hidden shadow-2xs transition-colors">
              <div className="overflow-x-auto">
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
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-surface)]">
                    {logsForSelectedDate.length > 0 ? (
                      logsForSelectedDate.map((log) => (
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
                              title="View AI food photo"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] hover:border-[var(--text-primary)] text-[var(--text-primary)] text-[0.68rem] font-semibold transition cursor-pointer"
                            >
                              <Camera className="w-3 h-3" />
                              <span>Photo</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={11}
                          className="py-10 px-4 text-center text-xs text-[var(--text-muted)]"
                        >
                          No meal logs recorded on{" "}
                          {formatScheduleStyleDate(selectedTableDate)}. Use the
                          arrow buttons above to view 29–31 October 2026.
                        </td>
                      </tr>
                    )}
                  </tbody>

                  {/* Daily Summary Footer Row */}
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
                        <td className="py-3 px-3.5 text-center text-[0.65rem] text-[var(--text-muted)]">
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
          MODAL 1: EDIT PERSONAL BODY PROFILE & NUTRITION GOALS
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
              {/* Part 1: Personal Physical Profile */}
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

              {/* Part 2: Daily Nutrition Targets & Maximum Limits */}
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
                    className="px-4 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer"
                  >
                    Save Profile &amp; Goals
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: DUMMY AI FOOD PHOTO POPUP (SAAT TOMBOL PHOTO DIKLIK)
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
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4 text-[var(--icon-important)]" />
                </div>
                <div>
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                    AI MEAL PHOTO LOG · {selectedPhotoMeal.logCode}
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

            {/* Dummy Food Photo Container with Automatic SVG Fallback */}
            <div className="relative w-full h-60 rounded-xl overflow-hidden border border-[var(--border-surface)] bg-[var(--bg-supporting)] flex items-center justify-center">
              {!imgError ? (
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
                    Dummy AI Meal Photo Preview
                  </p>
                </div>
              )}

              {/* Overlay Badge */}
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

            {/* AI Caption & Detected Nutrients */}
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

            <div className="flex items-center justify-between pt-1">
              <span className="text-[0.65rem] text-[var(--text-muted)]">
                Uploaded via PELITA AI Quick Assistant
              </span>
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
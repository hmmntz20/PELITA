// src/app/api/ai/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import * as prismaModule from "@/lib/prisma";
import { ensureFinanceTables, getAllFinanceData } from "@/lib/finance-store";
import { ensureScheduleTable } from "@/lib/schedule-store";
import { ensureNutritionTables } from "@/lib/nutrition-store";
import { saveChatMessage, markChatCardResolved } from "@/lib/chat-store";
import { callHybridAiEngine } from "@/lib/ai-provider";
import { getServerAiEngineConfig } from "@/lib/settings-auth-store";
import {
  FoodCatalogEntry,
  searchFoodCatalog,
  resolveUnitToGrams,
} from "@/lib/food-catalog-store";
import {
  CustomFoodReference,
  DetectedFoodComponent,
  calculateMultiItemNutrition,
  findTkpiFoodMatch,
  normalizeCookingMethod,
  parsePortionChoiceToMultiplier,
} from "@/lib/tkpi-nutrition-db";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

// ============================================================================
// FASTER-WHISPER LOCAL STT CONFIGURATION
// ============================================================================
const WHISPER_BASE_URL =
  process.env.WHISPER_BASE_URL || "http://127.0.0.1:8000";

const WHISPER_LANGUAGE = process.env.WHISPER_LANGUAGE || "id";

// ============================================================================
// DETERMINISTIC MULTIMODAL CACHE (PROVIDER + SHA-256 MEDIA + NOTE)
// ============================================================================
interface CachedHybridResult {
  extraction: UnifiedAiExtraction;
  engineLabel: string;
}

const globalForCache = globalThis as unknown as {
  __pelitaHybridMultimodalCacheV3?: Map<string, CachedHybridResult>;
};
if (!globalForCache.__pelitaHybridMultimodalCacheV3) {
  globalForCache.__pelitaHybridMultimodalCacheV3 = new Map<
    string,
    CachedHybridResult
  >();
}
const multimodalAnalysisCache = globalForCache.__pelitaHybridMultimodalCacheV3;

function computeMediaCacheKey(
  providerKey: string,
  imageDataUrl: string | null | undefined,
  audioDataUrl: string | null | undefined,
  normalizedNote: string
): string | null {
  if (!imageDataUrl && !audioDataUrl) return null;
  const hash = crypto.createHash("sha256");
  hash.update(`prov:${providerKey}|`);
  if (imageDataUrl) {
    const base64Part = imageDataUrl.includes(",")
      ? imageDataUrl.split(",")[1]
      : imageDataUrl;
    hash.update(`img:${base64Part.trim()}`);
  }
  if (audioDataUrl) {
    const base64Part = audioDataUrl.includes(",")
      ? audioDataUrl.split(",")[1]
      : audioDataUrl;
    hash.update(`aud:${base64Part.trim()}`);
  }
  hash.update(`|note:${normalizedNote.trim().toLowerCase()}`);
  return hash.digest("hex");
}

// ============================================================================
// FASTER-WHISPER LOCAL SPEECH-TO-TEXT (CPU INT8 DOCKER)
// ============================================================================
function inferAudioExtension(mimeType: string, fallbackName?: string): string {
  if (fallbackName && /\.[a-z0-9]{2,5}$/i.test(fallbackName)) {
    const ext = fallbackName.slice(fallbackName.lastIndexOf(".")).toLowerCase();
    if (
      [
        ".webm",
        ".mp3",
        ".wav",
        ".m4a",
        ".ogg",
        ".mp4",
        ".flac",
        ".aac",
      ].includes(ext)
    ) {
      return ext;
    }
  }
  const lower = mimeType.toLowerCase();
  if (lower.includes("webm")) return ".webm";
  if (lower.includes("ogg") || lower.includes("opus")) return ".ogg";
  if (lower.includes("mpeg") || lower.includes("mp3")) return ".mp3";
  if (lower.includes("wav")) return ".wav";
  if (lower.includes("mp4") || lower.includes("m4a")) return ".m4a";
  if (lower.includes("flac")) return ".flac";
  return ".webm";
}

async function transcribeWithFasterWhisper(
  audioDataUrl: string,
  originalFilename?: string
): Promise<
  | { ok: true; text: string; language?: string; duration?: number }
  | { ok: false; error: string }
> {
  try {
    const match = audioDataUrl.match(
      /^data:([^;,]+)(?:;[^,]*)*;base64,([\s\S]+)$/i
    );
    if (!match || !match[2]) {
      return { ok: false, error: "Invalid audio data format." };
    }

    const mimeType = match[1].trim() || "audio/webm";
    const base64Body = match[2].replace(/\s+/g, "");
    const buffer = Buffer.from(base64Body, "base64");

    if (buffer.length === 0) {
      return { ok: false, error: "Empty audio recording." };
    }

    const ext = inferAudioExtension(mimeType, originalFilename);
    const filename =
      originalFilename && originalFilename.includes(".")
        ? originalFilename
        : `voice-note${ext}`;

    const formData = new FormData();
    const audioBlob = new Blob([new Uint8Array(buffer)], { type: mimeType });
    formData.append("file", audioBlob, filename);
    formData.append("language", WHISPER_LANGUAGE);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);

    const res = await fetch(`${WHISPER_BASE_URL}/transcribe`, {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Whisper HTTP ${res.status}${errText ? `: ${errText}` : ""}`,
      };
    }

    const data = await res.json();
    return {
      ok: true,
      text: String(data?.text || "").trim(),
      language: data?.language ? String(data.language) : undefined,
      duration: typeof data?.duration === "number" ? data.duration : undefined,
    };
  } catch (err) {
    console.error("[transcribeWithFasterWhisper] Error:", err);
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to reach local Faster-Whisper service.",
    };
  }
}

function isGenericAudioPlaceholder(text: string): boolean {
  const cleaned = text.trim().toLowerCase();
  if (!cleaned) return true;
  return /^(?:catat\s*suara\s*ini|voice\s*note|suara|audio|rekaman|audio:\s*.*)$/i.test(
    cleaned
  );
}

export interface MealPurchasePromptData {
  mealTitle: string;
  itemsSummary: string;
  estimatedPriceIdr: number;
  wallets: { id: string; name: string; kind: string; balanceIdr: number }[];
  resolvedState?: "done_yes" | "done_no" | null;
}

export interface ReceiptLineItem {
  name: string;
  qty: number;
  unitPriceIdr: number;
  subtotalIdr: number;
}

// ============================================================================
// INTERACTIVE CLARIFICATION DATA TYPES
// ============================================================================
export interface WaterClarificationData {
  kind: "water_clarification";
  rawMessage: string;
  detectedDrinkName: string;
  mealCategory: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  resolved?: boolean;
  cancelled?: boolean;
}

export interface NutritionClarificationData {
  kind: "nutrition_clarification";
  rawMessage: string;
  detectedFoodName: string;
  mealCategory: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  needsPortion: boolean;
  initialPortion?: string;
  needsPoultryPart: boolean;
  poultryType?: "chicken" | "duck" | null;
  initialPoultryPart?: string;
  needsDrink: boolean;
  initialHasDrink?: boolean;
  initialDrinkGlasses?: number;
  initialDrinkSize?: "small" | "large";
  isFromPhoto?: boolean;
  isEstimate?: boolean;
  isUnclearPhoto?: boolean;
  unclearReason?: string;
  photoDataUrl?: string | null;
  initialUserNote?: string;
  detectedComponents?: DetectedFoodComponent[];
  aiBaseNutrition?: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    sugarG: number;
    sodiumMg: number;
    waterMl: number;
    estimatedPriceIdr: number;
    itemsSummary?: string;
  } | null;
  resolved?: boolean;
  cancelled?: boolean;
}

export interface FinanceClarificationData {
  kind: "finance_clarification";
  rawMessage: string;
  detectedMerchant: string;
  detectedType: "Expense" | "Income";
  detectedCategory: string;
  detectedAmountIdr: number;
  receiptItems: ReceiptLineItem[];
  isUnclearReceipt: boolean;
  unclearReason?: string;
  receiptImageUrl?: string | null;
  wallets: { id: string; name: string; kind: string; balanceIdr: number }[];
  resolved?: boolean;
  cancelled?: boolean;
}

export interface ScheduleClarificationData {
  kind: "schedule_clarification";
  rawMessage: string;
  detectedTitle: string;
  detectedDescription?: string;
  needsDate: boolean;
  initialDateIso: string;
  dateLabel?: string;
  needsTime: boolean;
  initialTimeHm?: string;
  initialPriority?: "not_important" | "important" | "very_important";
  isFromScreenshot?: boolean;
  isUnclearImage?: boolean;
  unclearReason?: string;
  resolved?: boolean;
  cancelled?: boolean;
}

export type AiClarificationPrompt =
  | WaterClarificationData
  | NutritionClarificationData
  | FinanceClarificationData
  | ScheduleClarificationData;

export interface AiStructuredCard {
  domain: "nutrition" | "finance" | "schedule";
  title: string;
  badge: string;
  subtitle: string;
  mealPurchasePrompt?: MealPurchasePromptData | null;
  clarificationPrompt?: AiClarificationPrompt | null;
}

interface AiFoodItemRaw {
  name: string;
  cookingMethod?: string;
  quantity?: number;
  unit?: string;
  estimatedGrams?: number;
  confidence?: number;
  per100gCalories?: number;
  per100gProteinG?: number;
  per100gCarbsG?: number;
  per100gFatG?: number;
  per100gFiberG?: number;
  per100gSugarG?: number;
  per100gSodiumMg?: number;
  per100gWaterMl?: number;
}

interface AiNutritionRaw {
  isImageUnclear?: boolean;
  unclearReason?: string;
  mealTime?: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  mealTitle?: string;
  items?: AiFoodItemRaw[];
  visibleItemsBreakdown?: string;
  servingUnitLabel?: string;
  servingsCount?: number;
  hasExplicitPortion?: boolean;
  isPoultry?: boolean;
  hasExplicitPoultryPart?: boolean;
  detectedPoultryPart?: string;
  hasExplicitDrink?: boolean;
  isPureWater?: boolean;
  estimatedPriceIdr?: number;
  perServingCalories?: number;
  perServingProteinG?: number;
  perServingCarbsG?: number;
  perServingFatG?: number;
  perServingFiberG?: number;
  perServingSugarG?: number;
  perServingSodiumMg?: number;
  perServingWaterMl?: number;
  perServingPriceIdr?: number;
}

interface ParsedNutritionIntent {
  isImageUnclear?: boolean;
  unclearReason?: string;
  mealTime: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  mealTitle: string;
  servingBadge: string;
  itemsSummary: string;
  servingsCount: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  waterMl: number;
  estimatedPriceIdr: number;
  detectedComponents?: DetectedFoodComponent[];
  isPureWater?: boolean;
  hasExplicitPortion?: boolean;
  isPoultry?: boolean;
  hasExplicitPoultryPart?: boolean;
  detectedPoultryPart?: string;
  hasExplicitDrink?: boolean;
}

interface ParsedFinanceIntent {
  isImageUnclear?: boolean;
  unclearReason?: string;
  type: "Expense" | "Income";
  amountIdr: number;
  merchant: string;
  category: string;
  walletHint?: string;
  receiptItems?: ReceiptLineItem[];
  taxOrFeeIdr?: number;
  discountIdr?: number;
  itemsCalculationSummary?: string;
}

interface ParsedScheduleIntent {
  isImageUnclear?: boolean;
  unclearReason?: string;
  title: string;
  description: string;
  dateIso: string;
  timeWib: string;
  hasExplicitDate?: boolean;
  hasExplicitTime?: boolean;
  hasExplicitPriority?: boolean;
  priority: "not_important" | "important" | "very_important";
}

interface UnifiedAiExtraction {
  intentType: "nutrition" | "finance" | "schedule" | "chat";
  reply: string;
  transcribedAudioText?: string;
  nutrition?: ParsedNutritionIntent | null;
  finance?: ParsedFinanceIntent | null;
  schedule?: ParsedScheduleIntent | null;
  clarificationPrompt?: AiClarificationPrompt | null;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftDateIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(dt.getDate()).padStart(2, "0")}`;
}

function getCurrentTimeHm(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function inferMealTimeFromClock(
  timeHm: string,
  textLower: string
): "Breakfast" | "Lunch" | "Dinner" | "Snack" {
  if (
    textLower.includes("sarapan") ||
    textLower.includes("breakfast") ||
    textLower.includes("pagi") ||
    textLower.includes("morning")
  ) {
    return "Breakfast";
  }
  if (
    textLower.includes("makan siang") ||
    textLower.includes("lunch") ||
    textLower.includes("siang")
  ) {
    return "Lunch";
  }
  if (
    textLower.includes("makan malam") ||
    textLower.includes("dinner") ||
    textLower.includes("malam") ||
    textLower.includes("malem")
  ) {
    return "Dinner";
  }
  if (
    textLower.includes("cemilan") ||
    textLower.includes("nyemil") ||
    textLower.includes("snack") ||
    textLower.includes("jajanan")
  ) {
    return "Snack";
  }
  const hour = parseInt(timeHm.split(":")[0] || "12", 10);
  if (hour >= 5 && hour < 10) return "Breakfast";
  if (hour >= 10 && hour < 15) return "Lunch";
  if (hour >= 15 && hour < 18) return "Snack";
  return "Dinner";
}

function formatDateLabel(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatIdrPlain(amount: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(amount || 0))}`;
}

// ============================================================================
// LOAD USER CUSTOM FOODS (PRIORITAS PERTAMA SEBELUM TKPI & KATALOG GLOBAL)
// ============================================================================
async function loadCustomFoodsForUser(): Promise<CustomFoodReference[]> {
  try {
    if (!prisma?.custom_foods?.findMany) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = await prisma.custom_foods.findMany({ take: 100 });
    return rows
      .filter((r) => r && (r.food_name || r.name))
      .map((r) => {
        const unitRaw = String(
          r.basis_unit || r.serving_unit || "100g"
        ).toLowerCase();
        const basisUnit: "100g" | "100ml" | "serving" = unitRaw.includes("ml")
          ? "100ml"
          : unitRaw.includes("serv") || unitRaw.includes("porsi")
          ? "serving"
          : "100g";

        return {
          id: String(r.id),
          name: String(r.food_name || r.name),
          basisUnit,
          servingGrams: Number(
            r.serving_grams || r.serving_size || r.basis_amount || 100
          ),
          metrics: {
            calories: Number(r.calories_kcal ?? r.calories ?? 0),
            proteinG: Number(r.protein_g || 0),
            carbsG: Number(r.carbs_g || 0),
            fatG: Number(r.fat_g || 0),
            fiberG: Number(r.fiber_g || 0),
            sugarG: Number(r.sugar_g || 0),
            sodiumMg: Number(r.sodium_mg || 0),
            waterMl: Number(r.water_ml || 0),
          },
        };
      });
  } catch {
    return [];
  }
}

// ============================================================================
// TYPO & ACTION VERB CLEANER
// ============================================================================
function normalizeUserTypos(rawText: string): string {
  return rawText
    .replace(/\b(makna|mkan|maakn|makn|mkn)\b/gi, "makan")
    .replace(/\b(minmu|mnum|mnm|minm)\b/gi, "minum")
    .replace(/\b(bsok|besk|bsk)\b/gi, "besok")
    .replace(/\b(srapan|sarpan)\b/gi, "sarapan")
    .replace(/\b(aym)\b/gi, "ayam")
    .replace(/\b(nsi|nasgor)\b/gi, (m) =>
      m.toLowerCase() === "nasgor" ? "nasi goreng" : "nasi"
    );
}

function cleanFoodTitleFromVerbsAndTypos(rawTitle: string): string {
  const cleaned = normalizeUserTypos(rawTitle)
    .replace(
      /\b(aku|saya|gue|gw|i|tadi|barusan|lagi|habis|abis|udah|sudah|baru|aja|saja|mau|ingin|makan|makna|mkan|eat|ate|eating|had|minum|minmu|drink|drank|drinking|beli|bought|sarapan|lunch|dinner|breakfast|snack|nyemil|pagi|siang|sore|malam|malem|voice\s*note|meal\s*from\s*photo|photo\s*meal|catat\s*suara\s*ini)\b/gi,
      " "
    )
    .replace(/\(\d+:\d+\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "Detected Dish";

  return cleaned
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

// ============================================================================
// DRINK VOLUME EXTRACTOR
// ============================================================================
function extractDrinkVolumeMl(text: string): {
  volumeMl: number | null;
  badgeLabel: string;
} {
  const lower = text.toLowerCase();

  if (
    /\bseliter\s+setengah\b|\b1[.,]5\s*(?:liter|liters|l|ltr)\b/.test(lower)
  ) {
    return { volumeMl: 1500, badgeLabel: "1.5 L" };
  }
  if (
    /\bsetengah\s+liter\b|\bhalf\s+a?\s*liter\b|\b1\/2\s*(?:liter|l|ltr)\b|\b0[.,]5\s*(?:liter|l|ltr)\b/.test(
      lower
    )
  ) {
    return { volumeMl: 500, badgeLabel: "500 ml" };
  }
  if (
    /\bseliter\b|\bsatu\s+liter\b|\ba\s+liter\b|\bone\s+liter\b/.test(lower)
  ) {
    return { volumeMl: 1000, badgeLabel: "1 L" };
  }
  const literMatch = lower.match(
    /\b(\d+(?:[.,]\d+)?)\s*(?:liter|liters|ltr|l)\b/i
  );
  if (literMatch) {
    const liters = parseFloat(literMatch[1].replace(",", ".")) || 1;
    const ml = Math.round(liters * 1000);
    return { volumeMl: ml, badgeLabel: `${ml} ml` };
  }

  const mlMatch = lower.match(
    /\b(\d+(?:[.,]\d+)?)\s*(?:ml|milliliters?|cc)\b/i
  );
  if (mlMatch) {
    const ml = Math.round(parseFloat(mlMatch[1].replace(",", ".")) || 250);
    return { volumeMl: ml, badgeLabel: `${ml} ml` };
  }

  if (/\bsatu\s+galon\b|\bsegalon\b|\b1\s*gallon\b/.test(lower)) {
    return { volumeMl: 19000, badgeLabel: "19 L" };
  }

  const botolMatch = lower.match(
    /\b(\d+)?\s*(?:se)?(?:botol|bottle|bottles)\b/i
  );
  if (botolMatch || /\bsebotol\b/.test(lower)) {
    const count = botolMatch?.[1] ? parseInt(botolMatch[1], 10) : 1;
    const perBottle =
      lower.includes("besar") || lower.includes("large")
        ? 1500
        : lower.includes("kecil") || lower.includes("small")
        ? 330
        : 600;
    const ml = count * perBottle;
    return { volumeMl: ml, badgeLabel: `${ml} ml` };
  }

  const gelasMatch = lower.match(
    /\b(\d+)\s*(?:gelas|cangkir|cup|cups|glass|glasses)\b/i
  );
  if (
    gelasMatch ||
    /\bsegelas\b|\bsecangkir\b|\ba\s+glass\b|\bone\s+glass\b/.test(lower)
  ) {
    const count = gelasMatch ? parseInt(gelasMatch[1], 10) : 1;
    const perGlass =
      lower.includes("besar") || lower.includes("large")
        ? 350
        : lower.includes("kecil") || lower.includes("small")
        ? 200
        : 250;
    const ml = count * perGlass;
    return {
      volumeMl: ml,
      badgeLabel: `${count} Glass (${ml} ml)`,
    };
  }

  return { volumeMl: null, badgeLabel: "" };
}

function inspectPureWaterOrDrink(
  rawMessage: string,
  nowTimeHm: string
):
  | {
      status: "needs_volume_clarification";
      clarificationPrompt: WaterClarificationData;
    }
  | { status: "complete"; nutrition: ParsedNutritionIntent }
  | null {
  const message = normalizeUserTypos(rawMessage);
  const lower = message.toLowerCase().trim();
  if (!lower) return null;

  const hasSolidFood =
    /\b(nasi|rice|lontong|ketupat|ketoprak|ayam|chicken|bebek|duck|ikan|fish|cumi|squid|udang|shrimp|telur|egg|tempe|tahu|tofu|sate|satay|bakso|baso|mie|noodle|indomie|soto|rawon|rendang|gado|pecel|geprek|salad|roti|bread|bubur|porridge|burger|pizza|pasta|spaghetti|gyoza|ramen|sushi|kentang|potato|jagung|corn|daging|beef|meat|sayur|vegetable|warteg)\b/i.test(
      lower
    );
  if (hasSolidFood) return null;

  const isPlainWater =
    /\b(air\s*putih|air\s*mineral|air\s*bening|air\s*hangat|air\s*dingin|air\s*es|air\s*matang|minum\s*air|beli\s*air|drink\s*water|mineral\s*water|plain\s*water|air\s*seliter|air\s*\d+|aqua|le\s*minerale|ades|vit|cleo|pristine)\b/i.test(
      lower
    ) ||
    (/\b(minum|beli|drink|drank|bought)\b/i.test(lower) &&
      /\b(air|water)\b/i.test(lower));

  if (!isPlainWater) return null;

  const { volumeMl, badgeLabel } = extractDrinkVolumeMl(message);

  if (volumeMl === null) {
    return {
      status: "needs_volume_clarification",
      clarificationPrompt: {
        kind: "water_clarification",
        rawMessage: message,
        detectedDrinkName: "Mineral Water",
        mealCategory: inferMealTimeFromClock(nowTimeHm, lower),
      },
    };
  }

  const cleanTitle =
    volumeMl >= 1000 && volumeMl % 1000 === 0
      ? `Mineral Water (${volumeMl / 1000} L)`
      : `Mineral Water (${volumeMl} ml)`;

  const estimatedPrice =
    volumeMl >= 1000 ? 6000 : volumeMl >= 500 ? 4000 : 3000;

  return {
    status: "complete",
    nutrition: {
      mealTime: inferMealTimeFromClock(nowTimeHm, lower),
      mealTitle: cleanTitle,
      servingBadge: badgeLabel || `${volumeMl} ml`,
      itemsSummary: cleanTitle,
      servingsCount: 1,
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 0,
      waterMl: volumeMl,
      estimatedPriceIdr: estimatedPrice,
      isPureWater: true,
      hasExplicitPortion: true,
    },
  };
}

function extractExplicitTimeWib(message: string): string | null {
  const lower = message.toLowerCase();
  const timeMatch = lower.match(
    /(?:\b(?:jam|pukul|pkl|at)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam|subuh|am|pm)?|\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:wib)?\b)/i
  );
  if (!timeMatch) return null;

  let hh = parseInt(timeMatch[1] || timeMatch[4] || "9", 10);
  const mm = timeMatch[2] || timeMatch[5] || "00";
  const meridiem = (timeMatch[3] || "").toLowerCase();
  if (
    (meridiem === "siang" ||
      meridiem === "sore" ||
      meridiem === "malam" ||
      meridiem === "pm") &&
    hh < 12
  ) {
    hh += 12;
  } else if ((meridiem === "pagi" || meridiem === "am") && hh === 12) {
    hh = 0;
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function extractExplicitPriorityFromText(
  message: string
): "not_important" | "important" | "very_important" | null {
  const lower = message.toLowerCase();
  if (
    /\b(very\s*important|sangat\s*penting|urgent|darurat|wajib|prioritas\s*utama|critical)\b/i.test(
      lower
    )
  ) {
    return "very_important";
  }
  if (
    /\b(not\s*important|tidak\s*penting|kurang\s*penting|santai|opsional|optional|low\s*priority)\b/i.test(
      lower
    )
  ) {
    return "not_important";
  }
  if (/\b(important|penting)\b/i.test(lower)) {
    return "important";
  }
  return null;
}

// ============================================================================
// PREDIKSI HARGA REALISTIS (3 LAPIS: RIWAYAT USER -> AI -> FALLBACK GRAMASI)
// ============================================================================
async function findRecentMealPriceFromHistory(
  mealTitle: string
): Promise<number | null> {
  const clean = mealTitle
    .replace(/\(.*?\)/g, "")
    .trim()
    .toLowerCase();
  if (!clean || clean.length < 3) return null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT amount_idr
       FROM pelita_finance_transactions
       WHERE type = 'Expense'
         AND (LOWER(merchant) LIKE $1 OR LOWER(subtext) LIKE $1)
       ORDER BY created_at DESC
       LIMIT 1;`,
      `%${clean}%`
    );
    const amt = Number(rows[0]?.amount_idr || 0);
    return amt >= 1000 ? amt : null;
  } catch {
    return null;
  }
}

function estimateFallbackPriceFromItems(
  mealTitle: string,
  components: DetectedFoodComponent[]
): number {
  const lower = mealTitle.toLowerCase();
  const active = components.filter((c) => c.enabled !== false);
  const totalGrams = active.reduce((s, c) => s + (c.estimatedGrams || 0), 0);

  if (/\b(telur|egg)\b/i.test(lower) && active.length <= 1) {
    const estEggs = Math.max(1, Math.round((totalGrams || 50) / 50));
    return estEggs * 3000;
  }
  if (
    /\b(pisang|apel|jeruk|buah|tahu|tempe|gorengan|bakwan|mendoan|risol|kerupuk)\b/i.test(
      lower
    ) &&
    active.length <= 1
  ) {
    return Math.max(2000, Math.round(((totalGrams || 50) / 50) * 2000));
  }
  const rounded = Math.round((((totalGrams || 150) / 100) * 5000) / 500) * 500;
  return Math.max(5000, Math.min(35000, rounded));
}

// ============================================================================
// KONVERSI OUTPUT VLM (MULTI-ITEM) -> LOOKUP CURATED TKPI + POSTGRES CATALOG
// ============================================================================
const GENERIC_NON_COUNT_UNITS = new Set([
  "porsi",
  "serving",
  "servings",
  "portion",
  "portions",
  "mangkok",
  "mangkuk",
  "bowl",
  "bowls",
  "piring",
  "plate",
  "plates",
  "dish",
  "item",
  "items",
]);

async function resolveSingleFoodComponent(params: {
  id: string;
  name: string;
  cookingMethodRaw?: string;
  quantity?: number;
  unit?: string;
  estimatedGrams?: number;
  confidence?: number;
  poultryPart?: string | null;
  aiFallbackPer100g?: DetectedFoodComponent["per100gFallback"];
}): Promise<DetectedFoodComponent> {
  const cookingMethod = normalizeCookingMethod(params.cookingMethodRaw);
  const tkpiMatch = findTkpiFoodMatch(
    params.name,
    cookingMethod,
    params.poultryPart || null
  );

  // Unit generik ("porsi", "serving", "bowl", dll.) TIDAK boleh menimpa estimatedGrams dari AI Vision!
  const cleanUnitLower = (params.unit || "").trim().toLowerCase();
  const isSpecificCountUnit =
    cleanUnitLower.length > 0 && !GENERIC_NON_COUNT_UNITS.has(cleanUnitLower);

  let catalogMatch: FoodCatalogEntry | null = null;
  if (!tkpiMatch || isSpecificCountUnit) {
    const preferState =
      cookingMethod === "beverage"
        ? "beverage"
        : cookingMethod === "raw"
        ? "any"
        : "cooked";
    const matches = await searchFoodCatalog(params.name, {
      limit: 2,
      preferState,
    });
    if (matches[0] && matches[0].matchScore >= 0.42) {
      catalogMatch = matches[0];
    }
  }

  let estGrams = 100;
  if (isSpecificCountUnit && catalogMatch) {
    const resolvedUnit = resolveUnitToGrams(
      catalogMatch,
      params.quantity && params.quantity > 0 ? params.quantity : 1,
      params.unit
    );
    estGrams = Math.max(5, resolvedUnit.grams);
  } else if (params.estimatedGrams && Number(params.estimatedGrams) > 0) {
    estGrams = Math.max(5, Math.round(Number(params.estimatedGrams)));
  } else if (tkpiMatch) {
    estGrams = Math.round(
      tkpiMatch.defaultServingGrams *
        (params.quantity && params.quantity > 0 ? params.quantity : 1)
    );
  } else if (catalogMatch) {
    const resolvedUnit = resolveUnitToGrams(
      catalogMatch,
      params.quantity && params.quantity > 0 ? params.quantity : 1,
      params.unit
    );
    estGrams = Math.max(5, resolvedUnit.grams);
  }

  // Batas kewajaran (sanity cap) untuk garnish, taburan, dan sambal/saos
  const lowerCompName = params.name.toLowerCase();
  if (
    /\b(daun\s*bawang|bawang\s*goreng|seledri|parsley|cilantro|scallion|spring\s*onion|green\s*onion|cabai|cabe|chili)\b/i.test(
      lowerCompName
    )
  ) {
    estGrams = Math.min(estGrams, 20);
  } else if (
    /\b(sambal|sambel|kecap|saos|saus|chili\s*sauce|soy\s*sauce|mayo|dressing)\b/i.test(
      lowerCompName
    ) &&
    !/\bbumbu\s*kacang\b/i.test(lowerCompName)
  ) {
    estGrams = Math.min(estGrams, 35);
  }

  const resolvedSource: "tkpi" | "catalog" | "ai_estimate" = tkpiMatch
    ? "tkpi"
    : catalogMatch
    ? "catalog"
    : "ai_estimate";

  const effectivePer100g =
    !tkpiMatch && catalogMatch
      ? {
          calories: catalogMatch.per100g.calories,
          proteinG: catalogMatch.per100g.proteinG,
          carbsG: catalogMatch.per100g.carbsG,
          fatG: catalogMatch.per100g.fatG,
          fiberG: catalogMatch.per100g.fiberG,
          sugarG: catalogMatch.per100g.sugarG,
          sodiumMg: catalogMatch.per100g.sodiumMg,
          waterMl: catalogMatch.per100g.waterMl,
        }
      : params.aiFallbackPer100g;

  return {
    id: params.id,
    name: params.name,
    cookingMethod,
    estimatedGrams: estGrams,
    enabled: true,
    confidence:
      typeof params.confidence === "number" ? params.confidence : 0.85,
    source: resolvedSource,
    matchedCanonicalName:
      tkpiMatch?.canonicalName ||
      (catalogMatch
        ? `${catalogMatch.localName} (${catalogMatch.source})`
        : undefined),
    per100gFallback: effectivePer100g,
  };
}

async function buildNutritionFromAiExtraction(
  raw: AiNutritionRaw,
  nowTimeHm: string,
  originalMessage: string,
  customFoods: CustomFoodReference[]
): Promise<ParsedNutritionIntent> {
  const pureWaterRes = inspectPureWaterOrDrink(originalMessage, nowTimeHm);
  if (pureWaterRes && pureWaterRes.status === "complete") {
    return pureWaterRes.nutrition;
  }

  const mealTime =
    raw.mealTime &&
    ["Breakfast", "Lunch", "Dinner", "Snack"].includes(raw.mealTime)
      ? raw.mealTime
      : inferMealTimeFromClock(nowTimeHm, originalMessage.toLowerCase());

  const cleanTitle = cleanFoodTitleFromVerbsAndTypos(
    raw.mealTitle || "Detected Dish"
  );

  // Sanitizer: jika AI memecah telur utuh menjadi "Putih Telur" + "Kuning Telur",
  // gabungkan kembali menjadi 1 item "Telur Ayam Rebus" agar tidak terhitung 2x lipat.
  let normalizedRawItems: AiFoodItemRaw[] = Array.isArray(raw.items)
    ? [...raw.items]
    : [];
  const eggWhiteIdx = normalizedRawItems.findIndex((it) =>
    /\b(putih\s*telur|egg\s*white)\b/i.test(String(it?.name || ""))
  );
  const eggYolkIdx = normalizedRawItems.findIndex((it) =>
    /\b(kuning\s*telur|egg\s*yolk)\b/i.test(String(it?.name || ""))
  );
  if (eggWhiteIdx !== -1 && eggYolkIdx !== -1) {
    const wGrams =
      Number(normalizedRawItems[eggWhiteIdx].estimatedGrams) || 50;
    const yGrams = Number(normalizedRawItems[eggYolkIdx].estimatedGrams) || 50;
    const combinedEggGrams =
      Math.abs(wGrams - yGrams) <= 10 && wGrams >= 80
        ? wGrams
        : Math.round(wGrams + yGrams);

    normalizedRawItems = normalizedRawItems.filter(
      (_, idx) => idx !== eggWhiteIdx && idx !== eggYolkIdx
    );
    normalizedRawItems.unshift({
      name: "Telur Ayam Rebus",
      cookingMethod: "boiled",
      estimatedGrams: Math.max(40, combinedEggGrams),
      confidence: 0.9,
    });
  }

  let components: DetectedFoodComponent[] = [];

  if (normalizedRawItems.length > 0) {
    const validRawItems = normalizedRawItems.filter(
      (it) => it && String(it.name || "").trim().length > 0
    );
    components = await Promise.all(
      validRawItems.map((it, idx) =>
        resolveSingleFoodComponent({
          id: `comp-${idx}-${Date.now().toString(36)}`,
          name: String(it.name).trim(),
          cookingMethodRaw: it.cookingMethod,
          quantity: it.quantity ? Number(it.quantity) : undefined,
          unit: it.unit ? String(it.unit).trim() : undefined,
          estimatedGrams: it.estimatedGrams
            ? Number(it.estimatedGrams)
            : undefined,
          confidence:
            typeof it.confidence === "number" ? it.confidence : 0.85,
          poultryPart: raw.detectedPoultryPart || null,
          aiFallbackPer100g: {
            calories: it.per100gCalories,
            proteinG: it.per100gProteinG,
            carbsG: it.per100gCarbsG,
            fatG: it.per100gFatG,
            fiberG: it.per100gFiberG,
            sugarG: it.per100gSugarG,
            sodiumMg: it.per100gSodiumMg,
            waterMl: it.per100gWaterMl,
          },
        })
      )
    );
  } else if (cleanTitle && cleanTitle !== "Detected Dish") {
    const count = Math.max(0.25, Number(raw.servingsCount) || 1);
    const to100 = 100 / 180;
    const singleComp = await resolveSingleFoodComponent({
      id: `comp-0-${Date.now().toString(36)}`,
      name: cleanTitle,
      cookingMethodRaw: "raw",
      quantity: count,
      unit: raw.servingUnitLabel || undefined,
      poultryPart: raw.detectedPoultryPart || null,
      aiFallbackPer100g:
        raw.perServingCalories !== undefined
          ? {
              calories: Math.round(
                (Number(raw.perServingCalories) || 220) * to100
              ),
              proteinG: Number(raw.perServingProteinG || 10) * to100,
              carbsG: Number(raw.perServingCarbsG || 25) * to100,
              fatG: Number(raw.perServingFatG || 8) * to100,
              fiberG: Number(raw.perServingFiberG || 2) * to100,
              sugarG: Number(raw.perServingSugarG || 2) * to100,
              sodiumMg: Math.round(
                (Number(raw.perServingSodiumMg) || 250) * to100
              ),
              waterMl: Math.round(
                (Number(raw.perServingWaterMl) || 0) * to100
              ),
            }
          : undefined,
    });
    components = [singleComp];
  }

  const calc = calculateMultiItemNutrition({
    components,
    portionChoice: "medium",
    poultryPart: raw.detectedPoultryPart || null,
    userNote: originalMessage,
    customFoods,
  });

  const explicitDrink = extractDrinkVolumeMl(originalMessage);
  const finalWaterMl =
    explicitDrink.volumeMl !== null
      ? explicitDrink.volumeMl
      : calc.totals.waterMl;

  // Estimasi harga 3 lapis: Riwayat Finance -> Prediksi AI -> Fallback Gramasi
  const historyPrice = await findRecentMealPriceFromHistory(cleanTitle);
  const aiPrice = Number(raw.estimatedPriceIdr || raw.perServingPriceIdr || 0);
  const realisticPriceIdr =
    historyPrice ??
    (aiPrice >= 1000 && aiPrice <= 500000
      ? Math.round(aiPrice / 500) * 500
      : estimateFallbackPriceFromItems(cleanTitle, components));

  return {
    isImageUnclear: Boolean(raw.isImageUnclear),
    unclearReason: raw.unclearReason ? String(raw.unclearReason) : undefined,
    mealTime,
    mealTitle: cleanTitle,
    servingBadge: "Medium (Sedang)",
    itemsSummary: calc.itemsSummary || cleanTitle,
    servingsCount: Math.max(0.25, Number(raw.servingsCount) || 1),
    calories: calc.totals.calories,
    proteinG: calc.totals.proteinG,
    carbsG: calc.totals.carbsG,
    fatG: calc.totals.fatG,
    fiberG: calc.totals.fiberG,
    sugarG: calc.totals.sugarG,
    sodiumMg: calc.totals.sodiumMg,
    waterMl: finalWaterMl,
    estimatedPriceIdr: realisticPriceIdr,
    detectedComponents: components,
    isPureWater: Boolean(raw.isPureWater),
    hasExplicitPortion: raw.hasExplicitPortion,
    isPoultry: raw.isPoultry,
    hasExplicitPoultryPart: raw.hasExplicitPoultryPart,
    detectedPoultryPart: raw.detectedPoultryPart,
    hasExplicitDrink: raw.hasExplicitDrink,
  };
}

// ============================================================================
// NUTRITION CLARIFICATION & PHOTO REVIEW BUILDER
// ============================================================================
function checkNeedsMealClarification(
  message: string,
  hasAttachment: boolean,
  nutritionIntent: ParsedNutritionIntent,
  nowTimeHm: string,
  attachmentDataUrl?: string | null
): NutritionClarificationData | null {
  if (inspectPureWaterOrDrink(message, nowTimeHm)) return null;

  const lower = `${normalizeUserTypos(message)} ${
    nutritionIntent.mealTitle
  } ${nutritionIntent.itemsSummary}`.toLowerCase();

  // Abaikan frasa yang mengandung "ayam/bebek" tapi BUKAN potongan daging unggas bertulang
  const cleanedForPoultryCheck = lower.replace(
    /\b(telur\s*(?:ayam|bebek|asin|puyuh)|(?:chicken|duck)\s*eggs?|kuah\s*kaldu\s*ayam|kaldu\s*ayam|nugget\s*ayam|sosis\s*ayam|bakso\s*ayam|abon\s*ayam|mie\s*ayam|mi\s*ayam|bubur\s*ayam|soto\s*ayam|daging\s*ayam\s*suwir|ayam\s*suwir|ayam\s*kecap|ayam\s*cincang|topping\s*ayam|risol\s*ayam|dimsum\s*ayam)\b/gi,
    " "
  );

  const poultryMatch = cleanedForPoultryCheck.match(
    /\b(ayam|chicken|bebek|duck)\b/i
  );
  const isPoultry = Boolean(
    poultryMatch ||
      (nutritionIntent.isPoultry &&
        /\b(ayam|chicken|bebek|duck)\b/i.test(cleanedForPoultryCheck))
  );
  const hasExplicitPoultryPart =
    Boolean(nutritionIntent.hasExplicitPoultryPart) ||
    /\b(dada|paha\s*atas|paha\s*bawah|paha|sayap|wing|wings|breast|thigh|drumstick|ceker|kepala|ati|ampela|fillet)\b/i.test(
      lower
    );

  const rawPoultry = (poultryMatch?.[1] || "chicken").toLowerCase();
  const poultryType: "chicken" | "duck" =
    rawPoultry === "bebek" || rawPoultry === "duck" ? "duck" : "chicken";

  if (hasAttachment) {
    return {
      kind: "nutrition_clarification",
      rawMessage: message,
      detectedFoodName: cleanFoodTitleFromVerbsAndTypos(
        nutritionIntent.mealTitle || "Detected Dish"
      ),
      mealCategory:
        nutritionIntent.mealTime || inferMealTimeFromClock(nowTimeHm, lower),
      needsPortion: true,
      initialPortion: "Medium (Sedang)",
      needsPoultryPart: isPoultry && !hasExplicitPoultryPart,
      poultryType,
      initialPoultryPart: nutritionIntent.detectedPoultryPart || "Breast",
      needsDrink: true,
      initialHasDrink: false,
      initialDrinkGlasses: 1,
      initialDrinkSize: "large",
      isFromPhoto: true,
      isEstimate: true,
      isUnclearPhoto: Boolean(nutritionIntent.isImageUnclear),
      unclearReason: nutritionIntent.unclearReason,
      photoDataUrl: attachmentDataUrl || null,
      initialUserNote: message || "",
      detectedComponents: nutritionIntent.detectedComponents || [],
      aiBaseNutrition: {
        calories: nutritionIntent.calories,
        proteinG: nutritionIntent.proteinG,
        carbsG: nutritionIntent.carbsG,
        fatG: nutritionIntent.fatG,
        fiberG: nutritionIntent.fiberG,
        sugarG: nutritionIntent.sugarG,
        sodiumMg: nutritionIntent.sodiumMg,
        waterMl: nutritionIntent.waterMl,
        estimatedPriceIdr: nutritionIntent.estimatedPriceIdr,
        itemsSummary: nutritionIntent.itemsSummary,
      },
    };
  }

  const hasExplicitPortion =
    Boolean(nutritionIntent.hasExplicitPortion) ||
    /(\b\d+(?:[.,]\d+)?\s*(?:porsi|serving|servings|piring|plate|potong|piece|pieces|gram|gr|g|bungkus|pack|mangkok|bowl|butir|tusuk|skewer|lusin|cup|gelas|botol|liter|ml|centong|lembar|slice|slices)\b|\bsetengah\s*porsi\b|\b1\/2\s*(?:porsi|serving)\b|\bsatu\s*porsi\b|\bseporsi\b|\b(sedikit|sedang|banyak)\b)/i.test(
      lower
    );

  const hasExplicitDrink =
    Boolean(nutritionIntent.hasExplicitDrink) ||
    /\b(minum|drink|water|air\s*putih|air\s*mineral|es\s*teh|iced\s*tea|teh|tea|jus|juice|kopi|coffee|susu|milk|\d+\s*(?:gelas|glass|glasses)|\d+\s*ml|seliter|liter|tanpa\s*minum|tidak\s*minum|nggak\s*minum|ga\s*minum|no\s*drink)\b/i.test(
      lower
    );

  const needsPortion = !hasExplicitPortion;
  const needsPoultryPart = isPoultry && !hasExplicitPoultryPart;
  const needsDrink = !hasExplicitDrink;

  if (!needsPortion && !needsPoultryPart && !needsDrink) {
    return null;
  }

  return {
    kind: "nutrition_clarification",
    rawMessage: message,
    detectedFoodName: cleanFoodTitleFromVerbsAndTypos(
      nutritionIntent.mealTitle
    ),
    mealCategory: inferMealTimeFromClock(nowTimeHm, lower),
    needsPortion,
    initialPortion: "Medium (Sedang)",
    needsPoultryPart,
    poultryType,
    initialPoultryPart: "Breast",
    needsDrink,
    initialHasDrink: false,
    initialDrinkGlasses: 1,
    initialDrinkSize: "large",
    isEstimate: false,
    initialUserNote: "",
    detectedComponents: nutritionIntent.detectedComponents || [],
    aiBaseNutrition: {
      calories: nutritionIntent.calories,
      proteinG: nutritionIntent.proteinG,
      carbsG: nutritionIntent.carbsG,
      fatG: nutritionIntent.fatG,
      fiberG: nutritionIntent.fiberG,
      sugarG: nutritionIntent.sugarG,
      sodiumMg: nutritionIntent.sodiumMg,
      waterMl: nutritionIntent.waterMl,
      estimatedPriceIdr: nutritionIntent.estimatedPriceIdr,
      itemsSummary: nutritionIntent.itemsSummary,
    },
  };
}

function normalizeAndCalculateFinanceIntent(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rawFinance: any
): ParsedFinanceIntent | null {
  if (!rawFinance || typeof rawFinance !== "object") return null;

  const isImageUnclear = Boolean(rawFinance.isImageUnclear);
  const unclearReason = rawFinance.unclearReason
    ? String(rawFinance.unclearReason).trim()
    : "";

  const rawItems = Array.isArray(rawFinance.receiptItems)
    ? rawFinance.receiptItems
    : [];
  const receiptItems: ReceiptLineItem[] = rawItems
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((item: any) => {
      const name = String(item?.name || "").trim();
      const qty = Math.max(1, Number(item?.qty) || 1);
      const unitPriceIdr = Math.max(
        0,
        Math.round(Number(item?.unitPriceIdr) || 0)
      );
      const rawSub = Math.round(Number(item?.subtotalIdr) || 0);
      const subtotalIdr = rawSub > 0 ? rawSub : qty * unitPriceIdr;
      return { name, qty, unitPriceIdr, subtotalIdr };
    })
    .filter((it: ReceiptLineItem) => it.name.length > 0);

  const itemsSum = receiptItems.reduce((acc, it) => acc + it.subtotalIdr, 0);
  const taxOrFeeIdr = Math.max(
    0,
    Math.round(Number(rawFinance.taxOrFeeIdr) || 0)
  );
  const discountIdr = Math.max(
    0,
    Math.round(Number(rawFinance.discountIdr) || 0)
  );

  const calculatedFromItems =
    itemsSum > 0 ? Math.max(0, itemsSum + taxOrFeeIdr - discountIdr) : 0;
  const rawAmount = Math.max(0, Math.round(Number(rawFinance.amountIdr) || 0));
  const finalAmountIdr =
    calculatedFromItems > 0 ? calculatedFromItems : rawAmount;

  let itemsCalculationSummary = "";
  if (receiptItems.length > 0) {
    const itemStrings = receiptItems.map(
      (it) =>
        `${it.qty > 1 ? `${it.qty}x ` : ""}${it.name} (${formatIdrPlain(
          it.subtotalIdr
        )})`
    );
    if (taxOrFeeIdr > 0) {
      itemStrings.push(`Tax/Fee (${formatIdrPlain(taxOrFeeIdr)})`);
    }
    if (discountIdr > 0) {
      itemStrings.push(`-Discount (${formatIdrPlain(discountIdr)})`);
    }
    itemsCalculationSummary = itemStrings.join(" + ");
  }

  return {
    isImageUnclear,
    unclearReason,
    type: rawFinance.type === "Income" ? "Income" : "Expense",
    amountIdr: finalAmountIdr,
    merchant: String(rawFinance.merchant || "Receipt / Expense").trim(),
    category: String(rawFinance.category || "Shopping").trim(),
    walletHint: rawFinance.walletHint
      ? String(rawFinance.walletHint).trim()
      : undefined,
    receiptItems,
    taxOrFeeIdr,
    discountIdr,
    itemsCalculationSummary,
  };
}

// ============================================================================
// HYBRID AI ENGINE CALLER (GOOGLE AI STUDIO PRIMARY / LOCAL OLLAMA FALLBACK)
// ============================================================================
async function callPelitaAiEngine(params: {
  userEmail: string;
  message: string;
  imageDataUrl?: string | null;
  audioDataUrl?: string | null;
  todayIso: string;
  nowTimeHm: string;
  walletNames: string[];
  customFoods: CustomFoodReference[];
}): Promise<{ extraction: UnifiedAiExtraction; engineLabel: string } | null> {
  const {
    userEmail,
    message,
    imageDataUrl,
    audioDataUrl,
    todayIso,
    nowTimeHm,
    walletNames,
    customFoods,
  } = params;

  const normalizedMessage = normalizeUserTypos(message);

  if (!normalizedMessage.trim() && !imageDataUrl) {
    return null;
  }

  const aiCfg = await getServerAiEngineConfig(userEmail);
  const activeModelKey = aiCfg.googleApiKey
    ? `google:${aiCfg.googleModel}`
    : `local:${aiCfg.localModel}`;
  const cacheKey = computeMediaCacheKey(
    activeModelKey,
    imageDataUrl,
    audioDataUrl,
    normalizedMessage
  );
  if (cacheKey && multimodalAnalysisCache.has(cacheKey)) {
    const cached = multimodalAnalysisCache.get(cacheKey);
    if (cached) {
      return JSON.parse(JSON.stringify(cached));
    }
  }

  const tomorrowIso = shiftDateIso(todayIso, 1);
  const dayAfterTomorrowIso = shiftDateIso(todayIso, 2);

  const systemPrompt = `You are PELITA AI, a deterministic Personal Life Assistant for Nutrition, Finance, and Schedule.
Current time: Today=${todayIso}, Tomorrow=${tomorrowIso}, DayAfter=${dayAfterTomorrowIso}, Clock=${nowTimeHm} WIB.
Wallets: ${walletNames.length > 0 ? walletNames.join(", ") : "Cash Wallet"}.

Classify the input into ONE "intentType": "nutrition" | "finance" | "schedule" | "chat".
- "chat": greetings ("hai", "hello"), random questions, or non-food/non-receipt/non-agenda images (blank screen, selfie, landscape, meme).
- "nutrition": food/drink text or photo.
  CRITICAL RULES FOR FOOD:
  1. Decompose composite meals into distinct dish components inside "nutrition.items[]".
  2. NEVER split a whole or halved single food into anatomical parts (e.g., do NOT split boiled eggs into "Putih Telur" and "Kuning Telur"; log as ONE item "Telur Ayam Rebus").
  3. Count halved/sliced items accurately: 4 boiled egg halves = 2 whole eggs ≈ 100g total (50g per whole egg), NOT 4 eggs or 200g.
  4. For PHOTO analysis, ALWAYS set "unit": "" (empty string) and provide realistic visual "estimatedGrams" per component inside one bowl/plate:
     - Main carb (noodles/rice): 120–180g
     - Protein topping in mixed bowl (e.g., ayam kecap/suwir on mie ayam): 50–80g (NOT 150g!)
     - Side greens (sawi/selada/tauge): 25–50g
     - Garnish/condiments (daun bawang, bawang goreng, sambal): 5–20g (NEVER 100–150g!)
     - Clear soup/broth (kuah kaldu): 120–180g (~18 kcal/100g)
     Example Mie Ayam: Mie Kuning 150g, Ayam Kecap 60g, Sawi Hijau 40g, Daun Bawang 10g, Kuah Kaldu Ayam 150g.
     Only fill "quantity" and "unit" when user explicitly writes specific count units in TEXT (e.g., "2 butir", "1 centong", "2 slices").
  5. Set "isPoultry": true ONLY for bone-in chicken/duck meat cuts (fried/grilled chicken or duck). Eggs ("telur ayam/bebek"), mie ayam, ayam kecap/suwir, kuah kaldu ayam, soto ayam, or nuggets are NEVER poultry cuts (isPoultry: false).
  6. Do NOT invent rice if not visible or if user wrote "tanpa nasi"/"without rice".
  7. Estimate "estimatedPriceIdr" realistically using typical Indonesian market/warung prices (e.g., 2 boiled eggs = 6000, mie ayam = 15000, rice + fried chicken = 18000, ketoprak = 15000, cafe latte = 28000).
  8. Use clear Indonesian or English food names and provide realistic fallback "per100gCalories", "per100gProteinG", "per100gCarbsG", "per100gFatG" for each item.
- "finance": expense/income text or receipt/bill photo. Extract merchant, each line item into "receiptItems[]", tax/discount, and exact total "amountIdr". If blurry/unreadable, set "isImageUnclear": true.
- "schedule": meeting/agenda/workout text or WhatsApp/calendar screenshot. Extract title, dateIso (YYYY-MM-DD), timeWib (HH:mm). Set "hasExplicitPriority": false unless priority is stated.

Return ONLY valid JSON:
{
  "intentType": "chat" | "nutrition" | "finance" | "schedule",
  "reply": "Short helpful response matching user language or English",
  "nutrition": {
    "isImageUnclear": false,
    "unclearReason": "",
    "mealTime": "Breakfast" | "Lunch" | "Dinner" | "Snack",
    "mealTitle": "Specific Dish Name",
    "hasExplicitPortion": false,
    "isPoultry": false,
    "hasExplicitPoultryPart": false,
    "detectedPoultryPart": "",
    "hasExplicitDrink": false,
    "isPureWater": false,
    "estimatedPriceIdr": 15000,
    "items": [
      {
        "name": "Component Name",
        "cookingMethod": "steamed" | "boiled" | "fried" | "grilled" | "stir_fried" | "raw" | "sauce" | "baked" | "beverage",
        "quantity": 1,
        "unit": "",
        "estimatedGrams": 150,
        "confidence": 0.85,
        "per100gCalories": 138,
        "per100gProteinG": 4.5,
        "per100gCarbsG": 25.2,
        "per100gFatG": 2.1,
        "per100gFiberG": 1.2,
        "per100gSugarG": 0.6,
        "per100gSodiumMg": 240
      }
    ]
  } | null,
  "finance": {
    "isImageUnclear": false,
    "unclearReason": "",
    "type": "Expense" | "Income",
    "merchant": "Merchant Name",
    "category": "Food & drinks" | "Shopping" | "Transport" | "Work / Freelance" | "Bills",
    "walletHint": "",
    "receiptItems": [{"name": "Item", "qty": 1, "unitPriceIdr": 15000, "subtotalIdr": 15000}],
    "taxOrFeeIdr": 0,
    "discountIdr": 0,
    "amountIdr": 15000
  } | null,
  "schedule": {
    "isImageUnclear": false,
    "unclearReason": "",
    "title": "Agenda Title",
    "description": "Short note",
    "dateIso": "YYYY-MM-DD",
    "timeWib": "HH:mm",
    "hasExplicitDate": true,
    "hasExplicitTime": true,
    "hasExplicitPriority": false,
    "priority": "not_important" | "important" | "very_important"
  } | null
}`;

  try {
    const userPrompt = imageDataUrl
      ? `Analyze this image carefully${
          normalizedMessage ? ` with user note: "${normalizedMessage}"` : ""
        }. If it is food, identify each visible dish component into nutrition.items[] with realistic per-component estimatedGrams (leave unit as ""; toppings 50-80g, greens 25-50g, garnishes 5-20g, broth 120-180g; do NOT split a whole egg into white & yolk) and realistic Indonesian estimatedPriceIdr. Return JSON only.`
      : normalizedMessage || "Analyze this message and return JSON only.";

    const aiRes = await callHybridAiEngine({
      userEmail,
      systemPrompt,
      userPrompt,
      imageDataUrl,
      expectJson: true,
      maxTokens: 2500,
    });

    const rawJsonText = aiRes.text || "";
    if (!rawJsonText) return null;

    const withoutThink = rawJsonText
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const jsonMatch = withoutThink.match(/\{[\s\S]*\}/);
    const cleanedJson = jsonMatch ? jsonMatch[0] : withoutThink;
    const parsed = JSON.parse(cleanedJson);

    if (parsed.intentType === "chat") {
      const chatResult: UnifiedAiExtraction = {
        intentType: "chat",
        reply:
          String(parsed.reply || "").trim() ||
          "Hello! How can I help you log your meals, water intake, expenses, or schedule today?",
        nutrition: null,
        finance: null,
        schedule: null,
      };
      const wrapped = { extraction: chatResult, engineLabel: aiRes.engineLabel };
      if (cacheKey) multimodalAnalysisCache.set(cacheKey, wrapped);
      return wrapped;
    }

    let computedNutrition: ParsedNutritionIntent | null = null;
    if (
      parsed.nutrition &&
      (parsed.nutrition.mealTitle ||
        (Array.isArray(parsed.nutrition.items) &&
          parsed.nutrition.items.length > 0) ||
        parsed.nutrition.isImageUnclear)
    ) {
      computedNutrition = await buildNutritionFromAiExtraction(
        parsed.nutrition as AiNutritionRaw,
        nowTimeHm,
        normalizedMessage,
        customFoods
      );
    }

    const computedFinance = normalizeAndCalculateFinanceIntent(parsed.finance);

    const finalExtraction: UnifiedAiExtraction = {
      intentType: parsed.intentType || "chat",
      reply: String(parsed.reply || ""),
      nutrition: computedNutrition,
      finance: computedFinance,
      schedule: parsed.schedule || null,
    };

    const wrapped = {
      extraction: finalExtraction,
      engineLabel: aiRes.engineLabel,
    };

    if (cacheKey) {
      multimodalAnalysisCache.set(cacheKey, wrapped);
    }

    return wrapped;
  } catch (err) {
    console.error("[callPelitaAiEngine] Error:", err);
    return null;
  }
}

// ============================================================================
// RUPIAH EXTRACTOR & SMART OFFLINE FALLBACK
// ============================================================================
function extractRupiahAmount(text: string): number | null {
  const lower = text.toLowerCase();
  if (/\bgoceng\b/.test(lower)) return 5000;
  if (/\b(ceban|seceng)\b/.test(lower)) return 10000;
  if (/\b(goban|gocap)\b/.test(lower)) return 50000;
  if (/\bcepek\b/.test(lower)) return 100000;

  const jtMatch = lower.match(/\b([0-9]+(?:[.,][0-9]+)?)\s*(juta|jt)\b/i);
  if (jtMatch) {
    const num = parseFloat(jtMatch[1].replace(",", "."));
    if (!isNaN(num) && num > 0) return Math.round(num * 1_000_000);
  }
  const kMatch = lower.match(/\b([0-9]+(?:[.,][0-9]+)?)\s*(rb|ribu|k)\b/i);
  if (kMatch) {
    const num = parseFloat(kMatch[1].replace(",", "."));
    if (!isNaN(num) && num > 0) return Math.round(num * 1000);
  }
  const rpMatch = lower.match(/rp\.?\s*([0-9]+(?:[.,][0-9]{3})*)/i);
  if (rpMatch) {
    const cleaned = rpMatch[1].replace(/[.,]/g, "");
    const val = parseInt(cleaned, 10);
    if (!isNaN(val) && val > 0) return val;
  }
  return null;
}

async function parseOfflineFallback(
  rawMessage: string,
  nowTimeHm: string,
  todayIso: string,
  hasAttachment: boolean,
  customFoods: CustomFoodReference[],
  isBlankOrSolidImage = false,
  attachmentName = "",
  hasAudioAttachment = false
): Promise<UnifiedAiExtraction> {
  const message = normalizeUserTypos(rawMessage);
  const lower = message.toLowerCase().trim();
  const explicitRupiah = extractRupiahAmount(message);

  if (hasAttachment && isBlankOrSolidImage && !lower) {
    return {
      intentType: "chat",
      reply:
        "This image appears blank or solid-colored, so no food, receipt/bill, or agenda was detected. Please upload a clear image!",
      nutrition: null,
      finance: null,
      schedule: null,
    };
  }

  if (hasAudioAttachment && !lower) {
    return {
      intentType: "chat",
      reply:
        "I couldn't transcribe that voice note. Please make sure the local pelita-whisper service is running and try speaking a bit closer to the microphone.",
      nutrition: null,
      finance: null,
      schedule: null,
    };
  }

  if (hasAttachment && !lower) {
    const nameLower = attachmentName.toLowerCase();
    if (
      /\b(struk|receipt|bill|invoice|nota|transfer|qris|bayar)\b/i.test(
        nameLower
      )
    ) {
      return {
        intentType: "finance",
        reply:
          "I detected a receipt/bill image, but some details couldn't be read automatically. Please verify or enter the merchant and total amount below to save it:",
        nutrition: null,
        finance: {
          isImageUnclear: true,
          unclearReason:
            "Could not read all line item prices clearly from the image. Please confirm the merchant and total amount below.",
          type: "Expense",
          amountIdr: 0,
          merchant: "",
          category: "Shopping",
          receiptItems: [],
        },
        schedule: null,
      };
    }
    if (
      /\b(jadwal|agenda|rapat|meeting|whatsapp|wa|zoom|kelas|schedule)\b/i.test(
        nameLower
      )
    ) {
      return {
        intentType: "schedule",
        reply:
          "I detected an agenda screenshot. Please confirm the agenda name, time, and how important it is below before saving:",
        nutrition: null,
        finance: null,
        schedule: {
          isImageUnclear: true,
          unclearReason:
            "Please confirm the agenda title, time, and priority below.",
          title: "Meeting Agenda",
          description: "From uploaded screenshot",
          dateIso: todayIso,
          timeWib: "09:00",
          hasExplicitDate: false,
          hasExplicitTime: false,
          hasExplicitPriority: false,
          priority: "important",
        },
      };
    }

    return {
      intentType: "nutrition",
      reply:
        "Please confirm the dish name, add any note (e.g., 'Without rice'), and select the portion below before saving:",
      nutrition: {
        isImageUnclear: true,
        unclearReason:
          "Please verify the dish name and add a note if needed (e.g., 'Without rice') before saving to Nutrition.",
        mealTime: inferMealTimeFromClock(nowTimeHm, ""),
        mealTitle: "",
        servingBadge: "Medium (Sedang)",
        itemsSummary: "",
        servingsCount: 1,
        calories: 240,
        proteinG: 18,
        carbsG: 20,
        fatG: 10,
        fiberG: 2,
        sugarG: 2,
        sodiumMg: 380,
        waterMl: 0,
        estimatedPriceIdr: 15000,
        detectedComponents: [],
      },
      finance: null,
      schedule: null,
    };
  }

  // 1. Schedule keywords
  const isScheduleActivity =
    /\b(jadwal|schedule|agenda|kelas|class|remedial|kuliah|lecture|meeting|rapat|kepanitiaan|panitia|deadline|tugas|assignment|ujian|exam|presentasi|bimbingan|praktikum|sidang|seminar|lari|run|running|jogging|olahraga|workout|gym|fitness|renang|swim|futsal|badminton|sepak\s*bola|basket|sepeda|cycling|nongkrong|hangout|ketemu|janji|appointment|acara|dokter|belajar|study)\b/i.test(
      lower
    ) ||
    (/\b(besok|tomorrow|lusa|nanti\s*(?:pagi|siang|sore|malam))\b/i.test(
      lower
    ) &&
      !/\b(makan|minum|sarapan|lunch|dinner|eat|drink)\b/i.test(lower));

  if (isScheduleActivity) {
    let targetDate = todayIso;
    if (lower.includes("lusa")) {
      targetDate = shiftDateIso(todayIso, 2);
    } else if (lower.includes("besok") || lower.includes("tomorrow")) {
      targetDate = shiftDateIso(todayIso, 1);
    }

    const explicitTime = extractExplicitTimeWib(message);
    const explicitPriority = extractExplicitPriorityFromText(message);

    const cleanTitle =
      message
        .replace(
          /\b(aku|saya|gue|gw|i|tolong|please|ingatkan|remind|buatkan|catat|jadwal|schedule|agenda|besok|tomorrow|lusa|hari\s*ini|today|nanti|mau|akan|want\s*to|ada|have\s*a|jam|pukul|pkl|at|pagi|siang|sore|malam|wib|very\s*important|not\s*important|important|sangat\s*penting|tidak\s*penting|penting)\b/gi,
          " "
        )
        .replace(/\b([01]?[0-9]|2[0-3])(?:[:.][0-5][0-9])?\b/g, " ")
        .replace(/\s+/g, " ")
        .trim() || "Scheduled Activity";

    const translatedTitle = cleanTitle
      .replace(/\blari\b/gi, "Running")
      .replace(/\bkelas\b/gi, "Class")
      .replace(/\brapat\s+kepanitiaan\b/gi, "Committee Meeting")
      .replace(/\brapat\b/gi, "Meeting");

    const formattedTitle = translatedTitle
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");

    return {
      intentType: "schedule",
      reply: "",
      nutrition: null,
      finance: null,
      schedule: {
        title: formattedTitle,
        description: "Scheduled via PELITA AI",
        dateIso: targetDate,
        timeWib: explicitTime || "09:00",
        hasExplicitDate: /\b(besok|tomorrow|lusa|hari\s*ini|today)\b/i.test(
          lower
        ),
        hasExplicitTime: Boolean(explicitTime),
        hasExplicitPriority: Boolean(explicitPriority),
        priority: explicitPriority || "important",
      },
    };
  }

  // 2. Food / drink keywords (memakai TKPI + PostgreSQL pelita_food_catalog)
  const hasRealFoodOrDrinkIndicator =
    /\b(makan|eat|ate|minum|drink|drank|sarapan|lunch|dinner|breakfast|nyemil|cemilan|snack|nasi|rice|lontong|ketoprak|ayam|chicken|bebek|duck|ikan|fish|cumi|squid|udang|shrimp|telur|egg|tempe|tahu|tofu|sate|satay|bakso|baso|mie|noodle|indomie|soto|rawon|rendang|gado|pecel|geprek|salad|roti|bread|bubur|burger|pizza|pasta|spaghetti|gyoza|ramen|sushi|kentang|jagung|daging|sayur|warteg|kopi|coffee|teh|tea|susu|milk|jus|juice|boba|martabak|gorengan|pisang|apel|buah|seblak|dimsum|siomay|batagor)\b/i.test(
      lower
    );

  if (hasRealFoodOrDrinkIndicator) {
    const strippedText = message
      .replace(/rp\.?\s*[0-9.,]+(\s*(rb|ribu|k|jt|juta))?/gi, "")
      .replace(/\b([0-9]+)\s*(rb|ribu|k|jt|juta)\b/gi, "")
      .trim();

    const unitMatch = strippedText.match(
      /\b(\d+(?:[.,]\d+)?)\s*(butir|potong|centong|porsi|mangkok|piring|gelas|botol|tusuk|lembar|buah|keping|slice|slices|cup|cups|piece|pieces|g|gr|gram|ml)\b/i
    );
    const parsedQty = unitMatch
      ? parseFloat(unitMatch[1].replace(",", "."))
      : undefined;
    const parsedUnit = unitMatch ? unitMatch[2] : undefined;

    const titleWithoutUnit = unitMatch
      ? strippedText.replace(unitMatch[0], " ").trim()
      : strippedText;
    const titleCaseFood = cleanFoodTitleFromVerbsAndTypos(
      titleWithoutUnit || "Meal"
    );

    const nutrition = await buildNutritionFromAiExtraction(
      {
        mealTime: inferMealTimeFromClock(nowTimeHm, lower),
        mealTitle: titleCaseFood,
        servingsCount: parsedQty || 1,
        servingUnitLabel: parsedUnit,
        hasExplicitPortion: Boolean(unitMatch),
        items: [
          {
            name: titleCaseFood,
            quantity: parsedQty || 1,
            unit: parsedUnit,
          },
        ],
      },
      nowTimeHm,
      message,
      customFoods
    );

    return {
      intentType: "nutrition",
      reply: "",
      nutrition,
      finance:
        explicitRupiah && explicitRupiah > 0
          ? {
              type: "Expense",
              amountIdr: explicitRupiah,
              merchant: nutrition.mealTitle,
              category: "Food & drinks",
            }
          : null,
      schedule: null,
    };
  }

  // 3. Finance transaction
  const hasFinanceKeyword =
    /\b(beli|bayar|belanja|topup|top\s*up|transfer|tagihan|listrik|air\s*pdam|wifi|internet|bensin|parkir|grab|gojek|gaji|salary|income|pemasukan|struk|nota|bill|receipt)\b/i.test(
      lower
    );

  if ((explicitRupiah && explicitRupiah > 0) || hasFinanceKeyword) {
    const isIncome =
      lower.includes("gaji") ||
      lower.includes("salary") ||
      lower.includes("income") ||
      lower.includes("pemasukan") ||
      lower.includes("dividen");
    return {
      intentType: "finance",
      reply: "",
      nutrition: null,
      finance: {
        isImageUnclear: !explicitRupiah || explicitRupiah <= 0,
        unclearReason:
          !explicitRupiah || explicitRupiah <= 0
            ? "Please enter the transaction amount in IDR to complete this record."
            : "",
        type: isIncome ? "Income" : "Expense",
        amountIdr: explicitRupiah || 0,
        merchant:
          message
            .replace(/rp\.?\s*[0-9.,]+(\s*(rb|ribu|k|jt|juta))?/gi, "")
            .trim()
            .slice(0, 36) || "Transaction",
        category: isIncome ? "Work / Freelance" : "Shopping",
      },
      schedule: null,
    };
  }

  // 4. General chat fallback
  const isGreeting =
    /\b(hai|halo|hello|hi|hey|pagi|siang|sore|malam|ganteng|cantik|bro|sis|tes|test)\b/i.test(
      lower
    );
  const isQuestion =
    message.includes("?") ||
    /\b(apa|siapa|kenapa|bagaimana|kapan|dimana|what|who|why|how|when|where|can\s+you|bisa\s+bantu)\b/i.test(
      lower
    );

  let smartChatReply =
    "I didn't quite catch that. Could you clarify if you'd like to log a meal, water intake, a receipt/expense, or a schedule agenda?";
  if (isGreeting) {
    smartChatReply =
      "Hello! I'm PELITA AI, ready to help you track your meals, water intake, receipts/expenses, and schedule agendas. What would you like to log today?";
  } else if (isQuestion) {
    smartChatReply =
      "I specialize in managing your Nutrition, Finance/Wallets, and Schedule in PELITA. You can send me food photos, shopping receipts/bills, WhatsApp meeting screenshots, voice notes, or text!";
  }

  return {
    intentType: "chat",
    reply: smartChatReply,
    nutrition: null,
    finance: null,
    schedule: null,
  };
}

export async function POST(req: NextRequest) {
  const requestStartedAt = Date.now();
  const getElapsedMs = () => Math.max(1, Date.now() - requestStartedAt);

  try {
    await Promise.all([
      ensureFinanceTables(),
      ensureScheduleTable(),
      ensureNutritionTables(),
    ]);

    const body = await req.json();
    const userEmail = String(body.userEmail || "hamam@pelita.local").trim();
    const sourceMessageId = body.sourceMessageId
      ? String(body.sourceMessageId).trim()
      : null;
    const nowTimeHm = getCurrentTimeHm();
    const todayIso = getTodayIso();

    // =========================================================================
    // SPECIAL ACTION -2: DECLINE MEAL WALLET DEDUCTION (PERSIST TO DB)
    // =========================================================================
    if (body.action === "decline_meal_wallet_expense") {
      await markChatCardResolved({
        userEmail,
        messageId: sourceMessageId,
        target: "meal_purchase",
        status: "done_no",
      });

      return NextResponse.json(
        {
          ok: true,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // SPECIAL ACTION -1: CANCEL ANY PENDING CLARIFICATION SESSION (NO DB SAVE)
    // =========================================================================
    if (body.action === "cancel_clarification") {
      const domainLabel = String(body.domainLabel || "Entry").trim();
      const cancelReply = `Cancelled ${domainLabel} session — nothing was saved to the database.`;

      await markChatCardResolved({
        userEmail,
        messageId: sourceMessageId,
        target: "clarification",
        status: "cancelled",
      });

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: cancelReply,
        time: nowTimeHm,
        cards: [],
        engineUsed: "PELITA AI",
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: cancelReply,
          cards: [],
          savedDomains: [],
          engineUsed: "PELITA AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // SPECIAL ACTION 0: SUBMIT WATER / DRINK VOLUME CLARIFICATION
    // =========================================================================
    if (
      body.action === "submit_water_clarification" &&
      body.clarificationPayload
    ) {
      const payload = body.clarificationPayload;
      const waterMl = Math.max(50, Math.round(Number(payload.waterMl) || 250));
      const servingBadge = String(
        payload.servingBadge || `${waterMl} ml`
      ).trim();
      const mealCategory = (payload.mealCategory ||
        inferMealTimeFromClock(nowTimeHm, "")) as
        | "Breakfast"
        | "Lunch"
        | "Dinner"
        | "Snack";

      const cleanTitle =
        waterMl >= 1000 && waterMl % 1000 === 0
          ? `Mineral Water (${waterMl / 1000} L)`
          : `Mineral Water (${waterMl} ml)`;

      const financeData = await getAllFinanceData();
      const id = `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const logCode = `#AI-${Math.floor(100 + Math.random() * 900)}`;
      const waterPhoto =
        "https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=900&q=80";

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_nutrition_logs (
          id, log_code, date_iso, time_wib, meal_time, meal_title, items_summary,
          protein_g, fat_g, calories, fiber_g, sugar_g, sodium_mg, carbs_g,
          water_ml, photo_url, photo_caption
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          0, 0, 0, 0, 0, 0, 0,
          $8, $9, $10
        );`,
        id,
        logCode,
        todayIso,
        `${nowTimeHm} WIB`,
        mealCategory,
        cleanTitle,
        `${cleanTitle} (${servingBadge})`,
        waterMl,
        waterPhoto,
        `${cleanTitle} · PELITA AI`
      );

      await markChatCardResolved({
        userEmail,
        messageId: sourceMessageId,
        target: "clarification",
        status: "done",
      });

      const estimatedPrice =
        waterMl >= 1000 ? 6000 : waterMl >= 500 ? 4000 : 3000;

      const waterPurchasePrompt: MealPurchasePromptData = {
        mealTitle: cleanTitle,
        itemsSummary: cleanTitle,
        estimatedPriceIdr: estimatedPrice,
        wallets: financeData.wallets.map((w) => ({
          id: w.id,
          name: w.name,
          kind: w.kind,
          balanceIdr: w.balanceIdr,
        })),
      };

      const waterCard: AiStructuredCard = {
        domain: "nutrition",
        title: cleanTitle,
        badge: servingBadge,
        subtitle: `${mealCategory} · ${waterMl} ml Water · 0 kcal · 0g P · 0g C · 0g F`,
        mealPurchasePrompt: waterPurchasePrompt,
      };

      const replyText = `Logged ${waterMl} ml of water (0 kcal) to Nutrition.`;

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [waterCard],
        engineUsed: "PELITA AI",
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: replyText,
          cards: [waterCard],
          savedDomains: ["Nutrition"],
          mealPurchasePrompt: waterPurchasePrompt,
          engineUsed: "PELITA AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // SPECIAL ACTION 1: SUBMIT NUTRITION CLARIFICATION (TKPI + POSTGRES CATALOG)
    // =========================================================================
    if (
      body.action === "submit_nutrition_clarification" &&
      body.clarificationPayload
    ) {
      const payload = body.clarificationPayload;
      const detectedFoodName = cleanFoodTitleFromVerbsAndTypos(
        String(payload.detectedFoodName || "Dish")
      );
      const mealCategory = (payload.mealCategory ||
        inferMealTimeFromClock(nowTimeHm, "")) as
        | "Breakfast"
        | "Lunch"
        | "Dinner"
        | "Snack";
      const portion = String(payload.portion || "Medium (Sedang)").trim();
      const poultryPart = payload.poultryPart
        ? String(payload.poultryPart).trim()
        : null;
      const hasDrink = Boolean(payload.hasDrink);
      const drinkGlasses = Number(payload.drinkGlasses) || 0;
      const drinkGlassSize = (
        payload.drinkGlassSize === "small" ? "small" : "large"
      ) as "small" | "large";
      const drinkName = String(payload.drinkName || "Mineral Water").trim();
      const userNote = String(payload.userNote || "").trim();
      const photoDataUrl = payload.photoDataUrl
        ? String(payload.photoDataUrl)
        : null;
      const isEstimate = Boolean(payload.isEstimate || photoDataUrl);

      const [financeData, customFoods] = await Promise.all([
        getAllFinanceData(),
        loadCustomFoodsForUser(),
      ]);

      let components: DetectedFoodComponent[] = Array.isArray(
        payload.components
      )
        ? payload.components
        : [];

      if (components.length === 0) {
        const baseAi = payload.aiBaseNutrition;
        const to100 = 100 / 180;
        const resolvedComp = await resolveSingleFoodComponent({
          id: `manual-${Date.now()}`,
          name: detectedFoodName,
          cookingMethodRaw: "raw",
          poultryPart,
          aiFallbackPer100g: baseAi
            ? {
                calories: Math.round((Number(baseAi.calories) || 240) * to100),
                proteinG: Number(baseAi.proteinG || 16) * to100,
                carbsG: Number(baseAi.carbsG || 22) * to100,
                fatG: Number(baseAi.fatG || 10) * to100,
                fiberG: Number(baseAi.fiberG || 2) * to100,
                sugarG: Number(baseAi.sugarG || 2) * to100,
                sodiumMg: Math.round((Number(baseAi.sodiumMg) || 350) * to100),
                waterMl: Math.round((Number(baseAi.waterMl) || 0) * to100),
              }
            : undefined,
        });
        components = [resolvedComp];
      }

      const calc = calculateMultiItemNutrition({
        components,
        portionChoice: portion,
        poultryPart,
        userNote,
        hasDrink,
        drinkGlasses,
        drinkGlassSize,
        drinkName,
        customFoods,
      });

      const totalBaseGrams = components
        .filter((c) => c.enabled)
        .reduce((acc, c) => acc + c.estimatedGrams, 0);
      const { badge: portionBadge } = parsePortionChoiceToMultiplier(
        portion,
        totalBaseGrams
      );

      const finalTitle = poultryPart
        ? `${detectedFoodName} (${poultryPart})`
        : detectedFoodName;
      const itemsSummary =
        calc.itemsSummary ||
        `${finalTitle} · ${portionBadge}${
          userNote ? ` · Note: ${userNote}` : ""
        }`;
      const estimateTag = isEstimate ? "Estimate · " : "";

      const id = `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const logCode = `#AI-${Math.floor(100 + Math.random() * 900)}`;
      const photoToSave =
        photoDataUrl ||
        "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80";

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_nutrition_logs (
          id, log_code, date_iso, time_wib, meal_time, meal_title, items_summary,
          protein_g, fat_g, calories, fiber_g, sugar_g, sodium_mg, carbs_g,
          water_ml, photo_url, photo_caption
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13, $14,
          $15, $16, $17
        );`,
        id,
        logCode,
        todayIso,
        `${nowTimeHm} WIB`,
        mealCategory,
        finalTitle,
        `${isEstimate ? "[Estimate] " : ""}${itemsSummary}`,
        Number(calc.totals.proteinG) || 0,
        Number(calc.totals.fatG) || 0,
        Math.round(Number(calc.totals.calories) || 0),
        Number(calc.totals.fiberG) || 0,
        Number(calc.totals.sugarG) || 0,
        Math.round(Number(calc.totals.sodiumMg) || 0),
        Number(calc.totals.carbsG) || 0,
        Math.round(Number(calc.totals.waterMl) || 0),
        photoToSave,
        `${estimateTag}${itemsSummary} · PELITA AI`
      );

      await markChatCardResolved({
        userEmail,
        messageId: sourceMessageId,
        target: "clarification",
        status: "done",
      });

      const basePriceFromAi = Number(
        payload.aiBaseNutrition?.estimatedPriceIdr || 0
      );
      const finalEstimatedPriceIdr =
        basePriceFromAi >= 1000
          ? basePriceFromAi
          : (await findRecentMealPriceFromHistory(detectedFoodName)) ??
            estimateFallbackPriceFromItems(detectedFoodName, components);

      const mealPurchasePrompt: MealPurchasePromptData = {
        mealTitle: finalTitle,
        itemsSummary,
        estimatedPriceIdr: finalEstimatedPriceIdr,
        wallets: financeData.wallets.map((w) => ({
          id: w.id,
          name: w.name,
          kind: w.kind,
          balanceIdr: w.balanceIdr,
        })),
      };

      const nutritionCard: AiStructuredCard = {
        domain: "nutrition",
        title: finalTitle,
        badge: isEstimate ? `Estimate · ${portionBadge}` : portionBadge,
        subtitle: `${mealCategory} · ${Math.round(
          calc.totals.calories
        )} kcal · ${calc.totals.proteinG}g P · ${calc.totals.carbsG}g C · ${
          calc.totals.fatG
        }g F · ${calc.totals.fiberG}g Fiber · ${calc.totals.sugarG}g Sugar · ${
          calc.totals.sodiumMg
        }mg Na${
          calc.totals.waterMl > 0 ? ` · ${calc.totals.waterMl}ml Water` : ""
        }`,
        mealPurchasePrompt,
      };

      const replyText = `Logged ${finalTitle} (${Math.round(
        calc.totals.calories
      )} kcal${isEstimate ? " · Estimate" : ""}) to Nutrition.`;

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [nutritionCard],
        engineUsed: "PELITA AI",
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: replyText,
          cards: [nutritionCard],
          savedDomains: ["Nutrition"],
          mealPurchasePrompt,
          engineUsed: "PELITA AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // SPECIAL ACTION 1.5: SUBMIT FINANCE / UNCLEAR RECEIPT CLARIFICATION
    // =========================================================================
    if (
      body.action === "submit_finance_clarification" &&
      body.clarificationPayload
    ) {
      const payload = body.clarificationPayload;
      const merchant = String(
        payload.merchant || "Receipt Transaction"
      ).trim();
      const txType: "Expense" | "Income" =
        payload.type === "Income" ? "Income" : "Expense";
      const category = String(payload.category || "Shopping").trim();
      const amountIdr = Math.max(
        500,
        Math.round(Number(payload.amountIdr) || 0)
      );
      const walletId = String(payload.walletId || "").trim();
      const receiptImageUrl = payload.receiptImageUrl
        ? String(payload.receiptImageUrl)
        : null;
      const rawItems = Array.isArray(payload.receiptItems)
        ? payload.receiptItems
        : [];
      const subtextSummary = String(
        payload.itemsSummary || "Verified receipt via PELITA AI"
      ).trim();

      const financeData = await getAllFinanceData();
      let targetWallet =
        financeData.wallets.find((w) => w.id === walletId) ||
        financeData.wallets[0];

      if (!targetWallet) {
        const defaultWalletId = `w-${Date.now()}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO pelita_finance_wallets (id, kind, name, account_detail, balance_idr, icon_key)
           VALUES ($1, 'Cash', 'Cash Wallet', 'Auto-created by PELITA AI', 500000, 'Banknote');`,
          defaultWalletId
        );
        targetWallet = {
          id: defaultWalletId,
          kind: "Cash",
          name: "Cash Wallet",
          accountDetail: "Auto-created by PELITA AI",
          balanceIdr: 500000,
          iconKey: "Banknote",
          createdAt: new Date().toISOString(),
        };
      }

      const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const txCode = `#TX-${Math.floor(100 + Math.random() * 900)}`;

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_finance_transactions (
          id, tx_code, date_iso, date_label, time_wib, type, merchant, subtext,
          category, wallet_id, wallet_kind, wallet_name, amount_idr,
          receipt_image_url, receipt_items
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb);`,
        txId,
        txCode,
        todayIso,
        formatDateLabel(todayIso),
        `${nowTimeHm} WIB`,
        txType,
        merchant,
        subtextSummary,
        category,
        targetWallet.id,
        targetWallet.kind,
        targetWallet.name,
        amountIdr,
        receiptImageUrl,
        JSON.stringify(rawItems)
      );

      const nextBalance =
        txType === "Income"
          ? targetWallet.balanceIdr + amountIdr
          : Math.max(0, targetWallet.balanceIdr - amountIdr);

      await prisma.$executeRawUnsafe(
        `UPDATE pelita_finance_wallets SET balance_idr = $1 WHERE id = $2;`,
        nextBalance,
        targetWallet.id
      );

      await markChatCardResolved({
        userEmail,
        messageId: sourceMessageId,
        target: "clarification",
        status: "done",
      });

      const financeCard: AiStructuredCard = {
        domain: "finance",
        title: `${formatIdrPlain(amountIdr)} · ${merchant}`,
        badge: txType,
        subtitle: `${targetWallet.name} · ${category}`,
      };

      const replyText = `Saved ${txType.toLowerCase()} of ${formatIdrPlain(
        amountIdr
      )} for ${merchant} (${targetWallet.name}).`;

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [financeCard],
        engineUsed: "PELITA AI",
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: replyText,
          cards: [financeCard],
          savedDomains: ["Finance"],
          engineUsed: "PELITA AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // SPECIAL ACTION 2: SUBMIT SCHEDULE CLARIFICATION
    // =========================================================================
    if (
      body.action === "submit_schedule_clarification" &&
      body.clarificationPayload
    ) {
      const payload = body.clarificationPayload;
      const title = String(payload.title || "New Event").trim();
      const description = String(
        payload.description || "Scheduled via PELITA AI"
      ).trim();
      const dateIso = String(payload.dateIso || todayIso).trim();
      const deadlineTimeHm = String(payload.deadlineTimeHm || "09:00").trim();
      const priority = (payload.priority || "important") as
        | "not_important"
        | "important"
        | "very_important";

      const agId = `ag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_schedule_agendas (
          id, title, description, date_iso, time_wib, priority, is_completed
        ) VALUES ($1, $2, $3, $4, $5, $6, FALSE);`,
        agId,
        title,
        description,
        dateIso,
        deadlineTimeHm,
        priority
      );

      await markChatCardResolved({
        userEmail,
        messageId: sourceMessageId,
        target: "clarification",
        status: "done",
      });

      const priorityLabel =
        priority === "very_important"
          ? "Very Important"
          : priority === "not_important"
          ? "Not Important"
          : "Important";

      const scheduleCard: AiStructuredCard = {
        domain: "schedule",
        title,
        badge: `${deadlineTimeHm} WIB`,
        subtitle: `${formatDateLabel(dateIso)} · ${priorityLabel}`,
      };

      const replyText = `Saved "${title}" to Schedule for ${formatDateLabel(
        dateIso
      )} at ${deadlineTimeHm} WIB (${priorityLabel}).`;

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [scheduleCard],
        engineUsed: "PELITA AI",
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: replyText,
          cards: [scheduleCard],
          savedDomains: ["Schedule"],
          engineUsed: "PELITA AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // SPECIAL ACTION 3: CONFIRM WALLET DEDUCTION FOR MEAL / DRINK
    // =========================================================================
    if (body.action === "confirm_meal_wallet_expense") {
      const walletId = String(body.walletId || "").trim();
      const amountIdr = Math.max(500, Math.round(Number(body.amountIdr) || 0));
      const mealTitle = String(body.mealTitle || "Meal Expense").trim();

      const financeData = await getAllFinanceData();
      let targetWallet =
        financeData.wallets.find((w) => w.id === walletId) ||
        financeData.wallets[0];

      if (!targetWallet) {
        const defaultWalletId = `w-${Date.now()}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO pelita_finance_wallets (id, kind, name, account_detail, balance_idr, icon_key)
           VALUES ($1, 'Cash', 'Cash Wallet', 'Auto-created by PELITA AI', 500000, 'Banknote');`,
          defaultWalletId
        );
        targetWallet = {
          id: defaultWalletId,
          kind: "Cash",
          name: "Cash Wallet",
          accountDetail: "Auto-created by PELITA AI",
          balanceIdr: 500000,
          iconKey: "Banknote",
          createdAt: new Date().toISOString(),
        };
      }

      const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const txCode = `#TX-${Math.floor(100 + Math.random() * 900)}`;

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_finance_transactions (
          id, tx_code, date_iso, date_label, time_wib, type, merchant, subtext,
          category, wallet_id, wallet_kind, wallet_name, amount_idr,
          receipt_image_url, receipt_items
        ) VALUES ($1, $2, $3, $4, $5, 'Expense', $6, 'Purchase via PELITA AI', 'Food & drinks', $7, $8, $9, $10, NULL, '[]'::jsonb);`,
        txId,
        txCode,
        todayIso,
        formatDateLabel(todayIso),
        `${nowTimeHm} WIB`,
        mealTitle,
        targetWallet.id,
        targetWallet.kind,
        targetWallet.name,
        amountIdr
      );

      const nextBalance = Math.max(0, targetWallet.balanceIdr - amountIdr);
      await prisma.$executeRawUnsafe(
        `UPDATE pelita_finance_wallets SET balance_idr = $1 WHERE id = $2;`,
        nextBalance,
        targetWallet.id
      );

      await markChatCardResolved({
        userEmail,
        messageId: sourceMessageId,
        target: "meal_purchase",
        status: "done_yes",
      });

      const financeCard: AiStructuredCard = {
        domain: "finance",
        title: formatIdrPlain(amountIdr),
        badge: "Expense",
        subtitle: `${targetWallet.name} · Food & drinks`,
      };

      const replyText = `Deducted ${formatIdrPlain(amountIdr)} from ${
        targetWallet.name
      }.`;

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [financeCard],
        engineUsed: "PELITA AI",
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: replyText,
          cards: [financeCard],
          savedDomains: ["Finance"],
          engineUsed: "PELITA AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // MAIN CHAT FLOW
    // =========================================================================
    const rawMessage = String(body.message || "").trim();
    const hasAttachment = Boolean(body.hasAttachment);
    const attachmentName = String(body.attachmentName || "");
    const attachmentDataUrl = body.attachmentDataUrl
      ? String(body.attachmentDataUrl)
      : null;
    const isBlankOrSolidImage = Boolean(body.isBlankOrSolidImage);
    const audioDataUrl = body.audioDataUrl ? String(body.audioDataUrl) : null;
    const isVoiceNote = Boolean(body.isVoiceNote);

    // STEP 0: LOCAL FASTER-WHISPER SPEECH-TO-TEXT (IF AUDIO ATTACHED)
    let transcribedText = "";
    let whisperError: string | null = null;

    if (audioDataUrl && audioDataUrl.startsWith("data:")) {
      const stt = await transcribeWithFasterWhisper(
        audioDataUrl,
        attachmentName
      );
      if (stt.ok) {
        transcribedText = stt.text;
      } else {
        whisperError = stt.error;
      }
    }

    const combinedRawMessage = transcribedText
      ? isGenericAudioPlaceholder(rawMessage)
        ? transcribedText
        : `${rawMessage}. ${transcribedText}`
      : isGenericAudioPlaceholder(rawMessage) && audioDataUrl
      ? ""
      : rawMessage;

    const message = normalizeUserTypos(combinedRawMessage);
    const transcriptPrefix = transcribedText
      ? `🎙️ "${transcribedText}"\n\n`
      : "";

    if (
      rawMessage ||
      transcribedText ||
      hasAttachment ||
      isVoiceNote ||
      audioDataUrl
    ) {
      const persistedUserMediaCards: AiStructuredCard[] = [];
      if (attachmentDataUrl && attachmentDataUrl.startsWith("data:image/")) {
        persistedUserMediaCards.push({
          domain: "nutrition",
          title: "__USER_MEDIA_IMAGE__",
          badge: attachmentName || "Photo",
          subtitle: attachmentDataUrl,
        });
      }
      if (audioDataUrl && audioDataUrl.startsWith("data:")) {
        persistedUserMediaCards.push({
          domain: "schedule",
          title: "__USER_MEDIA_AUDIO__",
          badge: attachmentName || "Voice Note",
          subtitle: audioDataUrl,
        });
      }

      await saveChatMessage({
        userEmail,
        role: "user",
        text:
          combinedRawMessage ||
          (isVoiceNote || audioDataUrl
            ? attachmentName
              ? `Audio: ${attachmentName}`
              : "Voice Note"
            : `Sent attachment: ${attachmentName || "Photo"}`),
        time: nowTimeHm,
        cards: persistedUserMediaCards,
      });
    }

    // GUARD -1: AUDIO PROVIDED BUT FASTER-WHISPER FAILED OR EMPTY SPEECH
    if (audioDataUrl && !message && !attachmentDataUrl) {
      const audioFailReply = whisperError
        ? `Could not transcribe voice note via local Faster-Whisper (${whisperError}). Please verify that the pelita-whisper container is running.`
        : "I received your voice note, but no clear speech was detected. Please try recording again a bit closer to the microphone.";
      const responseDurationMs = getElapsedMs();

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: audioFailReply,
        time: nowTimeHm,
        cards: [],
        engineUsed: "PELITA AI · Whisper",
        responseDurationMs,
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: audioFailReply,
          transcribedText: "",
          cards: [],
          savedDomains: [],
          mealPurchasePrompt: null,
          engineUsed: "PELITA AI · Whisper",
          responseDurationMs,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // GUARD 0: BLANK / SOLID-COLOR IMAGE
    if (hasAttachment && isBlankOrSolidImage && !message && !audioDataUrl) {
      const blankReply =
        "This image appears to be blank or solid-colored, so I couldn't detect any meal, receipt/bill, or agenda. Please send a clear photo of your food, receipt, or schedule screenshot!";
      const responseDurationMs = getElapsedMs();

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: blankReply,
        time: nowTimeHm,
        cards: [],
        engineUsed: "PELITA AI",
        responseDurationMs,
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: blankReply,
          cards: [],
          savedDomains: [],
          mealPurchasePrompt: null,
          engineUsed: "PELITA AI",
          responseDurationMs,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // STEP 1: CHECK PURE WATER / DRINK TEXT OR VOICE INTENT
    const hasImageAttachment = Boolean(attachmentDataUrl);
    const waterInspection = !hasImageAttachment
      ? inspectPureWaterOrDrink(message, nowTimeHm)
      : null;
    const explicitRupiahInMsg = extractRupiahAmount(message);

    if (waterInspection) {
      if (waterInspection.status === "needs_volume_clarification") {
        const cp = waterInspection.clarificationPrompt;
        const askReply = `${transcriptPrefix}How much water did you drink? Please choose the number of glasses or volume below (or click Cancel):`;
        const clarifCard: AiStructuredCard = {
          domain: "nutrition",
          title: cp.detectedDrinkName,
          badge: "Volume",
          subtitle: cp.mealCategory,
          clarificationPrompt: cp,
        };
        const responseDurationMs = getElapsedMs();

        const savedMsg = await saveChatMessage({
          userEmail,
          role: "assistant",
          text: askReply,
          time: nowTimeHm,
          cards: [clarifCard],
          engineUsed: transcribedText ? "PELITA AI · Whisper" : "PELITA AI",
          responseDurationMs,
        });

        return NextResponse.json(
          {
            messageId: savedMsg.id,
            reply: askReply,
            transcribedText,
            cards: [clarifCard],
            savedDomains: [],
            clarificationPrompt: cp,
            engineUsed: transcribedText ? "PELITA AI · Whisper" : "PELITA AI",
            responseDurationMs,
            timestamp: nowTimeHm,
          },
          { status: 200 }
        );
      }

      if (waterInspection.status === "complete" && !explicitRupiahInMsg) {
        const pureDrinkIntent = waterInspection.nutrition;
        const financeData = await getAllFinanceData();
        const id = `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const logCode = `#AI-${Math.floor(100 + Math.random() * 900)}`;
        const waterPhoto =
          "https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=900&q=80";

        await prisma.$executeRawUnsafe(
          `INSERT INTO pelita_nutrition_logs (
            id, log_code, date_iso, time_wib, meal_time, meal_title, items_summary,
            protein_g, fat_g, calories, fiber_g, sugar_g, sodium_mg, carbs_g,
            water_ml, photo_url, photo_caption
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            0, 0, 0, 0, 0, 0, 0,
            $8, $9, $10
          );`,
          id,
          logCode,
          todayIso,
          `${nowTimeHm} WIB`,
          pureDrinkIntent.mealTime,
          pureDrinkIntent.mealTitle,
          pureDrinkIntent.itemsSummary,
          Math.round(pureDrinkIntent.waterMl),
          waterPhoto,
          `${pureDrinkIntent.itemsSummary} · PELITA AI`
        );

        const waterPurchasePrompt: MealPurchasePromptData = {
          mealTitle: pureDrinkIntent.mealTitle,
          itemsSummary: pureDrinkIntent.itemsSummary,
          estimatedPriceIdr: pureDrinkIntent.estimatedPriceIdr || 5000,
          wallets: financeData.wallets.map((w) => ({
            id: w.id,
            name: w.name,
            kind: w.kind,
            balanceIdr: w.balanceIdr,
          })),
        };

        const waterCard: AiStructuredCard = {
          domain: "nutrition",
          title: pureDrinkIntent.mealTitle,
          badge: pureDrinkIntent.servingBadge,
          subtitle: `${pureDrinkIntent.mealTime} · ${pureDrinkIntent.waterMl} ml Water · 0 kcal · 0g P · 0g C · 0g F`,
          mealPurchasePrompt: waterPurchasePrompt,
        };

        const replyText = `${transcriptPrefix}Logged ${pureDrinkIntent.waterMl} ml of water (0 kcal) to Nutrition.`;
        const responseDurationMs = getElapsedMs();

        const savedMsg = await saveChatMessage({
          userEmail,
          role: "assistant",
          text: replyText,
          time: nowTimeHm,
          cards: [waterCard],
          engineUsed: transcribedText ? "PELITA AI · Whisper" : "PELITA AI",
          responseDurationMs,
        });

        return NextResponse.json(
          {
            messageId: savedMsg.id,
            reply: replyText,
            transcribedText,
            cards: [waterCard],
            savedDomains: ["Nutrition"],
            mealPurchasePrompt: waterPurchasePrompt,
            engineUsed: transcribedText ? "PELITA AI · Whisper" : "PELITA AI",
            responseDurationMs,
            timestamp: nowTimeHm,
          },
          { status: 200 }
        );
      }
    }

    // =========================================================================
    // STEP 2: HYBRID AI CLASSIFICATION & EXTRACTION (GOOGLE AI / LOCAL OLLAMA)
    // =========================================================================
    const [financeData, customFoods] = await Promise.all([
      getAllFinanceData(),
      loadCustomFoodsForUser(),
    ]);
    const walletNames = financeData.wallets.map((w) => w.name);

    const hybridRes = await callPelitaAiEngine({
      userEmail,
      message,
      imageDataUrl: attachmentDataUrl,
      audioDataUrl,
      todayIso,
      nowTimeHm,
      walletNames,
      customFoods,
    });

    let engineUsedLabel = hybridRes?.engineLabel || "PELITA AI";
    if (transcribedText) {
      engineUsedLabel = `${engineUsedLabel} · Whisper`;
    }

    const extracted: UnifiedAiExtraction =
      hybridRes?.extraction ||
      (await parseOfflineFallback(
        message,
        nowTimeHm,
        todayIso,
        hasImageAttachment,
        customFoods,
        isBlankOrSolidImage,
        attachmentName,
        Boolean(audioDataUrl)
      ));

    const effectiveTextForParsing = `${message} ${
      extracted.transcribedAudioText || ""
    }`.trim();

    // =========================================================================
    // STEP 3A: GENERAL CHAT -> OUTPUT DIRECTLY (NO DB SAVE)
    // =========================================================================
    if (
      extracted.intentType === "chat" &&
      !extracted.nutrition &&
      !extracted.finance &&
      !extracted.schedule &&
      !extracted.clarificationPrompt
    ) {
      const chatReply = `${transcriptPrefix}${
        extracted.reply ||
        "Hello! How can I help you track your meals, water intake, receipts/expenses, or schedule today?"
      }`;
      const responseDurationMs = getElapsedMs();

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: chatReply,
        time: nowTimeHm,
        cards: [],
        engineUsed: engineUsedLabel,
        responseDurationMs,
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: chatReply,
          transcribedText,
          cards: [],
          savedDomains: [],
          mealPurchasePrompt: null,
          engineUsed: engineUsedLabel,
          responseDurationMs,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // STEP 3B: SCHEDULE CLARIFICATION
    // =========================================================================
    const explicitTimeFromMsg = extractExplicitTimeWib(effectiveTextForParsing);
    const explicitPriorityFromMsg = extractExplicitPriorityFromText(
      effectiveTextForParsing
    );

    if (
      extracted.clarificationPrompt?.kind === "schedule_clarification" ||
      (extracted.schedule &&
        (hasImageAttachment ||
          extracted.schedule.isImageUnclear ||
          (!explicitTimeFromMsg &&
            extracted.schedule.hasExplicitTime === false) ||
          (!explicitPriorityFromMsg &&
            extracted.schedule.hasExplicitPriority !== true)))
    ) {
      const detectedScheduleTime =
        explicitTimeFromMsg ||
        (extracted.schedule?.timeWib &&
        /^\d{2}:\d{2}$/.test(extracted.schedule.timeWib)
          ? extracted.schedule.timeWib
          : "");

      const hasKnownTime = Boolean(
        explicitTimeFromMsg ||
          (extracted.schedule?.hasExplicitTime && detectedScheduleTime)
      );

      const cp: ScheduleClarificationData =
        extracted.clarificationPrompt?.kind === "schedule_clarification"
          ? extracted.clarificationPrompt
          : {
              kind: "schedule_clarification",
              rawMessage: effectiveTextForParsing,
              detectedTitle: extracted.schedule?.title || "Meeting / Agenda",
              detectedDescription:
                extracted.schedule?.description ||
                (hasImageAttachment
                  ? "Extracted from uploaded agenda screenshot"
                  : "Scheduled via PELITA AI"),
              needsDate: Boolean(
                extracted.schedule?.isImageUnclear ||
                  extracted.schedule?.hasExplicitDate === false
              ),
              initialDateIso: extracted.schedule?.dateIso || todayIso,
              dateLabel: formatDateLabel(
                extracted.schedule?.dateIso || todayIso
              ),
              needsTime: !hasKnownTime,
              initialTimeHm: detectedScheduleTime || "09:00",
              initialPriority:
                explicitPriorityFromMsg ||
                extracted.schedule?.priority ||
                "important",
              isFromScreenshot: hasImageAttachment,
              isUnclearImage: Boolean(extracted.schedule?.isImageUnclear),
              unclearReason: extracted.schedule?.unclearReason,
            };

      const askReply = `${transcriptPrefix}${
        cp.isUnclearImage
          ? `${
              cp.unclearReason ||
              "Some details in the agenda screenshot were unclear."
            } Please verify the agenda name, time, and select how important it is below:`
          : hasKnownTime
          ? `I detected the agenda "${
              cp.detectedTitle
            }" scheduled for ${formatDateLabel(cp.initialDateIso)} at ${
              cp.initialTimeHm
            } WIB. How important is this agenda?`
          : `I detected the agenda "${cp.detectedTitle}" (${formatDateLabel(
              cp.initialDateIso
            )}). What time does it start, and how important is it?`
      }`;

      const clarifCard: AiStructuredCard = {
        domain: "schedule",
        title: cp.detectedTitle,
        badge: hasKnownTime ? `${cp.initialTimeHm} WIB` : "Confirm Details",
        subtitle: `${formatDateLabel(cp.initialDateIso)} · Select Priority`,
        clarificationPrompt: cp,
      };
      const responseDurationMs = getElapsedMs();

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: askReply,
        time: nowTimeHm,
        cards: [clarifCard],
        engineUsed: engineUsedLabel,
        responseDurationMs,
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: askReply,
          transcribedText,
          cards: [clarifCard],
          savedDomains: [],
          clarificationPrompt: cp,
          engineUsed: engineUsedLabel,
          responseDurationMs,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // STEP 3C: FINANCE / RECEIPT CLARIFICATION
    // =========================================================================
    if (
      extracted.finance &&
      (extracted.finance.isImageUnclear || extracted.finance.amountIdr <= 0)
    ) {
      const f = extracted.finance;
      const finClarif: FinanceClarificationData = {
        kind: "finance_clarification",
        rawMessage: effectiveTextForParsing,
        detectedMerchant:
          f.merchant && f.merchant !== "Receipt / Expense" ? f.merchant : "",
        detectedType: f.type || "Expense",
        detectedCategory: f.category || "Shopping",
        detectedAmountIdr: f.amountIdr > 0 ? f.amountIdr : 0,
        receiptItems: f.receiptItems || [],
        isUnclearReceipt: Boolean(f.isImageUnclear || hasImageAttachment),
        unclearReason:
          f.unclearReason ||
          (hasImageAttachment
            ? "Some items or the total amount on the receipt image appear blurry or unreadable. Please verify or complete the details below before saving:"
            : "Please specify the transaction amount in IDR below to save this record:"),
        receiptImageUrl: attachmentDataUrl || null,
        wallets: financeData.wallets.map((w) => ({
          id: w.id,
          name: w.name,
          kind: w.kind,
          balanceIdr: w.balanceIdr,
        })),
      };

      const askReply = `${transcriptPrefix}${
        finClarif.unclearReason ||
        "Please verify the receipt details and total amount below before saving to Finance:"
      }`;

      const clarifCard: AiStructuredCard = {
        domain: "finance",
        title: finClarif.detectedMerchant || "Verify Receipt / Bill",
        badge: "Action Needed",
        subtitle:
          finClarif.detectedAmountIdr > 0
            ? `Partial sum: ${formatIdrPlain(finClarif.detectedAmountIdr)}`
            : "Confirm merchant & total amount",
        clarificationPrompt: finClarif,
      };
      const responseDurationMs = getElapsedMs();

      const savedMsg = await saveChatMessage({
        userEmail,
        role: "assistant",
        text: askReply,
        time: nowTimeHm,
        cards: [clarifCard],
        engineUsed: engineUsedLabel,
        responseDurationMs,
      });

      return NextResponse.json(
        {
          messageId: savedMsg.id,
          reply: askReply,
          transcribedText,
          cards: [clarifCard],
          savedDomains: [],
          clarificationPrompt: finClarif,
          engineUsed: engineUsedLabel,
          responseDurationMs,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // STEP 3D: NUTRITION CLARIFICATION (PHOTO DECOMPOSITION + CATALOG REVIEW)
    // =========================================================================
    if (extracted.nutrition && !extracted.nutrition.isPureWater) {
      const mealClarif = checkNeedsMealClarification(
        effectiveTextForParsing,
        hasImageAttachment,
        extracted.nutrition,
        nowTimeHm,
        attachmentDataUrl
      );
      if (mealClarif) {
        const compCount = mealClarif.detectedComponents?.length || 0;
        const askReply = `${transcriptPrefix}${
          mealClarif.isUnclearPhoto
            ? mealClarif.unclearReason ||
              "The food photo is slightly unclear. Please confirm the dish name, add any note (e.g., 'Without rice'), and select the portion below before saving:"
            : mealClarif.isFromPhoto
            ? `Identified "${mealClarif.detectedFoodName}"${
                compCount > 1 ? ` (${compCount} items detected)` : ""
              } — Estimate ~${Math.round(
                extracted.nutrition.calories
              )} kcal. Adjust items, portion (Small/Medium/Large), or add a note before saving:`
            : `Please complete the portion${
                mealClarif.needsPoultryPart ? ", part," : ""
              } and drink details for ${mealClarif.detectedFoodName} below:`
        }`;

        const clarifCard: AiStructuredCard = {
          domain: "nutrition",
          title: mealClarif.detectedFoodName || "Confirm Dish Details",
          badge: mealClarif.isFromPhoto
            ? `Estimate · ~${Math.round(extracted.nutrition.calories)} kcal`
            : "Details",
          subtitle: `${mealClarif.mealCategory} · Review & Adjust Before Saving`,
          clarificationPrompt: mealClarif,
        };
        const responseDurationMs = getElapsedMs();

        const savedMsg = await saveChatMessage({
          userEmail,
          role: "assistant",
          text: askReply,
          time: nowTimeHm,
          cards: [clarifCard],
          engineUsed: engineUsedLabel,
          responseDurationMs,
        });

        return NextResponse.json(
          {
            messageId: savedMsg.id,
            reply: askReply,
            transcribedText,
            cards: [clarifCard],
            savedDomains: [],
            clarificationPrompt: mealClarif,
            engineUsed: engineUsedLabel,
            responseDurationMs,
            timestamp: nowTimeHm,
          },
          { status: 200 }
        );
      }
    }

    // =========================================================================
    // STEP 4: ALL DATA IS COMPLETE -> SAVE TO DATABASE
    // =========================================================================
    const cards: AiStructuredCard[] = [];
    const savedDomains: string[] = [];
    let mealPurchasePrompt: MealPurchasePromptData | null = null;
    let customSummaryReply = "";

    // 1. SAVE COMPLETE NUTRITION DATA
    if (extracted.nutrition) {
      const n = extracted.nutrition;
      const id = `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const logCode = `#AI-${Math.floor(100 + Math.random() * 900)}`;
      const photoToSave =
        attachmentDataUrl ||
        "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80";

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_nutrition_logs (
          id, log_code, date_iso, time_wib, meal_time, meal_title, items_summary,
          protein_g, fat_g, calories, fiber_g, sugar_g, sodium_mg, carbs_g,
          water_ml, photo_url, photo_caption
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13, $14,
          $15, $16, $17
        );`,
        id,
        logCode,
        todayIso,
        `${nowTimeHm} WIB`,
        n.mealTime,
        n.mealTitle,
        n.itemsSummary,
        Number(n.proteinG) || 0,
        Number(n.fatG) || 0,
        Math.round(Number(n.calories) || 0),
        Number(n.fiberG) || 0,
        Number(n.sugarG) || 0,
        Math.round(Number(n.sodiumMg) || 0),
        Number(n.carbsG) || 0,
        Math.round(Number(n.waterMl) ?? 0),
        photoToSave,
        `${n.itemsSummary} · ${engineUsedLabel}`
      );

      if (!extracted.finance) {
        mealPurchasePrompt = {
          mealTitle: n.mealTitle,
          itemsSummary: n.itemsSummary,
          estimatedPriceIdr: n.estimatedPriceIdr || 15000,
          wallets: financeData.wallets.map((w) => ({
            id: w.id,
            name: w.name,
            kind: w.kind,
            balanceIdr: w.balanceIdr,
          })),
        };
      }

      cards.push({
        domain: "nutrition",
        title: n.mealTitle,
        badge: n.servingBadge,
        subtitle: `${n.mealTime} · ${Math.round(n.calories)} kcal · ${
          n.proteinG
        }g P · ${n.carbsG}g C · ${n.fatG}g F${
          n.waterMl > 0 ? ` · ${n.waterMl}ml Water` : ""
        }`,
        mealPurchasePrompt,
      });
      savedDomains.push("Nutrition");
      customSummaryReply = `Logged "${n.mealTitle}" (${
        n.servingBadge
      }) — ${Math.round(n.calories)} kcal (${n.proteinG}g Protein, ${
        n.carbsG
      }g Carbs, ${n.fatG}g Fat) to Nutrition.`;
    }

    // 2. SAVE COMPLETE FINANCE / RECEIPT DATA
    if (extracted.finance && extracted.finance.amountIdr > 0) {
      const f = extracted.finance;
      const lower = effectiveTextForParsing.toLowerCase();
      let targetWallet = financeData.wallets[0];

      for (const w of financeData.wallets) {
        if (
          lower.includes(w.name.toLowerCase()) ||
          lower.includes(w.kind.toLowerCase()) ||
          (f.walletHint &&
            w.name.toLowerCase().includes(f.walletHint.toLowerCase()))
        ) {
          targetWallet = w;
          break;
        }
      }

      if (!targetWallet) {
        const defaultWalletId = `w-${Date.now()}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO pelita_finance_wallets (id, kind, name, account_detail, balance_idr, icon_key)
           VALUES ($1, 'Cash', 'Cash Wallet', 'Auto-created by PELITA AI', 500000, 'Banknote');`,
          defaultWalletId
        );
        targetWallet = {
          id: defaultWalletId,
          kind: "Cash",
          name: "Cash Wallet",
          accountDetail: "Auto-created by PELITA AI",
          balanceIdr: 500000,
          iconKey: "Banknote",
          createdAt: new Date().toISOString(),
        };
      }

      const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const txCode = `#TX-${Math.floor(100 + Math.random() * 900)}`;
      const subtextToSave =
        f.itemsCalculationSummary || `Logged via ${engineUsedLabel}`;
      const receiptItemsJson = JSON.stringify(f.receiptItems || []);

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_finance_transactions (
          id, tx_code, date_iso, date_label, time_wib, type, merchant, subtext,
          category, wallet_id, wallet_kind, wallet_name, amount_idr,
          receipt_image_url, receipt_items
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb);`,
        txId,
        txCode,
        todayIso,
        formatDateLabel(todayIso),
        `${nowTimeHm} WIB`,
        f.type,
        f.merchant,
        subtextToSave,
        f.category,
        targetWallet.id,
        targetWallet.kind,
        targetWallet.name,
        Math.round(f.amountIdr),
        attachmentDataUrl,
        receiptItemsJson
      );

      const nextBalance =
        f.type === "Income"
          ? targetWallet.balanceIdr + Math.round(f.amountIdr)
          : Math.max(0, targetWallet.balanceIdr - Math.round(f.amountIdr));

      await prisma.$executeRawUnsafe(
        `UPDATE pelita_finance_wallets SET balance_idr = $1 WHERE id = $2;`,
        nextBalance,
        targetWallet.id
      );

      cards.push({
        domain: "finance",
        title: `${formatIdrPlain(Math.round(f.amountIdr))} · ${f.merchant}`,
        badge: f.type,
        subtitle: f.itemsCalculationSummary
          ? `${targetWallet.name} · ${f.itemsCalculationSummary}`
          : `${targetWallet.name} · ${f.category}`,
      });
      savedDomains.push("Finance");

      if (f.itemsCalculationSummary) {
        customSummaryReply = `Calculated receipt from ${f.merchant}: ${
          f.itemsCalculationSummary
        } = ${formatIdrPlain(Math.round(f.amountIdr))}. Saved to Finance (${
          targetWallet.name
        }).`;
      }
    }

    // 3. SAVE COMPLETE SCHEDULE DATA
    if (extracted.schedule) {
      const s = extracted.schedule;
      const finalTime = explicitTimeFromMsg || s.timeWib || "09:00";
      const finalPriority =
        explicitPriorityFromMsg || s.priority || "important";
      const agId = `ag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_schedule_agendas (
          id, title, description, date_iso, time_wib, priority, is_completed
        ) VALUES ($1, $2, $3, $4, $5, $6, FALSE);`,
        agId,
        s.title,
        s.description || `Scheduled via ${engineUsedLabel}`,
        s.dateIso || todayIso,
        finalTime,
        finalPriority
      );

      const priorityLabel =
        finalPriority === "very_important"
          ? "Very Important"
          : finalPriority === "not_important"
          ? "Not Important"
          : "Important";

      cards.push({
        domain: "schedule",
        title: s.title,
        badge: `${finalTime} WIB`,
        subtitle: `${formatDateLabel(s.dateIso || todayIso)} · ${priorityLabel}`,
      });
      savedDomains.push("Schedule");
    }

    const baseReply =
      customSummaryReply ||
      extracted.reply ||
      (savedDomains.length > 0
        ? `Logged to ${savedDomains.join(" & ")}.`
        : "Hello! Feel free to log your meals, water intake, receipts/expenses, or schedule.");

    const finalReply = `${transcriptPrefix}${baseReply}`;
    const responseDurationMs = getElapsedMs();

    const savedMsg = await saveChatMessage({
      userEmail,
      role: "assistant",
      text: finalReply,
      time: nowTimeHm,
      cards,
      engineUsed: engineUsedLabel,
      responseDurationMs,
    });

    return NextResponse.json(
      {
        messageId: savedMsg.id,
        reply: finalReply,
        transcribedText,
        cards,
        savedDomains,
        mealPurchasePrompt,
        engineUsed: engineUsedLabel,
        responseDurationMs,
        timestamp: nowTimeHm,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/ai/chat] Error:", error);
    return NextResponse.json(
      { error: "Failed to process AI chat message." },
      { status: 500 }
    );
  }
}
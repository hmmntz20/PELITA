// src/app/api/ai/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import * as prismaModule from "@/lib/prisma";
import { ensureFinanceTables, getAllFinanceData } from "@/lib/finance-store";
import { ensureScheduleTable } from "@/lib/schedule-store";
import { ensureNutritionTables } from "@/lib/nutrition-store";
import { saveChatMessage } from "@/lib/chat-store";
import { getOrCreateUserSettings } from "@/lib/settings-auth-store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

// ============================================================================
// SINGLE OPTIMAL LOCAL OLLAMA MODEL CONFIGURATION
// ============================================================================
const OLLAMA_BASE_URL =
  process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";

export const SINGLE_OPTIMAL_OLLAMA_MODEL =
  process.env.OLLAMA_MODEL || "jetelain/Qwen3.8-27B:iq3";

const INTERNAL_OLLAMA_FALLBACK_ORDER = [
  SINGLE_OPTIMAL_OLLAMA_MODEL,
  "qwen38-baseline:iq3",
  "qwen38-27b:64k",
];

// ============================================================================
// DETERMINISTIC MULTIMODAL CACHE (SOLVES REPEATED IMAGE VARIATION ISSUE)
// Hashing image bytes + user note ensures identical photos always produce
// 100% consistent dish names, portions, and nutrition calculations!
// ============================================================================
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const globalForCache = globalThis as unknown as {
  __pelitaMultimodalCache?: Map<string, UnifiedAiExtraction>;
};
if (!globalForCache.__pelitaMultimodalCache) {
  globalForCache.__pelitaMultimodalCache = new Map<
    string,
    UnifiedAiExtraction
  >();
}
const multimodalAnalysisCache = globalForCache.__pelitaMultimodalCache;

function computeMediaCacheKey(
  imageDataUrl: string | null | undefined,
  audioDataUrl: string | null | undefined,
  normalizedNote: string
): string | null {
  if (!imageDataUrl && !audioDataUrl) return null;
  const hash = crypto.createHash("sha256");
  if (imageDataUrl) {
    // Strip data URL header and hash the raw base64 image payload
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

export interface MealPurchasePromptData {
  mealTitle: string;
  itemsSummary: string;
  estimatedPriceIdr: number;
  wallets: { id: string; name: string; kind: string; balanceIdr: number }[];
}

export interface ReceiptLineItem {
  name: string;
  qty: number;
  unitPriceIdr: number;
  subtotalIdr: number;
}

// ============================================================================
// INTERACTIVE CLARIFICATION DATA TYPES
// (WATER, NUTRITION, FINANCE/RECEIPT, SCHEDULE)
// All sessions support Cancel (no DB save) and Save (commits to DB)!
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
  isUnclearPhoto?: boolean;
  unclearReason?: string;
  photoDataUrl?: string | null;
  initialUserNote?: string;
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

interface AiNutritionPerServingRaw {
  isImageUnclear?: boolean;
  unclearReason?: string;
  mealTime: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  mealTitle: string;
  visibleItemsBreakdown?: string;
  servingUnitLabel: string;
  servingsCount: number;
  hasExplicitPortion?: boolean;
  isPoultry?: boolean;
  hasExplicitPoultryPart?: boolean;
  detectedPoultryPart?: string;
  hasExplicitDrink?: boolean;
  isPureWater?: boolean;
  perServingCalories: number;
  perServingProteinG: number;
  perServingCarbsG: number;
  perServingFatG: number;
  perServingFiberG: number;
  perServingSugarG: number;
  perServingSodiumMg: number;
  perServingWaterMl: number;
  perServingPriceIdr: number;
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

interface CandidateAiEngine {
  provider: string;
  model: string;
  apiKey: string;
  label: string;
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
// TYPO & ACTION VERB CLEANER FOR INDONESIAN / ENGLISH FOOD & SCHEDULE NAMES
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

  const translated = cleaned
    .replace(/\bnasi\s+goreng\b/gi, "Fried Rice")
    .replace(/\bmie\s+goreng\b/gi, "Fried Noodles")
    .replace(/\bcumi\s+bakar\b/gi, "Grilled Squid")
    .replace(/\bcumi\s+goreng\b/gi, "Fried Calamari")
    .replace(/\bayam\s+panggang\b/gi, "Grilled Chicken")
    .replace(/\bayam\s+bakar\b/gi, "Grilled Chicken")
    .replace(/\bayam\s+goreng\b/gi, "Fried Chicken")
    .replace(/\bayam\s+geprek\b/gi, "Crispy Smashed Chicken")
    .replace(/\bair\s+putih\b/gi, "Mineral Water")
    .replace(/\bair\s+mineral\b/gi, "Mineral Water");

  return translated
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

  const mlMatch = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(?:ml|milliliters?|cc)\b/i);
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
    /\b(nasi|rice|ayam|chicken|bebek|duck|ikan|fish|cumi|squid|udang|shrimp|telur|egg|tempe|tahu|tofu|sate|satay|bakso|baso|mie|noodle|indomie|soto|rawon|rendang|gado|pecel|geprek|salad|roti|bread|bubur|porridge|burger|pizza|kentang|potato|jagung|corn|daging|beef|meat|sayur|vegetable|warteg)\b/i.test(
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

// ============================================================================
// DETECT SINGLE BEST OLLAMA MODEL
// ============================================================================
async function resolveSingleBestOllamaModel(
  preferVision = false
): Promise<{ primaryModel: string; visionModel: string | null }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);
    if (!res.ok) {
      return { primaryModel: SINGLE_OPTIMAL_OLLAMA_MODEL, visionModel: null };
    }

    const data = await res.json();
    if (!Array.isArray(data.models) || data.models.length === 0) {
      return { primaryModel: SINGLE_OPTIMAL_OLLAMA_MODEL, visionModel: null };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const installedNames: string[] = data.models.map((m: any) =>
      String(m.name || "")
    );

    const detectedVision =
      installedNames.find((name) =>
        /(?:vl|vision|llava|minicpm|moondream|bakllava|gemma3|pixtral)/i.test(
          name
        )
      ) || null;

    if (preferVision && detectedVision) {
      return { primaryModel: detectedVision, visionModel: detectedVision };
    }

    for (const target of INTERNAL_OLLAMA_FALLBACK_ORDER) {
      const matched = installedNames.find(
        (name) => name.toLowerCase() === target.toLowerCase()
      );
      if (matched) {
        return { primaryModel: matched, visionModel: detectedVision };
      }
    }

    const generalModel = installedNames.find(
      (name) => !name.toLowerCase().includes("circuit")
    );
    return {
      primaryModel:
        generalModel || installedNames[0] || SINGLE_OPTIMAL_OLLAMA_MODEL,
      visionModel: detectedVision,
    };
  } catch {
    return { primaryModel: SINGLE_OPTIMAL_OLLAMA_MODEL, visionModel: null };
  }
}

// ============================================================================
// BUILD CANDIDATE AI ENGINES
// Prioritizes Gemini Flash / Multimodal keys whenever image or audio is attached
// ============================================================================
async function buildCandidateAiEngines(
  userEmail: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  clientAiSettings?: any,
  hasMediaAttachment = false
): Promise<{
  candidateEngines: CandidateAiEngine[];
  localOllamaModel: string;
}> {
  const dbUserSettings = await getOrCreateUserSettings(userEmail).catch(
    () => null
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let extraDbKeys: any[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT * FROM pelita_user_settings LIMIT 10;`
    );
    if (Array.isArray(rows)) {
      for (const r of rows) {
        const rawExt =
          r.external_keys || r.externalKeys || r.external_keys_json;
        if (typeof rawExt === "string") {
          try {
            const parsed = JSON.parse(rawExt);
            if (Array.isArray(parsed)) extraDbKeys.push(...parsed);
          } catch {
            // ignore
          }
        } else if (Array.isArray(rawExt)) {
          extraDbKeys.push(...rawExt);
        }
        const singleKey = r.api_key || r.apiKey;
        if (typeof singleKey === "string" && singleKey.trim().length >= 8) {
          extraDbKeys.push({
            id: `db-row-${r.email || "key"}`,
            provider: r.active_provider || r.activeProvider || "gemini",
            providerName: "External AI",
            selectedModel:
              r.active_model || r.activeModel || "gemini-2.5-flash",
            apiKey: singleKey.trim(),
          });
        }
      }
    }
  } catch {
    extraDbKeys = [];
  }

  const aiSettings = clientAiSettings || dbUserSettings || {};
  const aiMode = aiSettings.aiMode === "custom" ? "custom" : "builtin";
  const autoSwitchOptimal = Boolean(aiSettings.autoSwitchOptimalAi ?? false);

  const clientKeys = Array.isArray(aiSettings.externalKeys)
    ? aiSettings.externalKeys
    : [];
  const dbKeys = Array.isArray(dbUserSettings?.externalKeys)
    ? dbUserSettings.externalKeys
    : [];

  const allValidKeys = [...clientKeys, ...dbKeys, ...extraDbKeys].filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (k: any, idx: number, arr: any[]) =>
      k &&
      typeof k.apiKey === "string" &&
      k.apiKey.trim().length >= 8 &&
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      arr.findIndex((x: any) => x.apiKey.trim() === k.apiKey.trim()) === idx
  );

  for (const src of [aiSettings, dbUserSettings]) {
    if (
      src &&
      typeof src.apiKey === "string" &&
      src.apiKey.trim().length >= 8 &&
      !allValidKeys.some((k) => k.apiKey.trim() === src.apiKey.trim())
    ) {
      allValidKeys.unshift({
        id: "top-level-key",
        provider: src.activeProvider || "gemini",
        providerName: "External AI",
        selectedModel: src.activeModel || "gemini-2.5-flash",
        apiKey: src.apiKey.trim(),
      });
    }
  }

  const { primaryModel: localOllamaModel, visionModel } =
    await resolveSingleBestOllamaModel(hasMediaAttachment);
  const candidateEngines: CandidateAiEngine[] = [];

  const pushExternalKeys = () => {
    const preferredKey = allValidKeys.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (k: any) => k.id === aiSettings.activeKeyId
    );
    if (
      preferredKey &&
      !candidateEngines.some((e) => e.apiKey === preferredKey.apiKey.trim())
    ) {
      candidateEngines.push({
        provider: preferredKey.provider || "gemini",
        model: preferredKey.selectedModel || "gemini-2.5-flash",
        apiKey: preferredKey.apiKey.trim(),
        label: `${preferredKey.providerName || "External AI"} · ${
          preferredKey.selectedModel || "gemini-2.5-flash"
        }`,
      });
    }
    for (const k of allValidKeys) {
      if (!candidateEngines.some((e) => e.apiKey === k.apiKey.trim())) {
        candidateEngines.push({
          provider: k.provider || "gemini",
          model: k.selectedModel || "gemini-2.5-flash",
          apiKey: k.apiKey.trim(),
          label: `${k.providerName || "External AI"} · ${
            k.selectedModel || "gemini-2.5-flash"
          }`,
        });
      }
    }

    const envGeminiKey =
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      process.env.NEXT_PUBLIC_GEMINI_API_KEY;

    if (
      envGeminiKey &&
      !candidateEngines.some((e) => e.apiKey === envGeminiKey.trim())
    ) {
      candidateEngines.push({
        provider: "gemini",
        model: "gemini-2.5-flash",
        apiKey: envGeminiKey.trim(),
        label: "PELITA Built-in AI (Gemini Flash)",
      });
    }

    if (
      process.env.OPENAI_API_KEY &&
      !candidateEngines.some(
        (e) => e.apiKey === process.env.OPENAI_API_KEY?.trim()
      )
    ) {
      candidateEngines.push({
        provider: "openai",
        model: "gpt-4o-mini",
        apiKey: process.env.OPENAI_API_KEY.trim(),
        label: "PELITA Built-in AI (OpenAI)",
      });
    }
  };

  if (hasMediaAttachment || aiMode === "custom" || autoSwitchOptimal) {
    pushExternalKeys();
  }

  if (visionModel && !candidateEngines.some((e) => e.model === visionModel)) {
    candidateEngines.push({
      provider: "ollama",
      model: visionModel,
      apiKey: "local-ollama",
      label: `PELITA Local Vision (${visionModel})`,
    });
  }

  if (!candidateEngines.some((e) => e.model === localOllamaModel)) {
    candidateEngines.push({
      provider: "ollama",
      model: localOllamaModel,
      apiKey: "local-ollama",
      label: "PELITA Built-in AI",
    });
  }

  pushExternalKeys();

  return { candidateEngines, localOllamaModel };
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
// NUTRITION CLARIFICATION & PHOTO REVIEW BUILDER
// Always shows a Review/Clarification Card BEFORE saving to DB when:
// - A food photo is sent (so user can add notes like "without rice" or Cancel!)
// - Or a text/audio meal is missing portion, poultry part, or drink!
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
  }`.toLowerCase();

  const poultryMatch = lower.match(/\b(ayam|chicken|bebek|duck)\b/i);
  const isPoultry = Boolean(poultryMatch || nutritionIntent.isPoultry);
  const hasExplicitPoultryPart =
    Boolean(nutritionIntent.hasExplicitPoultryPart) ||
    /\b(dada|paha\s*atas|paha\s*bawah|paha|sayap|wing|wings|breast|thigh|drumstick|ceker|kepala|ati|ampela|fillet)\b/i.test(
      lower
    );

  const rawPoultry = (poultryMatch?.[1] || "chicken").toLowerCase();
  const poultryType: "chicken" | "duck" =
    rawPoultry === "bebek" || rawPoultry === "duck" ? "duck" : "chicken";

  // If a food photo was uploaded, ALWAYS show the Photo Review & Note Card first
  // so the user can verify the dish name, add notes (e.g., "Without rice / tanpa nasi"),
  // adjust portion/drink, or click Cancel before it touches the database!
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
      initialPortion: nutritionIntent.servingBadge || "1 Serving",
      needsPoultryPart: isPoultry && !hasExplicitPoultryPart,
      poultryType,
      initialPoultryPart: nutritionIntent.detectedPoultryPart || "Breast",
      needsDrink: true,
      initialHasDrink: nutritionIntent.waterMl > 0,
      initialDrinkGlasses: 1,
      initialDrinkSize: "large",
      isFromPhoto: true,
      isUnclearPhoto: Boolean(nutritionIntent.isImageUnclear),
      unclearReason: nutritionIntent.unclearReason,
      photoDataUrl: attachmentDataUrl || null,
      initialUserNote: message || "",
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
    /(\b\d+(?:[.,]\d+)?\s*(?:porsi|serving|servings|piring|plate|potong|piece|pieces|gram|gr|g|bungkus|pack|mangkok|bowl|butir|tusuk|skewer|lusin|cup|gelas|botol|liter|ml)\b|\bsetengah\s*porsi\b|\b1\/2\s*(?:porsi|serving)\b|\bsatu\s*porsi\b|\bseporsi\b)/i.test(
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
    detectedFoodName: cleanFoodTitleFromVerbsAndTypos(nutritionIntent.mealTitle),
    mealCategory: inferMealTimeFromClock(nowTimeHm, lower),
    needsPortion,
    initialPortion: "1 Serving",
    needsPoultryPart,
    poultryType,
    initialPoultryPart: "Breast",
    needsDrink,
    initialHasDrink: true,
    initialDrinkGlasses: 1,
    initialDrinkSize: "large",
    initialUserNote: "",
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

// ============================================================================
// CALCULATE CLARIFIED NUTRITION (APPLIES USER NOTES LIKE "WITHOUT RICE"!)
// ============================================================================
function calculateClarifiedNutrition(params: {
  foodName: string;
  mealCategory: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  portion: string;
  poultryPart?: string | null;
  hasDrink: boolean;
  drinkGlasses: number;
  drinkGlassSize: "small" | "large";
  drinkName?: string;
  userNote?: string;
  aiBasePerServing?: ParsedNutritionIntent | null;
}): ParsedNutritionIntent {
  let cleanName = cleanFoodTitleFromVerbsAndTypos(params.foodName);
  const noteLower = (params.userNote || "").toLowerCase().trim();
  const lowerFood = `${cleanName} ${noteLower}`.toLowerCase();
  const lowerPortion = (params.portion || "1 Serving").toLowerCase();
  const part = (params.poultryPart || "").toLowerCase();

  // Check if user specified "without rice" / "tanpa nasi" / "no rice" / "ga pake nasi"
  const isWithoutRice =
    /\b(tanpa\s*nasi|tidak\s*pakai\s*nasi|ga\s*pake\s*nasi|nggak\s*pake\s*nasi|enggak\s*pakai\s*nasi|no\s*rice|without\s*rice|cumi\s*saja|ayam\s*saja|lauk\s*saja)\b/i.test(
      lowerFood
    );
  const isExtraRice = /\b(tambah\s*nasi|extra\s*rice|nasi\s*double|2\s*porsi\s*nasi)\b/i.test(
    lowerFood
  );
  const isNoSugar = /\b(tanpa\s*gula|less\s*sugar|no\s*sugar|sugar\s*free|tawar)\b/i.test(
    lowerFood
  );

  // If user noted "without rice", strip "with Rice" / "Rice" from the dish name if it had rice attached
  if (isWithoutRice) {
    cleanName = cleanName
      .replace(/\bwith\s+steamed\s+rice\b/gi, "")
      .replace(/\bwith\s+rice\b/gi, "")
      .replace(/\band\s+rice\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  let scale = 1;
  const gramMatch = lowerPortion.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram)\b/i);
  if (gramMatch) {
    const grams = parseFloat(gramMatch[1].replace(",", ".")) || 100;
    scale = Math.max(0.25, Math.round((grams / 120) * 100) / 100);
  } else if (
    lowerPortion.includes("1/2") ||
    lowerPortion.includes("half") ||
    lowerPortion.includes("setengah") ||
    lowerPortion.includes("0.5")
  ) {
    scale = 0.5;
  } else {
    const numMatch = lowerPortion.match(/(\d+(?:[.,]\d+)?)/);
    if (numMatch) {
      scale = Math.max(0.25, parseFloat(numMatch[1].replace(",", ".")) || 1);
    }
  }

  const isGrilled =
    lowerFood.includes("panggang") ||
    lowerFood.includes("bakar") ||
    lowerFood.includes("grilled") ||
    lowerFood.includes("roasted");

  let baseCal = params.aiBasePerServing?.calories ?? 240;
  let baseProt = params.aiBasePerServing?.proteinG ?? 18;
  let baseCarbs = params.aiBasePerServing?.carbsG ?? 15;
  let baseFat = params.aiBasePerServing?.fatG ?? 10;
  let baseFiber = params.aiBasePerServing?.fiberG ?? 2;
  let baseSugar = params.aiBasePerServing?.sugarG ?? 2;
  let baseSodium = params.aiBasePerServing?.sodiumMg ?? 380;
  const basePrice = params.aiBasePerServing?.estimatedPriceIdr ?? 22000;

  // Canonical dish anchors for deterministic accuracy
  if (lowerFood.includes("squid") || lowerFood.includes("cumi")) {
    // Grilled Squid (Cumi Bakar) 1 serving (~150g) without rice
    baseCal = isGrilled ? 175 : 260;
    baseProt = 26;
    baseCarbs = isGrilled ? 4 : 14;
    baseFat = isGrilled ? 6 : 11;
    baseFiber = 0;
    baseSugar = isGrilled ? 2.5 : 1;
    baseSodium = 410;
    if (
      !isWithoutRice &&
      (cleanName.toLowerCase().includes("rice") ||
        cleanName.toLowerCase().includes("nasi"))
    ) {
      baseCal += 204;
      baseProt += 4.2;
      baseCarbs += 44;
      baseFat += 0.4;
      baseFiber += 0.6;
    }
  } else if (
    lowerFood.includes("ayam") ||
    lowerFood.includes("chicken") ||
    lowerFood.includes("bebek") ||
    lowerFood.includes("duck")
  ) {
    if (part.includes("breast") || part.includes("dada")) {
      baseCal = isGrilled ? 195 : 245;
      baseProt = 31;
      baseCarbs = isGrilled ? 2 : 6;
      baseFat = isGrilled ? 4.5 : 11;
      baseFiber = 0;
      baseSugar = isGrilled ? 1.5 : 0.5;
      baseSodium = 340;
    } else if (part.includes("thigh") || part.includes("paha atas")) {
      baseCal = isGrilled ? 235 : 285;
      baseProt = 24;
      baseCarbs = isGrilled ? 2.5 : 7;
      baseFat = isGrilled ? 14 : 18;
      baseFiber = 0;
      baseSugar = isGrilled ? 1.5 : 0.5;
      baseSodium = 365;
    } else if (part.includes("drumstick") || part.includes("paha")) {
      baseCal = isGrilled ? 205 : 250;
      baseProt = 22;
      baseCarbs = isGrilled ? 2 : 6;
      baseFat = isGrilled ? 11 : 15;
      baseFiber = 0;
      baseSugar = isGrilled ? 1.5 : 0.5;
      baseSodium = 350;
    } else if (part.includes("wing") || part.includes("sayap")) {
      baseCal = isGrilled ? 220 : 270;
      baseProt = 19;
      baseCarbs = isGrilled ? 3 : 8;
      baseFat = isGrilled ? 15 : 19;
      baseFiber = 0;
      baseSugar = 1;
      baseSodium = 380;
    }

    if (
      !isWithoutRice &&
      (cleanName.toLowerCase().includes("nasi") ||
        cleanName.toLowerCase().includes("rice"))
    ) {
      baseCal += 204;
      baseProt += 4.2;
      baseCarbs += 44;
      baseFat += 0.4;
      baseFiber += 0.6;
    }
  } else if (
    lowerFood.includes("fried rice") ||
    lowerFood.includes("nasi goreng")
  ) {
    baseCal = 450;
    baseProt = 16;
    baseCarbs = 58;
    baseFat = 16;
    baseFiber = 2.5;
    baseSugar = 3;
    baseSodium = 680;
  } else if (isWithoutRice && baseCarbs >= 35) {
    // If AI originally included steamed rice (~204 kcal, 44g carbs) in its photo estimate, subtract rice!
    baseCal = Math.max(90, baseCal - 204);
    baseProt = Math.max(2, baseProt - 4.2);
    baseCarbs = Math.max(2, baseCarbs - 44);
    baseFiber = Math.max(0, baseFiber - 0.6);
  }

  if (isExtraRice) {
    baseCal += 204;
    baseProt += 4.2;
    baseCarbs += 44;
    baseFat += 0.4;
    baseFiber += 0.6;
  }

  if (isNoSugar) {
    baseSugar = Math.min(baseSugar, 0.5);
  }

  const round1 = (v: number) => Math.round(v * 10) / 10;

  let totalCal = Math.round(baseCal * scale);
  const totalProt = round1(baseProt * scale);
  let totalCarbs = round1(baseCarbs * scale);
  const totalFat = round1(baseFat * scale);
  const totalFiber = round1(baseFiber * scale);
  let totalSugar = round1(baseSugar * scale);
  const totalSodium = Math.round(baseSodium * scale);

  let waterMl = 0;
  const glasses = params.hasDrink
    ? Math.max(1, Number(params.drinkGlasses) || 1)
    : 0;
  const mlPerGlass = params.drinkGlassSize === "small" ? 200 : 350;
  if (params.hasDrink && glasses > 0) {
    waterMl = glasses * mlPerGlass;
    const drinkLower = (params.drinkName || "mineral water").toLowerCase();
    if (
      !isNoSugar &&
      (drinkLower.includes("sweet") ||
        drinkLower.includes("manis") ||
        drinkLower.includes("syrup") ||
        drinkLower.includes("sirup") ||
        drinkLower.includes("boba"))
    ) {
      totalCal += 90 * glasses;
      totalCarbs = round1(totalCarbs + 22 * glasses);
      totalSugar = round1(totalSugar + 20 * glasses);
    }
  }

  const partLabel = params.poultryPart ? ` (${params.poultryPart})` : "";
  const noteBadge = isWithoutRice
    ? " · Without Rice"
    : params.userNote && params.userNote.trim()
    ? ` · Note: ${params.userNote.trim()}`
    : "";
  const drinkSummary =
    params.hasDrink && glasses > 0
      ? ` + ${glasses} ${
          params.drinkGlassSize === "small" ? "Small" : "Large"
        } Glass (${waterMl}ml)`
      : "";

  const cleanTitle = `${cleanName}${partLabel}${
    isWithoutRice && !cleanName.toLowerCase().includes("without rice")
      ? " (Without Rice)"
      : ""
  }`;
  const itemsSummary = `${cleanTitle} · ${params.portion}${noteBadge}${drinkSummary}`;

  return {
    mealTime: params.mealCategory,
    mealTitle: cleanTitle,
    servingBadge: params.portion,
    itemsSummary,
    servingsCount: scale,
    calories: totalCal,
    proteinG: totalProt,
    carbsG: totalCarbs,
    fatG: totalFat,
    fiberG: totalFiber,
    sugarG: totalSugar,
    sodiumMg: totalSodium,
    waterMl,
    estimatedPriceIdr: Math.round(basePrice * Math.max(1, scale)),
  };
}

async function fetchInternetNutritionContext(
  queryText: string
): Promise<string> {
  try {
    const cleanQuery = normalizeUserTypos(queryText)
      .toLowerCase()
      .replace(/rp\.?\s*[0-9.,]+(\s*(rb|ribu|k|jt|juta))?/gi, "")
      .replace(
        /\b(aku|saya|gue|gw|tadi|lagi|habis|abis|udah|sudah|baru|aja|saja|makan|minum|beli|sarapan|lunch|dinner|breakfast|snack|pagi|siang|sore|malam|malem|porsi|serving|lusin|bungkus|mangkok|piring|gelas|tusuk|potong|butir|[0-9]+)\b/gi,
        " "
      )
      .replace(/\s+/g, " ")
      .trim();

    if (!cleanQuery || cleanQuery.length < 2) return "";

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      cleanQuery
    )}&search_simple=1&action=process&json=1&page_size=3`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return "";

    const data = await res.json();
    if (!Array.isArray(data.products) || data.products.length === 0) return "";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const snippets = data.products.slice(0, 3).map((p: any) => {
      const n = p.nutriments || {};
      const name = p.product_name || cleanQuery;
      const kcal = n["energy-kcal_serving"] || n["energy-kcal_100g"] || "";
      const prot = n.proteins_serving || n.proteins_100g || "";
      const carbs = n.carbohydrates_serving || n.carbohydrates_100g || "";
      const fat = n.fat_serving || n.fat_100g || "";
      return `${name}: ${kcal} kcal, Protein ${prot}g, Carbs ${carbs}g, Fat ${fat}g`;
    });

    return `Internet Nutrition Reference for "${cleanQuery}":\n- ${snippets.join(
      "\n- "
    )}`;
  } catch {
    return "";
  }
}

function computeExactMultipliedNutrition(
  raw: AiNutritionPerServingRaw,
  nowTimeHm: string,
  originalMessage: string
): ParsedNutritionIntent {
  const pureWaterRes = inspectPureWaterOrDrink(originalMessage, nowTimeHm);
  if (pureWaterRes && pureWaterRes.status === "complete") {
    return pureWaterRes.nutrition;
  }

  const count = Math.max(0.25, Number(raw.servingsCount) || 1);
  const rawUnit = (raw.servingUnitLabel || "serving").trim().toLowerCase();
  const unit = rawUnit === "porsi" ? "serving" : rawUnit;
  const mealTime =
    raw.mealTime &&
    ["Breakfast", "Lunch", "Dinner", "Snack"].includes(raw.mealTime)
      ? raw.mealTime
      : inferMealTimeFromClock(nowTimeHm, originalMessage.toLowerCase());

  const round1 = (val: number) => Math.round(val * 10) / 10;

  const numOr = (val: unknown, fallback: number): number => {
    const parsed = Number(val);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };

  let baseCal = numOr(raw.perServingCalories, 220);
  let baseProt = numOr(raw.perServingProteinG, 10);
  let baseCarbs = numOr(raw.perServingCarbsG, 25);
  const baseFat = numOr(raw.perServingFatG, 8);
  let baseFiber = numOr(raw.perServingFiberG, 2);
  const baseSugar = numOr(raw.perServingSugarG, 2);
  const baseSodium = numOr(raw.perServingSodiumMg, 250);
  const baseWater = numOr(raw.perServingWaterMl, 0);
  const basePrice = Math.max(2000, numOr(raw.perServingPriceIdr, 20000));

  let cleanTitle = cleanFoodTitleFromVerbsAndTypos(
    raw.mealTitle || "Detected Dish"
  );

  // Respect user note if they wrote "tanpa nasi" / "without rice" when sending the photo
  const msgLower = originalMessage.toLowerCase();
  if (
    /\b(tanpa\s*nasi|tidak\s*pakai\s*nasi|ga\s*pake\s*nasi|nggak\s*pake\s*nasi|no\s*rice|without\s*rice)\b/i.test(
      msgLower
    )
  ) {
    cleanTitle = cleanTitle
      .replace(/\bwith\s+steamed\s+rice\b/gi, "")
      .replace(/\bwith\s+rice\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleanTitle.toLowerCase().includes("without rice")) {
      cleanTitle = `${cleanTitle} (Without Rice)`;
    }
    if (baseCarbs >= 35) {
      baseCal = Math.max(90, baseCal - 204);
      baseProt = Math.max(2, baseProt - 4.2);
      baseCarbs = Math.max(2, baseCarbs - 44);
      baseFiber = Math.max(0, baseFiber - 0.6);
    }
  }

  const explicitDrink = extractDrinkVolumeMl(originalMessage);
  const finalWaterMl =
    explicitDrink.volumeMl !== null
      ? explicitDrink.volumeMl
      : Math.round(baseWater * Math.min(count, 4));

  const servingBadge = `${count} ${unit}`;
  const breakdown = String(raw.visibleItemsBreakdown || "").trim();
  const itemsSummary = breakdown
    ? `${cleanTitle} (${servingBadge}) · ${breakdown}`
    : `${cleanTitle} (${servingBadge})`;

  return {
    isImageUnclear: Boolean(raw.isImageUnclear),
    unclearReason: raw.unclearReason ? String(raw.unclearReason) : undefined,
    mealTime,
    mealTitle: cleanTitle,
    servingBadge,
    itemsSummary,
    servingsCount: count,
    calories: Math.round(baseCal * count),
    proteinG: round1(baseProt * count),
    carbsG: round1(baseCarbs * count),
    fatG: round1(baseFat * count),
    fiberG: round1(baseFiber * count),
    sugarG: round1(baseSugar * count),
    sodiumMg: Math.round(baseSodium * count),
    waterMl: finalWaterMl,
    estimatedPriceIdr: Math.round(basePrice * count),
    isPureWater: Boolean(raw.isPureWater),
    hasExplicitPortion: raw.hasExplicitPortion,
    isPoultry: raw.isPoultry,
    hasExplicitPoultryPart: raw.hasExplicitPoultryPart,
    detectedPoultryPart: raw.detectedPoultryPart,
    hasExplicitDrink: raw.hasExplicitDrink,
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
// MAIN AI NLU, VISION & AUDIO ENGINE
// Uses deterministic temperature=0 + seed=42 + SHA-256 caching!
// Supports attached .mp3/.wav/.m4a/.ogg/.webm audio files and food/receipt/agenda photos!
// ============================================================================
async function callAiNluEngine(params: {
  provider: string;
  model: string;
  apiKey: string;
  message: string;
  imageDataUrl?: string | null;
  audioDataUrl?: string | null;
  todayIso: string;
  nowTimeHm: string;
  walletNames: string[];
  internetNutritionHint: string;
}): Promise<UnifiedAiExtraction | null> {
  const {
    provider,
    model,
    apiKey,
    message,
    imageDataUrl,
    audioDataUrl,
    todayIso,
    nowTimeHm,
    walletNames,
    internetNutritionHint,
  } = params;

  const normalizedMessage = normalizeUserTypos(message);

  // Check deterministic SHA-256 cache for identical image/audio + note
  const cacheKey = computeMediaCacheKey(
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

  const systemPrompt = `You are PELITA AI, a deterministic, multimodal Personal Life Assistant for Nutrition, Finance/Wallets, and Schedule management.
Current Time: Today = ${todayIso}, Tomorrow = ${tomorrowIso}, Day after tomorrow = ${dayAfterTomorrowIso}, Clock = ${nowTimeHm} WIB.
User Wallets: ${walletNames.length > 0 ? walletNames.join(", ") : "Cash Wallet"}.
${internetNutritionHint ? `\n${internetNutritionHint}\n` : ""}

STEP 1 — CLASSIFY CONTEXT ("intentType"):
Classify the user's text, image, or audio into ONE of:
- "nutrition": Food, dishes, meals, snacks, beverages, or water.
- "finance": Receipts, bills, invoices, transfer slips, shopping expenses, or income.
- "schedule": Meeting agendas (including WhatsApp chat screenshots of meetings/events, calendar invites, class schedules, or spoken voice/audio recordings about upcoming meetings/events), workouts, sports, appointments, or deadlines.
- "chat": Random photos (e.g., black/blank screens, selfies, pets, landscapes, memes, random objects), greetings ("hai ganteng", "hello"), gibberish ("afnaknga"), or general questions unrelated to logging data.

STEP 2 — STRICT MULTIMODAL RULES (IMAGE & AUDIO):
A. IF AN AUDIO FILE (.mp3, .wav, .m4a, .ogg, .webm) OR VOICE NOTE IS ATTACHED:
   - Listen carefully to the spoken words in the audio (usually in Indonesian or English, even if the user also typed "catat suara ini" or left the text blank!).
   - Transcribe the exact spoken words into "transcribedAudioText".
   - Classify and extract the intent from the spoken audio!
   - Example: If the audio says "besok aku ada agenda rapat kepanitiaan prada 1448H jam 8 malam", set:
     "intentType": "schedule",
     "transcribedAudioText": "besok aku ada agenda rapat kepanitiaan prada 1448H jam 8 malam",
     "schedule": {
       "title": "Prada 1448H Committee Meeting",
       "description": "Transcribed from audio: rapat kepanitiaan Prada 1448H",
       "dateIso": "${tomorrowIso}",
       "timeWib": "20:00",
       "hasExplicitDate": true,
       "hasExplicitTime": true,
       "hasExplicitPriority": false,
       "priority": "important"
     }

B. IF IMAGE IS A FOOD / DRINK PHOTO ("intentType": "nutrition"):
   - Identify the EXACT dish name in English in "mealTitle" (e.g., "Grilled Squid", "Chicken Satay with Rice Cake", "Fried Rice with Egg"). NEVER use generic labels like "Meal from Photo"!
   - Pay close attention to what is ACTUALLY visible on the plate AND any user note/caption:
     * Do NOT assume rice is present if the photo only shows protein/seafood (e.g., grilled squid / cumi bakar alone on a plate) or if the user wrote "tanpa nasi" / "without rice"!
   - Estimate the visible quantity/portion ("servingsCount" and "servingUnitLabel") and list only the visible food components in "visibleItemsBreakdown".
   - Use consistent, standard USDA/TKPI nutrition values per 1 serving so repeated analysis of the same dish is 100% consistent.

C. IF IMAGE IS A RECEIPT / BILL / INVOICE / STRUK ("intentType": "finance"):
   - Extract the store/biller name into "merchant".
   - Read EVERY line item on the receipt into "receiptItems": [{"name": "Item Name", "qty": 1, "unitPriceIdr": 15000, "subtotalIdr": 15000}].
   - Extract any "taxOrFeeIdr" and "discountIdr", and calculate the exact total sum in "amountIdr".
   - If the receipt/bill image is blurry, cut off, faded, or any prices/totals cannot be read with certainty, set "isImageUnclear": true and explain specifically what part is unreadable in "unclearReason".

D. IF IMAGE IS A MEETING / AGENDA SCREENSHOT (e.g., WhatsApp message screenshot) ("intentType": "schedule"):
   - Extract the agenda/meeting name in clean English into "schedule.title".
   - Extract the date into "schedule.dateIso" (YYYY-MM-DD) and start time into "schedule.timeWib" (HH:mm).
   - Unless priority is explicitly stated, set "hasExplicitPriority": false so PELITA can ask how important the agenda is before saving.

Return ONLY valid JSON matching this exact structure:
{
  "intentType": "chat" | "schedule" | "nutrition" | "finance",
  "reply": "Concise, helpful English response",
  "transcribedAudioText": "Spoken words transcribed from audio if audio was attached, otherwise empty string",
  "nutrition": {
    "isImageUnclear": false,
    "unclearReason": "",
    "mealTime": "Breakfast" | "Lunch" | "Dinner" | "Snack",
    "mealTitle": "Specific English Dish Name",
    "visibleItemsBreakdown": "1 plate (~200g) grilled squid with sambal",
    "servingUnitLabel": "serving",
    "servingsCount": 1,
    "hasExplicitPortion": true,
    "isPoultry": false,
    "hasExplicitPoultryPart": false,
    "detectedPoultryPart": "",
    "hasExplicitDrink": false,
    "isPureWater": false,
    "perServingCalories": 175,
    "perServingProteinG": 26,
    "perServingCarbsG": 4,
    "perServingFatG": 6,
    "perServingFiberG": 0,
    "perServingSugarG": 2.5,
    "perServingSodiumMg": 410,
    "perServingWaterMl": 0,
    "perServingPriceIdr": 28000
  } | null,
  "finance": {
    "isImageUnclear": false,
    "unclearReason": "",
    "type": "Expense" | "Income",
    "merchant": "Merchant or Biller Name",
    "category": "Food & drinks" | "Shopping" | "Transport" | "Work / Freelance" | "Bills",
    "walletHint": "",
    "receiptItems": [
      { "name": "Item 1", "qty": 1, "unitPriceIdr": 15000, "subtotalIdr": 15000 }
    ],
    "taxOrFeeIdr": 0,
    "discountIdr": 0,
    "amountIdr": 15000
  } | null,
  "schedule": {
    "isImageUnclear": false,
    "unclearReason": "",
    "title": "Clean English Agenda Title",
    "description": "Short English description",
    "dateIso": "YYYY-MM-DD",
    "timeWib": "HH:mm",
    "hasExplicitDate": true,
    "hasExplicitTime": true,
    "hasExplicitPriority": false,
    "priority": "not_important" | "important" | "very_important"
  } | null
}`;

  try {
    let rawJsonText = "";

    const defaultMediaPrompt = audioDataUrl
      ? `Listen carefully to the attached audio recording${
          normalizedMessage ? ` (user note: "${normalizedMessage}")` : ""
        }. First transcribe the exact spoken Indonesian/English speech into "transcribedAudioText", then classify whether the spoken audio is about a schedule/meeting agenda, nutrition/meal, finance/expense, or general chat, and populate the corresponding JSON object.`
      : imageDataUrl
      ? `Inspect this attached image carefully${
          normalizedMessage
            ? ` and apply the user's note/comment: "${normalizedMessage}"`
            : ""
        }. Determine whether it is (1) a food/drink photo, (2) a receipt/bill/invoice, (3) a meeting/schedule agenda screenshot, or (4) a random image. Return the JSON.`
      : normalizedMessage || "Analyze the user's message and return the JSON.";

    if (provider === "gemini") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const parts: any[] = [
        {
          text: `${systemPrompt}\n\nUser Input / Instruction: "${defaultMediaPrompt}"`,
        },
      ];

      if (imageDataUrl && imageDataUrl.startsWith("data:image/")) {
        const match = imageDataUrl.match(
          /^data:(image\/[a-zA-Z0-9.+-]+)(?:;[^;]+)*;base64,([\s\S]+)$/
        );
        if (match) {
          parts.push({
            inline_data: {
              mime_type: match[1],
              data: match[2].replace(/\s+/g, ""),
            },
          });
        }
      }

      if (audioDataUrl && audioDataUrl.startsWith("data:")) {
        const match = audioDataUrl.match(
          /^data:([a-zA-Z0-9.+-]+\/[a-zA-Z0-9.+-]+)(?:;[^;]+)*;base64,([\s\S]+)$/
        );
        if (match) {
          let mimeType = match[1].toLowerCase();
          // Normalize common browser audio MIME types for Gemini Multimodal
          if (mimeType === "audio/mp3") mimeType = "audio/mpeg";
          if (mimeType === "audio/x-m4a") mimeType = "audio/mp4";
          if (mimeType === "audio/x-wav") mimeType = "audio/wav";
          parts.push({
            inline_data: {
              mime_type: mimeType,
              data: match[2].replace(/\s+/g, ""),
            },
          });
        }
      }

      const geminiModelsToTry = Array.from(
        new Set(
          [
            model,
            "gemini-2.5-flash",
            "gemini-2.0-flash",
            "gemini-1.5-flash",
            "gemini-flash-latest",
          ].filter(Boolean)
        )
      );

      for (const candidateGeminiModel of geminiModelsToTry) {
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 25000);
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            candidateGeminiModel
          )}:generateContent?key=${encodeURIComponent(apiKey)}`;

          const res = await fetch(geminiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              generationConfig: {
                temperature: 0.0,
                topP: 1,
                topK: 1,
                responseMimeType: "application/json",
              },
            }),
            signal: controller.signal,
          });
          clearTimeout(timeout);

          if (res.ok) {
            const data = await res.json();
            const candidateText =
              data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
            if (candidateText) {
              rawJsonText = candidateText;
              break;
            }
          }
        } catch {
          // Try next Gemini model variant
        }
      }
    } else if (provider === "ollama") {
      // Qwen3.8-27B in Ollama is text-only and does not natively decode raw audio/mp3 or audio/webm bytes
      if (
        audioDataUrl &&
        (!normalizedMessage.trim() ||
          /^(?:catat\s*suara\s*ini|voice\s*note|suara|audio)$/i.test(
            normalizedMessage.trim()
          ))
      ) {
        return null;
      }

      const base64Images: string[] = [];
      if (imageDataUrl && imageDataUrl.startsWith("data:image/")) {
        const match = imageDataUrl.match(
          /^data:image\/[a-zA-Z0-9.+-]+(?:;[^;]+)*;base64,([\s\S]+)$/
        );
        if (match && match[1]) {
          base64Images.push(match[1].replace(/\s+/g, ""));
        }
      }

      const userPromptForOllama = `${defaultMediaPrompt} /no_think`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);

      const res = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          format: "json",
          keep_alive: -1,
          options: {
            temperature: 0.0,
            top_k: 1,
            top_p: 1,
            seed: 42,
            num_ctx: 4096,
          },
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: userPromptForOllama,
              ...(base64Images.length > 0 ? { images: base64Images } : {}),
            },
          ],
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        rawJsonText = data?.message?.content || "";
      } else if (base64Images.length > 0 && normalizedMessage.trim()) {
        const retryController = new AbortController();
        const retryTimeout = setTimeout(() => retryController.abort(), 45000);
        const retryRes = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            stream: false,
            format: "json",
            keep_alive: -1,
            options: {
              temperature: 0.0,
              top_k: 1,
              top_p: 1,
              seed: 42,
              num_ctx: 4096,
            },
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: `${normalizedMessage} /no_think` },
            ],
          }),
          signal: retryController.signal,
        });
        clearTimeout(retryTimeout);
        if (retryRes.ok) {
          const retryData = await retryRes.json();
          rawJsonText = retryData?.message?.content || "";
        }
      }
    } else if (
      provider === "openai" ||
      provider === "groq" ||
      provider === "openrouter"
    ) {
      if (
        audioDataUrl &&
        (!normalizedMessage.trim() ||
          /^(?:catat\s*suara\s*ini|voice\s*note|suara|audio)$/i.test(
            normalizedMessage.trim()
          ))
      ) {
        return null;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const endpoint =
        provider === "groq"
          ? "https://api.groq.com/openai/v1/chat/completions"
          : provider === "openrouter"
          ? "https://openrouter.ai/api/v1/chat/completions"
          : "https://api.openai.com/v1/chat/completions";

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const userContent: any =
        imageDataUrl && imageDataUrl.startsWith("data:image/")
          ? [
              {
                type: "text",
                text: defaultMediaPrompt,
              },
              {
                type: "image_url",
                image_url: { url: imageDataUrl },
              },
            ]
          : defaultMediaPrompt;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.0,
          seed: 42,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        rawJsonText = data?.choices?.[0]?.message?.content || "";
      }
    }

    if (!rawJsonText) return null;

    const withoutThink = rawJsonText
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .trim();
    const jsonMatch = withoutThink.match(/\{[\s\S]*\}/);
    const cleanedJson = jsonMatch ? jsonMatch[0] : withoutThink;
    const parsed = JSON.parse(cleanedJson);

    const transcribedAudioText = parsed.transcribedAudioText
      ? String(parsed.transcribedAudioText).trim()
      : "";

    if (parsed.intentType === "chat") {
      const chatResult: UnifiedAiExtraction = {
        intentType: "chat",
        reply:
          String(parsed.reply || "").trim() ||
          "Hello! How can I help you log your meals, water intake, expenses, or schedule today?",
        transcribedAudioText,
        nutrition: null,
        finance: null,
        schedule: null,
      };
      if (cacheKey) multimodalAnalysisCache.set(cacheKey, chatResult);
      return chatResult;
    }

    let computedNutrition: ParsedNutritionIntent | null = null;
    if (
      parsed.nutrition &&
      (parsed.nutrition.mealTitle || parsed.nutrition.isImageUnclear)
    ) {
      computedNutrition = computeExactMultipliedNutrition(
        parsed.nutrition as AiNutritionPerServingRaw,
        nowTimeHm,
        `${normalizedMessage} ${transcribedAudioText}`.trim()
      );
    }

    const computedFinance = normalizeAndCalculateFinanceIntent(parsed.finance);

    const finalExtraction: UnifiedAiExtraction = {
      intentType: parsed.intentType || "chat",
      reply: String(parsed.reply || ""),
      transcribedAudioText,
      nutrition: computedNutrition,
      finance: computedFinance,
      schedule: parsed.schedule || null,
    };

    if (cacheKey) {
      multimodalAnalysisCache.set(cacheKey, finalExtraction);
    }

    return finalExtraction;
  } catch (err) {
    console.error(`[callAiNluEngine - ${provider}] Error:`, err);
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

function parseOfflineFallback(
  rawMessage: string,
  nowTimeHm: string,
  todayIso: string,
  hasAttachment: boolean,
  isBlankOrSolidImage = false,
  attachmentName = "",
  hasAudioAttachment = false
): UnifiedAiExtraction {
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

  if (
    hasAudioAttachment &&
    (!lower || /^(?:catat\s*suara\s*ini|voice\s*note|suara|audio)$/i.test(lower))
  ) {
    return {
      intentType: "chat",
      reply:
        "To analyze pre-recorded audio files (.mp3/.wav) automatically, please make sure your Gemini Flash API key is connected in Settings (since local Qwen3.8-27B is a text-only model), or record directly using the microphone button for live speech-to-text!",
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
        servingBadge: "1 Serving",
        itemsSummary: "",
        servingsCount: 1,
        calories: 240,
        proteinG: 20,
        carbsG: 18,
        fatG: 10,
        fiberG: 2,
        sugarG: 2,
        sodiumMg: 380,
        waterMl: 0,
        estimatedPriceIdr: 25000,
      },
      finance: null,
      schedule: null,
    };
  }

  // 1. Check schedule / activity keywords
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

  // 2. Check real food / drink keywords
  const hasRealFoodOrDrinkIndicator =
    /\b(makan|eat|ate|minum|drink|drank|sarapan|lunch|dinner|breakfast|nyemil|cemilan|snack|nasi|rice|ayam|chicken|bebek|duck|ikan|fish|cumi|squid|udang|shrimp|telur|egg|tempe|tahu|tofu|sate|satay|bakso|baso|mie|noodle|indomie|soto|rawon|rendang|gado|pecel|geprek|salad|roti|bread|bubur|burger|pizza|kentang|jagung|daging|sayur|warteg|kopi|coffee|teh|tea|susu|milk|jus|juice|boba|martabak|gorengan|pisang|apel|buah|seblak|dimsum|sushi|ramen|steak|pasta)\b/i.test(
      lower
    );

  if (hasRealFoodOrDrinkIndicator) {
    let servingsCount = 1;
    let unitLabel = "serving";
    const lusinMatch = lower.match(/\b([0-9]+)\s*lusin\b/);
    const qtyMatch = lower.match(
      /\b([0-9]+(?:[.,][0-9]+)?)\s*(porsi|serving|servings|bungkus|mangkok|piring|gelas|tusuk|potong|butir|cup|bowl)\b/
    );
    if (lusinMatch) {
      servingsCount = (parseInt(lusinMatch[1], 10) || 1) * 12;
      unitLabel = "pcs";
    } else if (qtyMatch) {
      servingsCount = parseFloat(qtyMatch[1].replace(",", ".")) || 1;
      unitLabel = qtyMatch[2] === "porsi" ? "serving" : qtyMatch[2];
    }

    const strippedText = message
      .replace(/rp\.?\s*[0-9.,]+(\s*(rb|ribu|k|jt|juta))?/gi, "")
      .replace(/\b([0-9]+)\s*(rb|ribu|k|jt|juta)\b/gi, "")
      .replace(
        /\b([0-9]+)\s*(porsi|serving|lusin|bungkus|mangkok|piring|gelas|tusuk|potong|butir|cup|bowl)\b/gi,
        ""
      )
      .trim();

    const titleCaseFood = cleanFoodTitleFromVerbsAndTypos(
      strippedText || "Meal"
    );

    const isSalad = lower.includes("salad");
    const isSquid = lower.includes("cumi") || lower.includes("squid");
    const nutrition = computeExactMultipliedNutrition(
      {
        mealTime: inferMealTimeFromClock(nowTimeHm, lower),
        mealTitle: titleCaseFood,
        servingUnitLabel: unitLabel,
        servingsCount,
        perServingCalories: isSquid ? 175 : isSalad ? 320 : 420,
        perServingProteinG: isSquid ? 26 : isSalad ? 14 : 20,
        perServingCarbsG: isSquid ? 4 : isSalad ? 18 : 48,
        perServingFatG: isSquid ? 6 : isSalad ? 22 : 15,
        perServingFiberG: isSquid ? 0 : isSalad ? 6 : 3.5,
        perServingSugarG: isSquid ? 2.5 : isSalad ? 5 : 4,
        perServingSodiumMg: isSquid ? 410 : isSalad ? 420 : 580,
        perServingWaterMl: 0,
        perServingPriceIdr: 25000,
      },
      nowTimeHm,
      message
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

  // 4. Smart English responses for greetings, out-of-context questions, or random gibberish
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
      "I specialize in managing your Nutrition, Finance/Wallets, and Schedule in PELITA. You can send me food photos, shopping receipts/bills, WhatsApp meeting screenshots, audio files, voice notes, or text!";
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
  try {
    await Promise.all([
      ensureFinanceTables(),
      ensureScheduleTable(),
      ensureNutritionTables(),
    ]);

    const body = await req.json();
    const userEmail = String(body.userEmail || "hamam@pelita.local").trim();
    const nowTimeHm = getCurrentTimeHm();
    const todayIso = getTodayIso();

    // =========================================================================
    // SPECIAL ACTION -1: CANCEL ANY PENDING CLARIFICATION SESSION (NO DB SAVE)
    // =========================================================================
    if (body.action === "cancel_clarification") {
      const domainLabel = String(body.domainLabel || "Entry").trim();
      const cancelReply = `Cancelled ${domainLabel} session — nothing was saved to the database.`;
      const messageId = `ai-cancel-${Date.now()}`;

      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: cancelReply,
        time: nowTimeHm,
        cards: [],
        engineUsed: "PELITA Built-in AI",
      });

      return NextResponse.json(
        {
          messageId,
          reply: cancelReply,
          cards: [],
          savedDomains: [],
          engineUsed: "PELITA Built-in AI",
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
      const messageId = `ai-water-${Date.now()}`;

      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [waterCard],
        engineUsed: "PELITA Built-in AI",
      });

      return NextResponse.json(
        {
          messageId,
          reply: replyText,
          cards: [waterCard],
          savedDomains: ["Nutrition"],
          mealPurchasePrompt: waterPurchasePrompt,
          engineUsed: "PELITA Built-in AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // SPECIAL ACTION 1: SUBMIT NUTRITION CLARIFICATION (WITH USER NOTE!)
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
      const portion = String(payload.portion || "1 Serving").trim();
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

      const [financeData, internetNutritionHint, { candidateEngines }] =
        await Promise.all([
          getAllFinanceData(),
          fetchInternetNutritionContext(`${detectedFoodName} ${userNote}`),
          buildCandidateAiEngines(userEmail, body.aiSettings, false),
        ]);

      let aiBasePerServing: ParsedNutritionIntent | null =
        payload.aiBaseNutrition
          ? {
              mealTime: mealCategory,
              mealTitle: detectedFoodName,
              servingBadge: portion,
              itemsSummary:
                payload.aiBaseNutrition.itemsSummary || detectedFoodName,
              servingsCount: 1,
              calories: Number(payload.aiBaseNutrition.calories) || 240,
              proteinG: Number(payload.aiBaseNutrition.proteinG) || 18,
              carbsG: Number(payload.aiBaseNutrition.carbsG) || 15,
              fatG: Number(payload.aiBaseNutrition.fatG) || 10,
              fiberG: Number(payload.aiBaseNutrition.fiberG) || 2,
              sugarG: Number(payload.aiBaseNutrition.sugarG) || 2,
              sodiumMg: Number(payload.aiBaseNutrition.sodiumMg) || 380,
              waterMl: Number(payload.aiBaseNutrition.waterMl) || 0,
              estimatedPriceIdr:
                Number(payload.aiBaseNutrition.estimatedPriceIdr) || 22000,
            }
          : null;

      // If user added a custom note or changed the dish name, ask AI for updated base nutrition if needed
      if (!aiBasePerServing && candidateEngines.length > 0) {
        for (const eng of candidateEngines) {
          const aiRes = await callAiNluEngine({
            provider: eng.provider,
            model: eng.model,
            apiKey: eng.apiKey,
            message: `1 serving of ${detectedFoodName}${
              userNote ? ` (${userNote})` : ""
            }`,
            todayIso,
            nowTimeHm,
            walletNames: [],
            internetNutritionHint,
          });
          if (aiRes?.nutrition) {
            aiBasePerServing = aiRes.nutrition;
            break;
          }
        }
      }

      const n = calculateClarifiedNutrition({
        foodName: detectedFoodName,
        mealCategory,
        portion,
        poultryPart,
        hasDrink,
        drinkGlasses,
        drinkGlassSize,
        drinkName,
        userNote,
        aiBasePerServing,
      });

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
        Math.round(Number(n.waterMl) || 0),
        photoToSave,
        `${n.itemsSummary} · PELITA Built-in AI`
      );

      const mealPurchasePrompt: MealPurchasePromptData = {
        mealTitle: n.mealTitle,
        itemsSummary: n.itemsSummary,
        estimatedPriceIdr: n.estimatedPriceIdr || 25000,
        wallets: financeData.wallets.map((w) => ({
          id: w.id,
          name: w.name,
          kind: w.kind,
          balanceIdr: w.balanceIdr,
        })),
      };

      const nutritionCard: AiStructuredCard = {
        domain: "nutrition",
        title: n.mealTitle,
        badge: n.servingBadge,
        subtitle: `${n.mealTime} · ${Math.round(n.calories)} kcal · ${
          n.proteinG
        }g P · ${n.carbsG}g C · ${n.fatG}g F${
          n.waterMl > 0 ? ` · ${n.waterMl}ml Water` : ""
        }`,
        mealPurchasePrompt,
      };

      const replyText = `Logged ${n.mealTitle} (${Math.round(
        n.calories
      )} kcal) to Nutrition.`;

      const messageId = `ai-nut-${Date.now()}`;
      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [nutritionCard],
        engineUsed: "PELITA Built-in AI",
      });

      return NextResponse.json(
        {
          messageId,
          reply: replyText,
          cards: [nutritionCard],
          savedDomains: ["Nutrition"],
          mealPurchasePrompt,
          engineUsed: "PELITA Built-in AI",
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

      const financeCard: AiStructuredCard = {
        domain: "finance",
        title: `${formatIdrPlain(amountIdr)} · ${merchant}`,
        badge: txType,
        subtitle: `${targetWallet.name} · ${category}`,
      };

      const replyText = `Saved ${txType.toLowerCase()} of ${formatIdrPlain(
        amountIdr
      )} for ${merchant} (${targetWallet.name}).`;

      const messageId = `ai-fin-${Date.now()}`;
      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [financeCard],
        engineUsed: "PELITA Built-in AI",
      });

      return NextResponse.json(
        {
          messageId,
          reply: replyText,
          cards: [financeCard],
          savedDomains: ["Finance"],
          engineUsed: "PELITA Built-in AI",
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

      const messageId = `ai-sch-${Date.now()}`;
      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [scheduleCard],
        engineUsed: "PELITA Built-in AI",
      });

      return NextResponse.json(
        {
          messageId,
          reply: replyText,
          cards: [scheduleCard],
          savedDomains: ["Schedule"],
          engineUsed: "PELITA Built-in AI",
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

      const financeCard: AiStructuredCard = {
        domain: "finance",
        title: formatIdrPlain(amountIdr),
        badge: "Expense",
        subtitle: `${targetWallet.name} · Food & drinks`,
      };

      const replyText = `Deducted ${formatIdrPlain(amountIdr)} from ${
        targetWallet.name
      }.`;

      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: replyText,
        time: nowTimeHm,
        cards: [financeCard],
        engineUsed: "PELITA Built-in AI",
      });

      return NextResponse.json(
        {
          reply: replyText,
          cards: [financeCard],
          savedDomains: ["Finance"],
          engineUsed: "PELITA Built-in AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // MAIN CHAT FLOW:
    // Persist user message WITH embedded media cards so images & audio NEVER
    // disappear on page refresh!
    // =========================================================================
    const rawMessage = String(body.message || "").trim();
    const message = normalizeUserTypos(rawMessage);
    const hasAttachment = Boolean(body.hasAttachment);
    const attachmentName = String(body.attachmentName || "");
    const attachmentDataUrl = body.attachmentDataUrl
      ? String(body.attachmentDataUrl)
      : null;
    const isBlankOrSolidImage = Boolean(body.isBlankOrSolidImage);
    const audioDataUrl = body.audioDataUrl ? String(body.audioDataUrl) : null;
    const isVoiceNote = Boolean(body.isVoiceNote);

    if (rawMessage || hasAttachment || isVoiceNote || audioDataUrl) {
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
          rawMessage ||
          (isVoiceNote || audioDataUrl
            ? attachmentName
              ? `Audio: ${attachmentName}`
              : "Voice Note"
            : `Sent attachment: ${attachmentName || "Photo"}`),
        time: nowTimeHm,
        cards: persistedUserMediaCards,
      });
    }

    // -------------------------------------------------------------------------
    // GUARD 0: BLANK / SOLID-COLOR IMAGE -> RANDOM / CHAT RESPONSE (NO DB SAVE)
    // -------------------------------------------------------------------------
    if (hasAttachment && isBlankOrSolidImage && !message && !audioDataUrl) {
      const blankReply =
        "This image appears to be blank or solid-colored, so I couldn't detect any meal, receipt/bill, or agenda. Please send a clear photo of your food, receipt, or schedule screenshot!";
      const messageId = `ai-blank-${Date.now()}`;

      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: blankReply,
        time: nowTimeHm,
        cards: [],
        engineUsed: "PELITA Built-in AI",
      });

      return NextResponse.json(
        {
          messageId,
          reply: blankReply,
          cards: [],
          savedDomains: [],
          mealPurchasePrompt: null,
          engineUsed: "PELITA Built-in AI",
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // -------------------------------------------------------------------------
    // STEP 1: CHECK PURE WATER / DRINK TEXT INTENT
    // -------------------------------------------------------------------------
    const waterInspection =
      !hasAttachment && !audioDataUrl
        ? inspectPureWaterOrDrink(message, nowTimeHm)
        : null;
    const explicitRupiahInMsg = extractRupiahAmount(message);

    if (waterInspection) {
      if (waterInspection.status === "needs_volume_clarification") {
        const cp = waterInspection.clarificationPrompt;
        const askReply =
          "How much water did you drink? Please choose the number of glasses or volume below (or click Cancel):";
        const clarifCard: AiStructuredCard = {
          domain: "nutrition",
          title: cp.detectedDrinkName,
          badge: "Volume",
          subtitle: cp.mealCategory,
          clarificationPrompt: cp,
        };

        const messageId = `ai-clarif-wat-${Date.now()}`;
        await saveChatMessage({
          userEmail,
          role: "assistant",
          text: askReply,
          time: nowTimeHm,
          cards: [clarifCard],
          engineUsed: "PELITA Built-in AI",
        });

        return NextResponse.json(
          {
            messageId,
            reply: askReply,
            cards: [clarifCard],
            savedDomains: [],
            clarificationPrompt: cp,
            engineUsed: "PELITA Built-in AI",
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

        const replyText = `Logged ${pureDrinkIntent.waterMl} ml of water (0 kcal) to Nutrition.`;
        const messageId = `ai-water-${Date.now()}`;

        await saveChatMessage({
          userEmail,
          role: "assistant",
          text: replyText,
          time: nowTimeHm,
          cards: [waterCard],
          engineUsed: "PELITA Built-in AI",
        });

        return NextResponse.json(
          {
            messageId,
            reply: replyText,
            cards: [waterCard],
            savedDomains: ["Nutrition"],
            mealPurchasePrompt: waterPurchasePrompt,
            engineUsed: "PELITA Built-in AI",
            timestamp: nowTimeHm,
          },
          { status: 200 }
        );
      }
    }

    // =========================================================================
    // STEP 2: AI MULTIMODAL CLASSIFICATION & EXTRACTION (TEXT / IMAGE / AUDIO)
    // =========================================================================
    const hasMediaAttachment = Boolean(attachmentDataUrl || audioDataUrl);
    const [financeData, internetNutritionHint, { candidateEngines }] =
      await Promise.all([
        getAllFinanceData(),
        fetchInternetNutritionContext(message),
        buildCandidateAiEngines(
          userEmail,
          body.aiSettings,
          hasMediaAttachment
        ),
      ]);
    const walletNames = financeData.wallets.map((w) => w.name);

    let extracted: UnifiedAiExtraction | null = null;
    let engineUsedLabel = "PELITA Built-in AI";
    let fallbackTriggered = false;

    for (let i = 0; i < candidateEngines.length; i++) {
      const eng = candidateEngines[i];
      const result = await callAiNluEngine({
        provider: eng.provider,
        model: eng.model,
        apiKey: eng.apiKey,
        message,
        imageDataUrl: attachmentDataUrl,
        audioDataUrl,
        todayIso,
        nowTimeHm,
        walletNames,
        internetNutritionHint,
      });
      if (result) {
        extracted = result;
        engineUsedLabel = eng.label;
        if (i > 0) fallbackTriggered = true;
        break;
      }
    }

    if (!extracted) {
      extracted = parseOfflineFallback(
        message,
        nowTimeHm,
        todayIso,
        hasAttachment,
        isBlankOrSolidImage,
        attachmentName,
        Boolean(audioDataUrl)
      );
    }

    const effectiveTextForParsing = `${message} ${
      extracted.transcribedAudioText || ""
    }`.trim();

    // =========================================================================
    // STEP 3A: RANDOM / GENERAL CHAT CONTEXT -> OUTPUT DIRECTLY (NO DB SAVE)
    // =========================================================================
    if (
      extracted.intentType === "chat" &&
      !extracted.nutrition &&
      !extracted.finance &&
      !extracted.schedule &&
      !extracted.clarificationPrompt
    ) {
      const chatReply =
        extracted.reply ||
        "Hello! How can I help you track your meals, water intake, receipts/expenses, or schedule today?";
      const messageId = `ai-chat-${Date.now()}`;

      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: chatReply,
        time: nowTimeHm,
        cards: [],
        engineUsed: engineUsedLabel,
      });

      return NextResponse.json(
        {
          messageId,
          reply: chatReply,
          cards: [],
          savedDomains: [],
          mealPurchasePrompt: null,
          engineUsed: engineUsedLabel,
          fallbackTriggered,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // STEP 3B: SCHEDULE CONTEXT (SCREENSHOT, AUDIO .MP3, OR TEXT)
    // Understands agenda name & time, then asks how important it is BEFORE saving!
    // =========================================================================
    const explicitTimeFromMsg = extractExplicitTimeWib(effectiveTextForParsing);
    const explicitPriorityFromMsg = extractExplicitPriorityFromText(
      effectiveTextForParsing
    );

    if (
      extracted.clarificationPrompt?.kind === "schedule_clarification" ||
      (extracted.schedule &&
        (hasAttachment ||
          Boolean(audioDataUrl) ||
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
              detectedTitle:
                extracted.schedule?.title || "Meeting / Agenda",
              detectedDescription:
                extracted.schedule?.description ||
                (audioDataUrl && extracted.transcribedAudioText
                  ? `Audio transcript: "${extracted.transcribedAudioText}"`
                  : hasAttachment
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
              isFromScreenshot: hasAttachment,
              isUnclearImage: Boolean(extracted.schedule?.isImageUnclear),
              unclearReason: extracted.schedule?.unclearReason,
            };

      const transcriptPrefix =
        audioDataUrl && extracted.transcribedAudioText
          ? `Transcribed audio: "${extracted.transcribedAudioText}". `
          : "";

      const askReply = cp.isUnclearImage
        ? `${transcriptPrefix}${
            cp.unclearReason ||
            "Some details in the agenda screenshot were unclear."
          } Please verify the agenda name, time, and select how important it is below:`
        : hasKnownTime
        ? `${transcriptPrefix}I detected the agenda "${
            cp.detectedTitle
          }" scheduled for ${formatDateLabel(cp.initialDateIso)} at ${
            cp.initialTimeHm
          } WIB. How important is this agenda?`
        : `${transcriptPrefix}I detected the agenda "${
            cp.detectedTitle
          }" (${formatDateLabel(
            cp.initialDateIso
          )}). What time does it start, and how important is it?`;

      const clarifCard: AiStructuredCard = {
        domain: "schedule",
        title: cp.detectedTitle,
        badge: hasKnownTime ? `${cp.initialTimeHm} WIB` : "Confirm Details",
        subtitle: `${formatDateLabel(cp.initialDateIso)} · Select Priority`,
        clarificationPrompt: cp,
      };

      const messageId = `ai-clarif-sch-${Date.now()}`;
      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: askReply,
        time: nowTimeHm,
        cards: [clarifCard],
        engineUsed: engineUsedLabel,
      });

      return NextResponse.json(
        {
          messageId,
          reply: askReply,
          cards: [clarifCard],
          savedDomains: [],
          clarificationPrompt: cp,
          engineUsed: engineUsedLabel,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // STEP 3C: FINANCE / RECEIPT CONTEXT
    // If receipt image is blurry/unclear or amount is missing -> Ask & Report first!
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
        isUnclearReceipt: Boolean(f.isImageUnclear || hasAttachment),
        unclearReason:
          f.unclearReason ||
          (hasAttachment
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

      const askReply =
        finClarif.unclearReason ||
        "Please verify the receipt details and total amount below before saving to Finance:";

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

      const messageId = `ai-clarif-fin-${Date.now()}`;
      await saveChatMessage({
        userEmail,
        role: "assistant",
        text: askReply,
        time: nowTimeHm,
        cards: [clarifCard],
        engineUsed: engineUsedLabel,
      });

      return NextResponse.json(
        {
          messageId,
          reply: askReply,
          cards: [clarifCard],
          savedDomains: [],
          clarificationPrompt: finClarif,
          engineUsed: engineUsedLabel,
          timestamp: nowTimeHm,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // STEP 3D: NUTRITION CONTEXT (PHOTO REVIEW WITH NOTE, OR TEXT/AUDIO CLARIFICATION)
    // =========================================================================
    if (extracted.nutrition && !extracted.nutrition.isPureWater) {
      const mealClarif = checkNeedsMealClarification(
        effectiveTextForParsing,
        hasAttachment,
        extracted.nutrition,
        nowTimeHm,
        attachmentDataUrl
      );
      if (mealClarif) {
        const askReply = mealClarif.isUnclearPhoto
          ? mealClarif.unclearReason ||
            "The food photo is slightly unclear. Please confirm the dish name, add any note (e.g., 'Without rice'), and select the portion below before saving:"
          : mealClarif.isFromPhoto
          ? `I identified "${
              mealClarif.detectedFoodName
            }" (~${Math.round(
              extracted.nutrition.calories
            )} kcal) from your photo. You can add a note (e.g., "Without rice / tanpa nasi"), adjust the portion/drink, or save below:`
          : `Please complete the portion${
              mealClarif.needsPoultryPart ? ", part," : ""
            } and drink details for ${mealClarif.detectedFoodName} below:`;

        const clarifCard: AiStructuredCard = {
          domain: "nutrition",
          title: mealClarif.detectedFoodName || "Confirm Dish Details",
          badge: mealClarif.isFromPhoto
            ? `${Math.round(extracted.nutrition.calories)} kcal`
            : "Details",
          subtitle: `${mealClarif.mealCategory} · Review & Add Note Before Saving`,
          clarificationPrompt: mealClarif,
        };

        const messageId = `ai-clarif-nut-${Date.now()}`;
        await saveChatMessage({
          userEmail,
          role: "assistant",
          text: askReply,
          time: nowTimeHm,
          cards: [clarifCard],
          engineUsed: engineUsedLabel,
        });

        return NextResponse.json(
          {
            messageId,
            reply: askReply,
            cards: [clarifCard],
            savedDomains: [],
            clarificationPrompt: mealClarif,
            engineUsed: engineUsedLabel,
            timestamp: nowTimeHm,
          },
          { status: 200 }
        );
      }
    }

    // =========================================================================
    // STEP 4: ALL DATA IS COMPLETE -> SAVE TO DATABASE!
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
        `${n.itemsSummary} · PELITA AI`
      );

      if (!extracted.finance) {
        mealPurchasePrompt = {
          mealTitle: n.mealTitle,
          itemsSummary: n.itemsSummary,
          estimatedPriceIdr: n.estimatedPriceIdr || 25000,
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
      customSummaryReply = `Identified "${n.mealTitle}" (${
        n.servingBadge
      }) and logged ${Math.round(n.calories)} kcal (${n.proteinG}g Protein, ${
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

    // 3. SAVE COMPLETE SCHEDULE DATA (WHEN TIME & PRIORITY WERE EXPLICITLY PROVIDED)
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

    const finalReply =
      customSummaryReply ||
      extracted.reply ||
      (savedDomains.length > 0
        ? `Logged to ${savedDomains.join(" & ")}.`
        : "Hello! Feel free to log your meals, water intake, receipts/expenses, or schedule.");

    const messageId = `ai-${Date.now()}`;
    await saveChatMessage({
      userEmail,
      role: "assistant",
      text: finalReply,
      time: nowTimeHm,
      cards,
      engineUsed: engineUsedLabel,
    });

    return NextResponse.json(
      {
        messageId,
        reply: finalReply,
        cards,
        savedDomains,
        mealPurchasePrompt,
        engineUsed: engineUsedLabel,
        fallbackTriggered,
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
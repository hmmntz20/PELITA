// src/lib/food-catalog-store.ts
import { prisma } from "@/lib/prisma";

export interface FoodPortionOption {
  label: string;
  grams: number;
}

export interface CatalogPer100g {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  waterMl: number;
}

export interface FoodCatalogEntry {
  id: string;
  source: string;
  region: string;
  priorityRank: number;
  localName: string;
  englishName: string;
  foodState: "cooked" | "raw" | "beverage";
  category: string;
  defaultServingGrams: number;
  portions: FoodPortionOption[];
  per100g: CatalogPer100g;
  matchScore: number;
}

export interface ResolvedFoodCalculation {
  entry: FoodCatalogEntry;
  grams: number;
  matchedUnitLabel: string;
  nutrition: CatalogPer100g;
}

function normalizeQuery(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const UNIT_ALIASES: Record<string, string[]> = {
  butir: ["butir", "large", "medium", "egg", "whole"],
  potong: ["potong", "piece", "slice", "patty", "fillet"],
  centong: ["centong", "scoop", "cup"],
  porsi: ["porsi", "serving", "portion", "plate", "order"],
  mangkok: ["mangkok", "mangkuk", "bowl"],
  piring: ["piring", "plate", "serving", "porsi"],
  gelas: ["gelas", "glass", "cup"],
  botol: ["botol", "bottle"],
  tusuk: ["tusuk", "skewer", "stick"],
  lembar: ["lembar", "slice", "sheet"],
  buah: ["buah", "fruit", "medium", "whole"],
  keping: ["keping", "piece", "cracker"],
  sendok: ["sendok makan", "tbsp", "tablespoon", "sendok"],
  sdm: ["sendok makan", "tbsp", "tablespoon"],
  sdt: ["sendok teh", "tsp", "teaspoon"],
  cup: ["cup", "gelas", "mangkok"],
  slice: ["slice", "lembar", "potong"],
  piece: ["piece", "potong", "keping"],
};

const FALLBACK_UNIT_GRAMS: Record<string, number> = {
  butir: 50,
  potong: 75,
  centong: 100,
  porsi: 150,
  serving: 150,
  mangkok: 250,
  mangkuk: 250,
  bowl: 250,
  gelas: 250,
  glass: 250,
  cup: 240,
  botol: 600,
  bottle: 600,
  tusuk: 15,
  lembar: 30,
  slice: 30,
  buah: 120,
  keping: 10,
  sdm: 15,
  tbsp: 15,
  sdt: 5,
  tsp: 5,
};

/**
 * Mencari makanan terbaik di tabel pelita_food_catalog menggunakan pg_trgm.
 */
export async function searchFoodCatalog(
  rawQuery: string,
  options?: {
    limit?: number;
    preferState?: "cooked" | "raw" | "beverage" | "any";
    preferRegion?: "ID" | "US" | "EU" | "IT" | "JP" | "any";
  }
): Promise<FoodCatalogEntry[]> {
  const q = normalizeQuery(rawQuery);
  if (!q || q.length < 2) return [];

  const limit = Math.min(25, Math.max(1, options?.limit ?? 8));
  const preferState = options?.preferState ?? "cooked";
  const preferRegion = options?.preferRegion ?? "any";

  // Jika query mengandung kata khas Indonesia, beri bobot tambahan untuk region ID
  const isLikelyIndonesian =
    /\b(nasi|ayam|telur|tahu|tempe|sate|bakso|soto|rendang|gado|ketoprak|pecel|mie|bihun|kwetiau|sambal|kerupuk|goreng|rebus|bakar|kukus|tumis|kuah|es teh|kopi susu|ikan|udang|cumi|sayur|bayam|kangkung|lontong|bubur|martabak|pisang)\b/i.test(
      q
    );

  const effectiveRegion =
    preferRegion !== "any" ? preferRegion : isLikelyIndonesian ? "ID" : "any";

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `
      SELECT
        id, source, region, priority_rank, local_name, english_name,
        food_state, category, default_serving_grams, portions_json,
        calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, water_ml,
        (
          GREATEST(word_similarity($1, search_text), similarity(search_text, $1))
          + CASE WHEN search_text = $1 THEN 0.45 ELSE 0 END
          + CASE WHEN search_text ILIKE $2 THEN 0.15 ELSE 0 END
          + CASE WHEN $3 <> 'any' AND food_state = $3 THEN 0.12 ELSE 0 END
          + CASE WHEN $3 = 'cooked' AND food_state = 'raw' THEN -0.14 ELSE 0 END
          + CASE WHEN $4 <> 'any' AND region = $4 THEN 0.14 ELSE 0 END
          - (priority_rank * 0.002)
        ) AS match_score
      FROM pelita_food_catalog
      WHERE search_text ILIKE $2
         OR $1 <% search_text
         OR search_text % $1
      ORDER BY match_score DESC, LENGTH(local_name) ASC
      LIMIT $5;
      `,
      q,
      `%${q}%`,
      preferState,
      effectiveRegion,
      limit
    );

    return rows.map((r) => {
      let portions: FoodPortionOption[] = [];
      if (Array.isArray(r.portions_json)) {
        portions = r.portions_json;
      } else if (typeof r.portions_json === "string") {
        try {
          portions = JSON.parse(r.portions_json);
        } catch {
          portions = [];
        }
      }

      return {
        id: String(r.id),
        source: String(r.source),
        region: String(r.region),
        priorityRank: Number(r.priority_rank ?? 50),
        localName: String(r.local_name),
        englishName: String(r.english_name),
        foodState: (r.food_state === "raw" || r.food_state === "beverage"
          ? r.food_state
          : "cooked") as "cooked" | "raw" | "beverage",
        category: String(r.category || "dish"),
        defaultServingGrams: Number(r.default_serving_grams || 100),
        portions,
        per100g: {
          calories: Number(r.calories || 0),
          proteinG: Number(r.protein_g || 0),
          carbsG: Number(r.carbs_g || 0),
          fatG: Number(r.fat_g || 0),
          fiberG: Number(r.fiber_g ?? 0),
          sugarG: Number(r.sugar_g ?? 0),
          sodiumMg: Number(r.sodium_mg ?? 0),
          waterMl: Number(r.water_ml ?? 0),
        },
        matchScore: Number(Number(r.match_score || 0).toFixed(3)),
      };
    });
  } catch (err) {
    console.error("[searchFoodCatalog] Error:", err);
    return [];
  }
}

/**
 * Mengonversi kuantitas + satuan URT (mis. qty=2, unit="butir") menjadi gram.
 */
export function resolveUnitToGrams(
  entry: FoodCatalogEntry,
  quantity = 1,
  unitText?: string | null
): { grams: number; matchedUnitLabel: string } {
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
  const rawUnit = normalizeQuery(unitText || "");

  // 1. Jika user langsung menyebut gram / ml (mis. "150g", "200 ml")
  const directGram = rawUnit.match(/^([0-9]+(?:\.[0-9]+)?)\s*(g|gr|gram|grams|ml)$/);
  if (directGram) {
    const val = Number(directGram[1]) * safeQty;
    return { grams: Math.round(val), matchedUnitLabel: `${Math.round(val)}g` };
  }
  if (rawUnit === "g" || rawUnit === "gr" || rawUnit === "gram" || rawUnit === "grams" || rawUnit === "ml") {
    return { grams: Math.round(safeQty), matchedUnitLabel: `${Math.round(safeQty)}${rawUnit === "ml" ? "ml" : "g"}` };
  }

  // 2. Cari kecocokan pada array portions milik item di database (USDA / URT Kemenkes)
  if (rawUnit && entry.portions.length > 0) {
    const searchTerms = UNIT_ALIASES[rawUnit] || [rawUnit];
    for (const term of searchTerms) {
      const hit =
        entry.portions.find((p) => {
          const n = normalizeQuery(p.label);
          return n === term || n === `1 ${term}`;
        }) ||
        entry.portions.find((p) => normalizeQuery(p.label).includes(term));
      if (hit && hit.grams > 0) {
        const totalGrams = Math.round(hit.grams * safeQty);
        return {
          grams: totalGrams,
          matchedUnitLabel: `${safeQty} × ${hit.label} (${totalGrams}g)`,
        };
      }
    }
  }

  // 3. Fallback ke kamus URT umum jika item tidak memiliki label unit spesifik
  if (rawUnit && FALLBACK_UNIT_GRAMS[rawUnit]) {
    const totalGrams = Math.round(FALLBACK_UNIT_GRAMS[rawUnit] * safeQty);
    return {
      grams: totalGrams,
      matchedUnitLabel: `${safeQty} ${rawUnit} (~${totalGrams}g)`,
    };
  }

  // 4. Default ke defaultServingGrams item tersebut
  const defaultGrams = Math.round((entry.defaultServingGrams || 100) * safeQty);
  return {
    grams: defaultGrams,
    matchedUnitLabel: `${safeQty} serving (~${defaultGrams}g)`,
  };
}

/**
 * Menghitung 8 metrik nutrisi PELITA untuk berat gram tertentu.
 */
export function calculateNutritionForGrams(
  per100g: CatalogPer100g,
  grams: number
): CatalogPer100g {
  const factor = Math.max(0, grams) / 100;
  const r1 = (n: number) => Math.round(n * factor * 10) / 10;
  return {
    calories: Math.round(per100g.calories * factor),
    proteinG: r1(per100g.proteinG),
    carbsG: r1(per100g.carbsG),
    fatG: r1(per100g.fatG),
    fiberG: r1(per100g.fiberG),
    sugarG: r1(per100g.sugarG),
    sodiumMg: Math.round(per100g.sodiumMg * factor),
    waterMl: Math.round(per100g.waterMl * factor),
  };
}

/**
 * Helper all-in-one untuk backend AI: cari makanan terbaik & hitung gizinya.
 */
export async function lookupAndCalculateFood(params: {
  query: string;
  grams?: number | null;
  quantity?: number;
  unit?: string | null;
  preferState?: "cooked" | "raw" | "beverage" | "any";
}): Promise<ResolvedFoodCalculation | null> {
  const matches = await searchFoodCatalog(params.query, {
    limit: 3,
    preferState: params.preferState ?? "cooked",
  });
  const best = matches[0];
  if (!best || best.matchScore < 0.35) return null;

  const resolved =
    params.grams && params.grams > 0
      ? { grams: Math.round(params.grams), matchedUnitLabel: `${Math.round(params.grams)}g` }
      : resolveUnitToGrams(best, params.quantity ?? 1, params.unit);

  return {
    entry: best,
    grams: resolved.grams,
    matchedUnitLabel: resolved.matchedUnitLabel,
    nutrition: calculateNutritionForGrams(best.per100g, resolved.grams),
  };
}
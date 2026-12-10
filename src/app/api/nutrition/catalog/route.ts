// src/app/api/nutrition/catalog/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  searchFoodCatalog,
  resolveUnitToGrams,
  calculateNutritionForGrams,
} from "@/lib/food-catalog-store";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const limit = Number(searchParams.get("limit") || 8);
    const qty = Number(searchParams.get("qty") || 1);
    const unit = searchParams.get("unit") || undefined;
    const stateParam = searchParams.get("state");
    const preferState =
      stateParam === "raw" || stateParam === "beverage" || stateParam === "any"
        ? stateParam
        : "cooked";

    if (!q || q.length < 2) {
      return NextResponse.json({ results: [] }, { status: 200 });
    }

    const matches = await searchFoodCatalog(q, { limit, preferState });
    const enriched = matches.map((entry) => {
      const resolved = resolveUnitToGrams(entry, qty, unit);
      return {
        ...entry,
        computed: {
          grams: resolved.grams,
          unitLabel: resolved.matchedUnitLabel,
          nutrition: calculateNutritionForGrams(entry.per100g, resolved.grams),
        },
      };
    });

    return NextResponse.json({ query: q, results: enriched }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/nutrition/catalog] Error:", error);
    return NextResponse.json(
      { error: "Failed to search food catalog." },
      { status: 500 }
    );
  }
}
// src/app/api/nutrition/route.ts
import { NextRequest, NextResponse } from "next/server";
import * as prismaModule from "@/lib/prisma";
import {
  ensureNutritionTables,
  getAllNutritionData,
  MealTimeType,
} from "@/lib/nutrition-store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

const DEFAULT_FOOD_PHOTOS: Record<MealTimeType, string> = {
  Breakfast:
    "https://images.unsplash.com/photo-1517673132405-a56a62b18caf?auto=format&fit=crop&w=900&q=80",
  Lunch:
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
  Dinner:
    "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80",
  Snack:
    "https://images.unsplash.com/photo-1579722821273-0f6c7d44362f?auto=format&fit=crop&w=900&q=80",
};

export async function GET() {
  try {
    const data = await getAllNutritionData();
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("[GET /api/nutrition] Error:", error);
    return NextResponse.json(
      { error: "Failed to load nutrition data." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureNutritionTables();
    const body = await req.json();

    const mealTitle = String(body.mealTitle || "").trim();
    const itemsSummary = String(body.itemsSummary || "").trim();
    const dateIso = String(body.dateIso || "").trim();
    const rawTime = String(body.timeWib || "12:30").trim();
    const timeWib = rawTime.includes("WIB") ? rawTime : `${rawTime} WIB`;

    const mealTime: MealTimeType = ["Breakfast", "Lunch", "Dinner", "Snack"].includes(
      body.mealTime
    )
      ? body.mealTime
      : "Lunch";

    if (!mealTitle) {
      return NextResponse.json(
        { error: "Meal title is required." },
        { status: 400 }
      );
    }

    if (!dateIso) {
      return NextResponse.json(
        { error: "Date is required." },
        { status: 400 }
      );
    }

    const proteinG = Math.max(0, Number(body.proteinG) || 0);
    const fatG = Math.max(0, Number(body.fatG) || 0);
    const calories = Math.max(0, Math.round(Number(body.calories) || 0));
    const fiberG = Math.max(0, Number(body.fiberG) || 0);
    const sugarG = Math.max(0, Number(body.sugarG) || 0);
    const sodiumMg = Math.max(0, Math.round(Number(body.sodiumMg) || 0));
    const carbsG = Math.max(0, Number(body.carbsG) || 0);
    const waterMl = Math.max(0, Math.round(Number(body.waterMl) || 0));

    const photoUrl =
      body.photoUrl && String(body.photoUrl).trim()
        ? String(body.photoUrl).trim()
        : DEFAULT_FOOD_PHOTOS[mealTime];

    const photoCaption =
      body.photoCaption && String(body.photoCaption).trim()
        ? String(body.photoCaption).trim()
        : `Logged on ${dateIso} at ${timeWib} · ${mealTitle}`;

    const id = `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const logCode = `#ML-${Math.floor(100 + Math.random() * 900)}`;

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
      dateIso,
      timeWib,
      mealTime,
      mealTitle,
      itemsSummary || mealTitle,
      proteinG,
      fatG,
      calories,
      fiberG,
      sugarG,
      sodiumMg,
      carbsG,
      waterMl,
      photoUrl,
      photoCaption
    );

    const updatedData = await getAllNutritionData();
    return NextResponse.json(updatedData, { status: 201 });
  } catch (error) {
    console.error("[POST /api/nutrition] Error:", error);
    return NextResponse.json(
      { error: "Failed to save meal log." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    await ensureNutritionTables();
    const body = await req.json();

    // Jika hanya mengupdate extraWaterMl (+250ml / -250ml)
    if (typeof body.extraWaterMl === "number" && !body.config) {
      await prisma.$executeRawUnsafe(
        `UPDATE pelita_nutrition_config SET extra_water_ml = $1 WHERE id = 1;`,
        Math.round(body.extraWaterMl)
      );
      const updated = await getAllNutritionData();
      return NextResponse.json(updated, { status: 200 });
    }

    const cfg = body.config || body;
    await prisma.$executeRawUnsafe(
      `UPDATE pelita_nutrition_config
       SET height_cm = $1,
           weight_kg = $2,
           age_years = $3,
           target_weight_kg = $4,
           goal_mode = $5,
           target_calories = $6,
           target_protein_g = $7,
           target_carbs_g = $8,
           target_fat_g = $9,
           target_fiber_g = $10,
           target_water_ml = $11,
           limit_sugar_g = $12,
           limit_sodium_mg = $13
       WHERE id = 1;`,
      Math.max(100, Number(cfg.heightCm) || 172),
      Math.max(30, Number(cfg.weightKg) || 65),
      Math.max(10, Number(cfg.ageYears) || 21),
      Math.max(30, Number(cfg.targetWeightKg) || 68),
      String(cfg.goalMode || "Bulking"),
      Math.max(0, Number(cfg.targetCalories) || 2400),
      Math.max(0, Number(cfg.targetProteinG) || 130),
      Math.max(0, Number(cfg.targetCarbsG) || 280),
      Math.max(0, Number(cfg.targetFatG) || 75),
      Math.max(0, Number(cfg.targetFiberG) || 30),
      Math.max(0, Number(cfg.targetWaterMl) || 2500),
      Math.max(0, Number(cfg.limitSugarG) || 50),
      Math.max(0, Number(cfg.limitSodiumMg) || 2000)
    );

    const updatedData = await getAllNutritionData();
    return NextResponse.json(updatedData, { status: 200 });
  } catch (error) {
    console.error("[PUT /api/nutrition] Error:", error);
    return NextResponse.json(
      { error: "Failed to update nutrition profile." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureNutritionTables();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Meal log ID is required." },
        { status: 400 }
      );
    }

    await prisma.$executeRawUnsafe(
      `DELETE FROM pelita_nutrition_logs WHERE id = $1;`,
      id
    );

    const updatedData = await getAllNutritionData();
    return NextResponse.json(updatedData, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/nutrition] Error:", error);
    return NextResponse.json(
      { error: "Failed to delete meal log." },
      { status: 500 }
    );
  }
}
// src/lib/nutrition-store.ts
import * as prismaModule from "@/lib/prisma";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

export type GoalMode = "Bulking" | "Maintenance" | "Cutting";
export type MealTimeType = "Breakfast" | "Lunch" | "Dinner" | "Snack";

export interface BodyAndGoalsConfig {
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

export interface NutritionLogRecord {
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
  createdAt: string;
}

export const DEFAULT_NUTRITION_CONFIG: BodyAndGoalsConfig = {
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

let isInitialized = false;

export async function ensureNutritionTables() {
  if (isInitialized || !prisma) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_nutrition_config (
      id INT PRIMARY KEY DEFAULT 1,
      height_cm INT NOT NULL DEFAULT 172,
      weight_kg INT NOT NULL DEFAULT 65,
      age_years INT NOT NULL DEFAULT 21,
      target_weight_kg INT NOT NULL DEFAULT 68,
      goal_mode TEXT NOT NULL DEFAULT 'Bulking',
      target_calories INT NOT NULL DEFAULT 2400,
      target_protein_g INT NOT NULL DEFAULT 130,
      target_carbs_g INT NOT NULL DEFAULT 280,
      target_fat_g INT NOT NULL DEFAULT 75,
      target_fiber_g INT NOT NULL DEFAULT 30,
      target_water_ml INT NOT NULL DEFAULT 2500,
      limit_sugar_g INT NOT NULL DEFAULT 50,
      limit_sodium_mg INT NOT NULL DEFAULT 2000,
      extra_water_ml INT NOT NULL DEFAULT 0
    );
  `);

  await prisma.$executeRawUnsafe(`
    INSERT INTO pelita_nutrition_config (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS pelita_nutrition_logs (
      id TEXT PRIMARY KEY,
      log_code TEXT NOT NULL,
      date_iso TEXT NOT NULL,
      time_wib TEXT NOT NULL,
      meal_time TEXT NOT NULL,
      meal_title TEXT NOT NULL,
      items_summary TEXT NOT NULL DEFAULT '',
      protein_g NUMERIC NOT NULL DEFAULT 0,
      fat_g NUMERIC NOT NULL DEFAULT 0,
      calories INT NOT NULL DEFAULT 0,
      fiber_g NUMERIC NOT NULL DEFAULT 0,
      sugar_g NUMERIC NOT NULL DEFAULT 0,
      sodium_mg INT NOT NULL DEFAULT 0,
      carbs_g NUMERIC NOT NULL DEFAULT 0,
      water_ml INT NOT NULL DEFAULT 0,
      photo_url TEXT NOT NULL DEFAULT '',
      photo_caption TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  isInitialized = true;
}

export async function getAllNutritionData(): Promise<{
  config: BodyAndGoalsConfig;
  extraWaterMl: number;
  logs: NutritionLogRecord[];
}> {
  await ensureNutritionTables();

  const rawCfg = await prisma.$queryRawUnsafe(`
    SELECT height_cm, weight_kg, age_years, target_weight_kg, goal_mode,
           target_calories, target_protein_g, target_carbs_g, target_fat_g,
           target_fiber_g, target_water_ml, limit_sugar_g, limit_sodium_mg,
           extra_water_ml
    FROM pelita_nutrition_config
    WHERE id = 1
    LIMIT 1;
  `);

  const rawLogs = await prisma.$queryRawUnsafe(`
    SELECT id, log_code, date_iso, time_wib, meal_time, meal_title, items_summary,
           protein_g, fat_g, calories, fiber_g, sugar_g, sodium_mg, carbs_g,
           water_ml, photo_url, photo_caption, created_at
    FROM pelita_nutrition_logs
    ORDER BY date_iso DESC, time_wib ASC, created_at ASC;
  `);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cRow = (rawCfg as any[])[0];
  const config: BodyAndGoalsConfig = cRow
    ? {
        heightCm: Number(cRow.height_cm || 172),
        weightKg: Number(cRow.weight_kg || 65),
        ageYears: Number(cRow.age_years || 21),
        targetWeightKg: Number(cRow.target_weight_kg || 68),
        goalMode: (["Bulking", "Maintenance", "Cutting"].includes(
          cRow.goal_mode
        )
          ? cRow.goal_mode
          : "Bulking") as GoalMode,
        targetCalories: Number(cRow.target_calories || 2400),
        targetProteinG: Number(cRow.target_protein_g || 130),
        targetCarbsG: Number(cRow.target_carbs_g || 280),
        targetFatG: Number(cRow.target_fat_g || 75),
        targetFiberG: Number(cRow.target_fiber_g || 30),
        targetWaterMl: Number(cRow.target_water_ml || 2500),
        limitSugarG: Number(cRow.limit_sugar_g || 50),
        limitSodiumMg: Number(cRow.limit_sodium_mg || 2000),
      }
    : DEFAULT_NUTRITION_CONFIG;

  const extraWaterMl = cRow ? Number(cRow.extra_water_ml || 0) : 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const logs: NutritionLogRecord[] = (rawLogs as any[]).map((r) => ({
    id: String(r.id),
    logCode: String(r.log_code),
    dateIso: String(r.date_iso),
    timeWib: String(r.time_wib),
    mealTime: (["Breakfast", "Lunch", "Dinner", "Snack"].includes(r.meal_time)
      ? r.meal_time
      : "Lunch") as MealTimeType,
    mealTitle: String(r.meal_title),
    itemsSummary: String(r.items_summary || ""),
    proteinG: Number(r.protein_g || 0),
    fatG: Number(r.fat_g || 0),
    calories: Number(r.calories || 0),
    fiberG: Number(r.fiber_g || 0),
    sugarG: Number(r.sugar_g || 0),
    sodiumMg: Number(r.sodium_mg || 0),
    carbsG: Number(r.carbs_g || 0),
    waterMl: Number(r.water_ml || 0),
    photoUrl: String(r.photo_url || ""),
    photoCaption: String(r.photo_caption || ""),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  return { config, extraWaterMl, logs };
}
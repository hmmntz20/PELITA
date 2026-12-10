// src/lib/tkpi-nutrition-db.ts

export type CookingMethod =
  | "steamed"
  | "boiled"
  | "fried"
  | "grilled"
  | "stir_fried"
  | "raw"
  | "sauce"
  | "baked"
  | "beverage";

export type PortionScaleKey = "small" | "medium" | "large";

export const PORTION_MULTIPLIER: Record<PortionScaleKey, number> = {
  small: 0.7, // Sedikit
  medium: 1.0, // Sedang
  large: 1.4, // Banyak
};

export const PORTION_LABEL: Record<PortionScaleKey, string> = {
  small: "Small (Sedikit)",
  medium: "Medium (Sedang)",
  large: "Large (Banyak)",
};

export interface NutritionMetrics {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  waterMl: number;
}

export interface TkpiFoodEntry {
  id: string;
  canonicalName: string;
  aliases: string[];
  category:
    | "carb"
    | "protein"
    | "vegetable"
    | "sauce"
    | "snack"
    | "fruit"
    | "beverage"
    | "dish";
  alreadyIncludesCookingOil?: boolean;
  defaultServingGrams: number;
  estimatedPriceIdrPerServing: number;
  per100g: NutritionMetrics;
}

export interface CustomFoodReference {
  id: string;
  name: string;
  basisUnit: "100g" | "100ml" | "serving";
  servingGrams?: number;
  metrics: NutritionMetrics;
}

export interface DetectedFoodComponent {
  id: string;
  name: string;
  cookingMethod?: CookingMethod;
  estimatedGrams: number;
  enabled: boolean;
  confidence?: number;
  source?: "custom" | "tkpi" | "catalog" | "ai_estimate";
  matchedCanonicalName?: string;
  per100gFallback?: Partial<NutritionMetrics>;
}

export interface CalculatedComponentResult {
  id: string;
  name: string;
  matchedName: string;
  cookingMethod: CookingMethod;
  grams: number;
  source: "custom" | "tkpi" | "catalog" | "ai_estimate";
  metrics: NutritionMetrics;
}

export interface MultiItemCalculationResult {
  totals: NutritionMetrics;
  estimatedPriceIdr: number;
  components: CalculatedComponentResult[];
  itemsSummary: string;
  hasAiFallback: boolean;
}

// ============================================================================
// TABEL REFERENSI GIZI HARIAN INDONESIA (BASIS TKPI KEMENKES PER 100g / 100ml)
// ============================================================================
export const TKPI_FOOD_DB: TkpiFoodEntry[] = [
  // --- KARBOHIDRAT & MAKANAN POKOK ---
  {
    id: "nasi_putih",
    canonicalName: "Steamed White Rice",
    aliases: ["nasi putih", "nasi", "white rice", "steamed rice", "rice"],
    category: "carb",
    defaultServingGrams: 150,
    estimatedPriceIdrPerServing: 5000,
    per100g: {
      calories: 130,
      proteinG: 2.7,
      carbsG: 28.2,
      fatG: 0.3,
      fiberG: 0.4,
      sugarG: 0.1,
      sodiumMg: 2,
      waterMl: 0,
    },
  },
  {
    id: "nasi_merah",
    canonicalName: "Steamed Brown Rice",
    aliases: ["nasi merah", "brown rice", "red rice"],
    category: "carb",
    defaultServingGrams: 150,
    estimatedPriceIdrPerServing: 7000,
    per100g: {
      calories: 112,
      proteinG: 2.6,
      carbsG: 23.5,
      fatG: 0.9,
      fiberG: 1.8,
      sugarG: 0.2,
      sodiumMg: 4,
      waterMl: 0,
    },
  },
  {
    id: "nasi_uduk",
    canonicalName: "Coconut Rice (Nasi Uduk)",
    aliases: ["nasi uduk", "nasi gurih", "coconut rice", "nasi kuning"],
    category: "carb",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 160,
    estimatedPriceIdrPerServing: 7000,
    per100g: {
      calories: 175,
      proteinG: 3.1,
      carbsG: 28.0,
      fatG: 5.5,
      fiberG: 0.6,
      sugarG: 0.8,
      sodiumMg: 190,
      waterMl: 0,
    },
  },
  {
    id: "nasi_goreng",
    canonicalName: "Fried Rice (Nasi Goreng)",
    aliases: ["nasi goreng", "nasgor", "fried rice"],
    category: "dish",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 250,
    estimatedPriceIdrPerServing: 18000,
    per100g: {
      calories: 182,
      proteinG: 5.4,
      carbsG: 25.5,
      fatG: 6.4,
      fiberG: 1.0,
      sugarG: 1.5,
      sodiumMg: 310,
      waterMl: 0,
    },
  },
  {
    id: "lontong",
    canonicalName: "Rice Cake (Lontong / Ketupat)",
    aliases: ["lontong", "ketupat", "rice cake", "compressed rice"],
    category: "carb",
    defaultServingGrams: 150,
    estimatedPriceIdrPerServing: 4000,
    per100g: {
      calories: 144,
      proteinG: 2.8,
      carbsG: 31.8,
      fatG: 0.3,
      fiberG: 0.5,
      sugarG: 0.1,
      sodiumMg: 12,
      waterMl: 0,
    },
  },
  {
    id: "bihun_rebus",
    canonicalName: "Rice Vermicelli (Bihun)",
    aliases: ["bihun", "bihun rebus", "vermicelli", "rice vermicelli", "soun"],
    category: "carb",
    defaultServingGrams: 60,
    estimatedPriceIdrPerServing: 3000,
    per100g: {
      calories: 109,
      proteinG: 1.8,
      carbsG: 24.9,
      fatG: 0.2,
      fiberG: 0.9,
      sugarG: 0.1,
      sodiumMg: 18,
      waterMl: 0,
    },
  },
  {
    id: "mie_goreng",
    canonicalName: "Fried Noodles (Mie Goreng)",
    aliases: [
      "mie goreng",
      "mi goreng",
      "indomie",
      "fried noodles",
      "fried noodle",
    ],
    category: "dish",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 180,
    estimatedPriceIdrPerServing: 12000,
    per100g: {
      calories: 215,
      proteinG: 5.2,
      carbsG: 29.0,
      fatG: 8.6,
      fiberG: 1.4,
      sugarG: 2.2,
      sodiumMg: 460,
      waterMl: 0,
    },
  },
  {
    id: "mie_rebus",
    canonicalName: "Boiled Egg Noodles (Mie Kuning / Rebus)",
    aliases: [
      "mie kuning",
      "mi kuning",
      "mie basah",
      "mie telor",
      "mie telur",
      "mie rebus",
      "mie kuah",
      "mie ayam",
      "egg noodles",
      "egg noodle",
      "noodles",
      "boiled noodles",
      "mie",
      "mi",
    ],
    category: "carb",
    defaultServingGrams: 150,
    estimatedPriceIdrPerServing: 8000,
    per100g: {
      calories: 138,
      proteinG: 4.5,
      carbsG: 25.2,
      fatG: 2.1,
      fiberG: 1.2,
      sugarG: 0.6,
      sodiumMg: 240,
      waterMl: 0,
    },
  },
  {
    id: "bubur_ayam",
    canonicalName: "Chicken Porridge (Bubur Ayam)",
    aliases: ["bubur ayam", "bubur", "chicken porridge", "porridge"],
    category: "dish",
    defaultServingGrams: 300,
    estimatedPriceIdrPerServing: 15000,
    per100g: {
      calories: 92,
      proteinG: 4.2,
      carbsG: 14.5,
      fatG: 1.8,
      fiberG: 0.5,
      sugarG: 0.4,
      sodiumMg: 220,
      waterMl: 0,
    },
  },
  {
    id: "kentang_rebus",
    canonicalName: "Boiled Potato (Kentang Rebus)",
    aliases: ["kentang", "kentang rebus", "boiled potato", "potato"],
    category: "carb",
    defaultServingGrams: 130,
    estimatedPriceIdrPerServing: 5000,
    per100g: {
      calories: 87,
      proteinG: 1.9,
      carbsG: 20.1,
      fatG: 0.1,
      fiberG: 1.8,
      sugarG: 0.9,
      sodiumMg: 5,
      waterMl: 0,
    },
  },
  {
    id: "kentang_goreng",
    canonicalName: "French Fries / Fried Potato",
    aliases: ["kentang goreng", "french fries", "fries", "perkedel"],
    category: "carb",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 100,
    estimatedPriceIdrPerServing: 12000,
    per100g: {
      calories: 274,
      proteinG: 3.5,
      carbsG: 35.0,
      fatG: 13.5,
      fiberG: 3.0,
      sugarG: 0.5,
      sodiumMg: 260,
      waterMl: 0,
    },
  },
  {
    id: "roti_tawar",
    canonicalName: "White Bread (Roti Tawar)",
    aliases: [
      "roti tawar",
      "roti",
      "white bread",
      "bread",
      "toast",
      "roti bakar",
    ],
    category: "carb",
    defaultServingGrams: 60,
    estimatedPriceIdrPerServing: 6000,
    per100g: {
      calories: 265,
      proteinG: 8.8,
      carbsG: 49.4,
      fatG: 3.2,
      fiberG: 2.7,
      sugarG: 5.0,
      sodiumMg: 480,
      waterMl: 0,
    },
  },
  {
    id: "oatmeal",
    canonicalName: "Cooked Oatmeal",
    aliases: ["oatmeal", "oats", "havermut"],
    category: "carb",
    defaultServingGrams: 200,
    estimatedPriceIdrPerServing: 10000,
    per100g: {
      calories: 71,
      proteinG: 2.5,
      carbsG: 12.0,
      fatG: 1.5,
      fiberG: 1.7,
      sugarG: 0.5,
      sodiumMg: 49,
      waterMl: 0,
    },
  },

  // --- PROTEIN: AYAM & BEBEK ---
  {
    id: "ayam_dada_bakar",
    canonicalName: "Grilled Chicken Breast",
    aliases: [
      "dada ayam bakar",
      "dada ayam panggang",
      "ayam dada bakar",
      "grilled chicken breast",
      "chicken breast",
      "dada ayam",
    ],
    category: "protein",
    defaultServingGrams: 120,
    estimatedPriceIdrPerServing: 16000,
    per100g: {
      calories: 165,
      proteinG: 31.0,
      carbsG: 1.5,
      fatG: 3.6,
      fiberG: 0,
      sugarG: 1.0,
      sodiumMg: 280,
      waterMl: 0,
    },
  },
  {
    id: "ayam_dada_goreng",
    canonicalName: "Fried Chicken Breast",
    aliases: [
      "dada ayam goreng",
      "ayam dada goreng",
      "fried chicken breast",
      "ayam geprek dada",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 120,
    estimatedPriceIdrPerServing: 16000,
    per100g: {
      calories: 220,
      proteinG: 28.0,
      carbsG: 5.5,
      fatG: 9.5,
      fiberG: 0.2,
      sugarG: 0.5,
      sodiumMg: 360,
      waterMl: 0,
    },
  },
  {
    id: "ayam_goreng",
    canonicalName: "Fried Chicken (Ayam Goreng)",
    aliases: [
      "ayam goreng",
      "fried chicken",
      "ayam krispi",
      "ayam crispy",
      "ayam geprek",
      "ayam penyet",
      "chicken",
      "ayam",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 110,
    estimatedPriceIdrPerServing: 15000,
    per100g: {
      calories: 246,
      proteinG: 24.5,
      carbsG: 6.0,
      fatG: 13.8,
      fiberG: 0.2,
      sugarG: 0.6,
      sodiumMg: 390,
      waterMl: 0,
    },
  },
  {
    id: "ayam_bakar",
    canonicalName: "Grilled Chicken (Ayam Bakar)",
    aliases: [
      "ayam bakar",
      "ayam panggang",
      "grilled chicken",
      "roasted chicken",
    ],
    category: "protein",
    defaultServingGrams: 115,
    estimatedPriceIdrPerServing: 16000,
    per100g: {
      calories: 195,
      proteinG: 26.5,
      carbsG: 4.5,
      fatG: 7.8,
      fiberG: 0,
      sugarG: 3.2,
      sodiumMg: 340,
      waterMl: 0,
    },
  },
  {
    id: "ayam_paha_goreng",
    canonicalName: "Fried Chicken Thigh / Drumstick",
    aliases: [
      "paha ayam",
      "paha ayam goreng",
      "paha atas",
      "paha bawah",
      "chicken thigh",
      "drumstick",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 110,
    estimatedPriceIdrPerServing: 15000,
    per100g: {
      calories: 260,
      proteinG: 22.0,
      carbsG: 5.5,
      fatG: 16.5,
      fiberG: 0,
      sugarG: 0.5,
      sodiumMg: 370,
      waterMl: 0,
    },
  },
  {
    id: "ayam_sayap",
    canonicalName: "Fried Chicken Wing",
    aliases: ["sayap ayam", "chicken wing", "chicken wings", "wings"],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 90,
    estimatedPriceIdrPerServing: 12000,
    per100g: {
      calories: 275,
      proteinG: 19.5,
      carbsG: 6.5,
      fatG: 19.0,
      fiberG: 0,
      sugarG: 0.8,
      sodiumMg: 410,
      waterMl: 0,
    },
  },
  {
    id: "sate_ayam",
    canonicalName: "Chicken Satay (Sate Ayam)",
    aliases: ["sate ayam", "sate", "chicken satay", "satay"],
    category: "protein",
    defaultServingGrams: 120,
    estimatedPriceIdrPerServing: 20000,
    per100g: {
      calories: 215,
      proteinG: 24.0,
      carbsG: 7.0,
      fatG: 10.2,
      fiberG: 0.5,
      sugarG: 4.5,
      sodiumMg: 380,
      waterMl: 0,
    },
  },
  {
    id: "ayam_kecap",
    canonicalName: "Sweet Soy Chicken (Ayam Kecap / Topping Mie Ayam)",
    aliases: [
      "ayam kecap",
      "ayam semur",
      "semur ayam",
      "topping ayam",
      "ayam cincang",
      "sweet soy chicken",
      "braised chicken",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 65,
    estimatedPriceIdrPerServing: 6000,
    per100g: {
      calories: 175,
      proteinG: 20.0,
      carbsG: 7.5,
      fatG: 7.0,
      fiberG: 0.3,
      sugarG: 4.5,
      sodiumMg: 420,
      waterMl: 0,
    },
  },
  {
    id: "ayam_suwir",
    canonicalName: "Shredded Chicken (Ayam Suwir)",
    aliases: [
      "ayam suwir",
      "daging ayam suwir",
      "shredded chicken",
      "ayam opor",
      "opor ayam",
      "ayam rebus",
      "boiled chicken",
    ],
    category: "protein",
    defaultServingGrams: 65,
    estimatedPriceIdrPerServing: 6000,
    per100g: {
      calories: 185,
      proteinG: 25.0,
      carbsG: 2.5,
      fatG: 8.2,
      fiberG: 0.2,
      sugarG: 1.0,
      sodiumMg: 310,
      waterMl: 0,
    },
  },
  {
    id: "bebek_goreng",
    canonicalName: "Fried Duck (Bebek Goreng)",
    aliases: ["bebek goreng", "bebek bakar", "bebek", "fried duck", "duck"],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 130,
    estimatedPriceIdrPerServing: 25000,
    per100g: {
      calories: 295,
      proteinG: 21.0,
      carbsG: 2.0,
      fatG: 22.5,
      fiberG: 0,
      sugarG: 0.4,
      sodiumMg: 380,
      waterMl: 0,
    },
  },

  // --- PROTEIN: DAGING, TELUR, IKAN, SEAFOOD, TAHU & TEMPE ---
  {
    id: "rendang_sapi",
    canonicalName: "Beef Rendang (Rendang Sapi)",
    aliases: ["rendang", "rendang sapi", "beef rendang", "daging rendang"],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 90,
    estimatedPriceIdrPerServing: 22000,
    per100g: {
      calories: 235,
      proteinG: 21.5,
      carbsG: 5.5,
      fatG: 14.2,
      fiberG: 1.2,
      sugarG: 1.8,
      sodiumMg: 420,
      waterMl: 0,
    },
  },
  {
    id: "daging_sapi",
    canonicalName: "Cooked Beef (Daging Sapi / Empal / Semur)",
    aliases: [
      "daging sapi",
      "empal",
      "semur daging",
      "beef",
      "steak",
      "dendeng",
    ],
    category: "protein",
    defaultServingGrams: 100,
    estimatedPriceIdrPerServing: 24000,
    per100g: {
      calories: 240,
      proteinG: 25.0,
      carbsG: 3.0,
      fatG: 14.0,
      fiberG: 0,
      sugarG: 1.5,
      sodiumMg: 340,
      waterMl: 0,
    },
  },
  {
    id: "bakso_sapi",
    canonicalName: "Beef Meatballs (Bakso Sapi)",
    aliases: ["bakso", "baso", "bakso sapi", "meatball", "meatballs"],
    category: "protein",
    defaultServingGrams: 120,
    estimatedPriceIdrPerServing: 18000,
    per100g: {
      calories: 202,
      proteinG: 13.5,
      carbsG: 11.0,
      fatG: 11.5,
      fiberG: 0.5,
      sugarG: 1.0,
      sodiumMg: 540,
      waterMl: 0,
    },
  },
  {
    id: "putih_telur",
    canonicalName: "Boiled Egg White (Putih Telur)",
    aliases: [
      "putih telur",
      "putih telur rebus",
      "putih telur ayam",
      "egg white",
      "boiled egg white",
    ],
    category: "protein",
    defaultServingGrams: 35,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 52,
      proteinG: 10.9,
      carbsG: 0.7,
      fatG: 0.2,
      fiberG: 0,
      sugarG: 0.7,
      sodiumMg: 166,
      waterMl: 0,
    },
  },
  {
    id: "kuning_telur",
    canonicalName: "Boiled Egg Yolk (Kuning Telur)",
    aliases: [
      "kuning telur",
      "kuning telur rebus",
      "kuning telur ayam",
      "egg yolk",
      "boiled egg yolk",
    ],
    category: "protein",
    defaultServingGrams: 18,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 322,
      proteinG: 15.9,
      carbsG: 3.6,
      fatG: 26.5,
      fiberG: 0,
      sugarG: 0.6,
      sodiumMg: 48,
      waterMl: 0,
    },
  },
  {
    id: "telur_rebus",
    canonicalName: "Boiled Egg (Telur Rebus)",
    aliases: [
      "telur ayam rebus",
      "telur rebus",
      "boiled egg",
      "hard boiled egg",
      "telur pindang",
      "telur ayam",
      "egg",
      "telur",
    ],
    category: "protein",
    defaultServingGrams: 50,
    estimatedPriceIdrPerServing: 3000,
    per100g: {
      calories: 155,
      proteinG: 12.6,
      carbsG: 1.1,
      fatG: 10.6,
      fiberG: 0,
      sugarG: 0.6,
      sodiumMg: 124,
      waterMl: 0,
    },
  },
  {
    id: "telur_dadar",
    canonicalName: "Omelette (Telur Dadar)",
    aliases: [
      "telur dadar",
      "omelette",
      "omelet",
      "scrambled egg",
      "telur orak arik",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 65,
    estimatedPriceIdrPerServing: 6000,
    per100g: {
      calories: 205,
      proteinG: 11.5,
      carbsG: 2.0,
      fatG: 16.5,
      fiberG: 0.2,
      sugarG: 0.7,
      sodiumMg: 290,
      waterMl: 0,
    },
  },
  {
    id: "telur_ceplok",
    canonicalName: "Fried Egg (Telur Ceplok / Mata Sapi)",
    aliases: [
      "telur ceplok",
      "telur mata sapi",
      "fried egg",
      "sunny side up",
      "telur balado",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 60,
    estimatedPriceIdrPerServing: 5000,
    per100g: {
      calories: 196,
      proteinG: 13.6,
      carbsG: 0.9,
      fatG: 15.0,
      fiberG: 0,
      sugarG: 0.4,
      sodiumMg: 210,
      waterMl: 0,
    },
  },
  {
    id: "tahu_goreng",
    canonicalName: "Fried Tofu (Tahu Goreng)",
    aliases: [
      "tahu goreng",
      "tahu",
      "fried tofu",
      "tofu",
      "tahu putih",
      "tahu kuning",
      "tahu bacem",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 75,
    estimatedPriceIdrPerServing: 3000,
    per100g: {
      calories: 155,
      proteinG: 10.5,
      carbsG: 4.5,
      fatG: 10.8,
      fiberG: 0.8,
      sugarG: 0.6,
      sodiumMg: 140,
      waterMl: 0,
    },
  },
  {
    id: "tempe_goreng",
    canonicalName: "Fried Tempeh (Tempe Goreng)",
    aliases: [
      "tempe goreng",
      "tempe",
      "fried tempeh",
      "tempeh",
      "tempe orek",
      "orek tempe",
      "tempe mendoan",
      "tempe bacem",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 60,
    estimatedPriceIdrPerServing: 3000,
    per100g: {
      calories: 225,
      proteinG: 16.0,
      carbsG: 11.5,
      fatG: 13.5,
      fiberG: 3.5,
      sugarG: 1.0,
      sodiumMg: 180,
      waterMl: 0,
    },
  },
  {
    id: "ikan_goreng",
    canonicalName: "Fried Fish (Ikan Goreng / Lele / Kembung)",
    aliases: [
      "ikan goreng",
      "lele goreng",
      "pecel lele",
      "ikan kembung",
      "ikan nila",
      "ikan gurame",
      "fried fish",
      "catfish",
      "fish",
      "ikan",
    ],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 110,
    estimatedPriceIdrPerServing: 15000,
    per100g: {
      calories: 215,
      proteinG: 22.0,
      carbsG: 2.5,
      fatG: 12.8,
      fiberG: 0,
      sugarG: 0.2,
      sodiumMg: 310,
      waterMl: 0,
    },
  },
  {
    id: "ikan_bakar",
    canonicalName: "Grilled Fish (Ikan Bakar)",
    aliases: [
      "ikan bakar",
      "gurame bakar",
      "nila bakar",
      "grilled fish",
      "salmon",
    ],
    category: "protein",
    defaultServingGrams: 120,
    estimatedPriceIdrPerServing: 18000,
    per100g: {
      calories: 165,
      proteinG: 24.0,
      carbsG: 2.0,
      fatG: 6.5,
      fiberG: 0,
      sugarG: 1.5,
      sodiumMg: 290,
      waterMl: 0,
    },
  },
  {
    id: "cumi_bakar",
    canonicalName: "Grilled Squid (Cumi Bakar)",
    aliases: ["cumi bakar", "cumi panggang", "grilled squid", "squid", "cumi"],
    category: "protein",
    defaultServingGrams: 130,
    estimatedPriceIdrPerServing: 24000,
    per100g: {
      calories: 125,
      proteinG: 19.5,
      carbsG: 3.5,
      fatG: 3.5,
      fiberG: 0,
      sugarG: 1.8,
      sodiumMg: 310,
      waterMl: 0,
    },
  },
  {
    id: "cumi_goreng",
    canonicalName: "Fried Calamari (Cumi Goreng Tepung)",
    aliases: ["cumi goreng", "cumi goreng tepung", "calamari", "fried squid"],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 120,
    estimatedPriceIdrPerServing: 24000,
    per100g: {
      calories: 218,
      proteinG: 17.0,
      carbsG: 12.5,
      fatG: 11.0,
      fiberG: 0.4,
      sugarG: 0.8,
      sodiumMg: 390,
      waterMl: 0,
    },
  },
  {
    id: "udang",
    canonicalName: "Cooked Shrimp (Udang)",
    aliases: ["udang", "udang goreng", "udang bakar", "shrimp", "prawn"],
    category: "protein",
    defaultServingGrams: 90,
    estimatedPriceIdrPerServing: 22000,
    per100g: {
      calories: 120,
      proteinG: 23.0,
      carbsG: 1.0,
      fatG: 2.5,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 340,
      waterMl: 0,
    },
  },
  {
    id: "tongkol_balado",
    canonicalName: "Spiced Tuna / Mackerel (Ikan Tongkol / Tuna)",
    aliases: ["tongkol", "ikan tongkol", "tuna", "cakalang", "tongkol balado"],
    category: "protein",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 90,
    estimatedPriceIdrPerServing: 12000,
    per100g: {
      calories: 180,
      proteinG: 24.0,
      carbsG: 3.0,
      fatG: 7.8,
      fiberG: 0.5,
      sugarG: 1.0,
      sodiumMg: 350,
      waterMl: 0,
    },
  },

  // --- SAYURAN & LAUK PENDAMPING ---
  {
    id: "sayur_hijau_rebus",
    canonicalName: "Boiled Leafy Greens (Sawi Hijau / Pakcoy / Caisim)",
    aliases: [
      "sawi hijau",
      "sawi",
      "caisim",
      "pakcoy",
      "pokcoy",
      "bok choy",
      "sayuran hijau",
      "sayur hijau",
      "green vegetables",
      "leafy greens",
      "bayam rebus",
      "brokoli rebus",
    ],
    category: "vegetable",
    defaultServingGrams: 45,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 20,
      proteinG: 1.8,
      carbsG: 2.8,
      fatG: 0.2,
      fiberG: 1.8,
      sugarG: 0.8,
      sodiumMg: 45,
      waterMl: 0,
    },
  },
  {
    id: "daun_bawang",
    canonicalName: "Spring Onion / Scallion (Daun Bawang / Seledri)",
    aliases: [
      "daun bawang",
      "spring onion",
      "scallion",
      "green onion",
      "seledri",
      "celery",
    ],
    category: "vegetable",
    defaultServingGrams: 10,
    estimatedPriceIdrPerServing: 500,
    per100g: {
      calories: 32,
      proteinG: 1.8,
      carbsG: 7.3,
      fatG: 0.2,
      fiberG: 2.6,
      sugarG: 2.3,
      sodiumMg: 16,
      waterMl: 0,
    },
  },
  {
    id: "tauge",
    canonicalName: "Bean Sprouts (Tauge)",
    aliases: ["tauge", "toge", "kecambah", "bean sprouts", "sprouts"],
    category: "vegetable",
    defaultServingGrams: 45,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 31,
      proteinG: 3.0,
      carbsG: 5.9,
      fatG: 0.2,
      fiberG: 1.8,
      sugarG: 1.5,
      sodiumMg: 6,
      waterMl: 0,
    },
  },
  {
    id: "tumis_kangkung",
    canonicalName: "Stir-Fried Water Spinach (Tumis Kangkung)",
    aliases: ["kangkung", "tumis kangkung", "cah kangkung", "water spinach"],
    category: "vegetable",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 100,
    estimatedPriceIdrPerServing: 6000,
    per100g: {
      calories: 78,
      proteinG: 2.8,
      carbsG: 5.2,
      fatG: 5.4,
      fiberG: 2.2,
      sugarG: 1.0,
      sodiumMg: 310,
      waterMl: 0,
    },
  },
  {
    id: "sayur_sop",
    canonicalName: "Vegetable Soup (Sayur Sop)",
    aliases: [
      "sayur sop",
      "sop",
      "sup sayur",
      "vegetable soup",
      "sayur bening",
      "sayur bayam",
    ],
    category: "vegetable",
    defaultServingGrams: 180,
    estimatedPriceIdrPerServing: 7000,
    per100g: {
      calories: 42,
      proteinG: 1.8,
      carbsG: 6.5,
      fatG: 1.1,
      fiberG: 1.6,
      sugarG: 1.8,
      sodiumMg: 260,
      waterMl: 60,
    },
  },
  {
    id: "sayur_asem",
    canonicalName: "Tamarind Vegetable Soup (Sayur Asem)",
    aliases: ["sayur asem", "sayur asam", "tamarind soup"],
    category: "vegetable",
    defaultServingGrams: 180,
    estimatedPriceIdrPerServing: 7000,
    per100g: {
      calories: 48,
      proteinG: 1.9,
      carbsG: 8.2,
      fatG: 1.0,
      fiberG: 2.0,
      sugarG: 2.5,
      sodiumMg: 290,
      waterMl: 60,
    },
  },
  {
    id: "capcay",
    canonicalName: "Stir-Fried Mixed Vegetables (Capcay)",
    aliases: [
      "capcay",
      "tumis sayur",
      "sayur tumis",
      "mixed vegetables",
      "stir fried vegetables",
    ],
    category: "vegetable",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 130,
    estimatedPriceIdrPerServing: 10000,
    per100g: {
      calories: 85,
      proteinG: 3.5,
      carbsG: 7.5,
      fatG: 4.8,
      fiberG: 2.5,
      sugarG: 2.2,
      sodiumMg: 340,
      waterMl: 0,
    },
  },
  {
    id: "lalapan",
    canonicalName: "Fresh Raw Vegetables (Lalapan / Timun / Kol / Selada)",
    aliases: [
      "lalapan",
      "timun",
      "mentimun",
      "cucumber",
      "kol",
      "kubis",
      "cabbage",
      "selada",
      "lettuce",
      "tomat",
      "tomato",
      "kemangi",
      "salad",
    ],
    category: "vegetable",
    defaultServingGrams: 50,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 22,
      proteinG: 1.1,
      carbsG: 4.2,
      fatG: 0.2,
      fiberG: 1.6,
      sugarG: 2.0,
      sodiumMg: 12,
      waterMl: 0,
    },
  },
  {
    id: "sayur_nangka",
    canonicalName: "Jackfruit Coconut Curry (Gulai Nangka / Sayur Lodeh)",
    aliases: [
      "gulai nangka",
      "sayur nangka",
      "sayur lodeh",
      "lodeh",
      "daun singkong",
      "gulai",
    ],
    category: "vegetable",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 110,
    estimatedPriceIdrPerServing: 7000,
    per100g: {
      calories: 112,
      proteinG: 2.2,
      carbsG: 10.5,
      fatG: 7.2,
      fiberG: 2.8,
      sugarG: 2.0,
      sodiumMg: 310,
      waterMl: 0,
    },
  },

  // --- BUMBU, KUAH, SAUS, SAMBAL & PELENGKAP ---
  {
    id: "kuah_kaldu",
    canonicalName: "Clear Broth (Kuah Kaldu Ayam / Bakso)",
    aliases: [
      "kuah kaldu ayam",
      "kuah kaldu",
      "kaldu ayam",
      "kuah bakso",
      "kuah mie ayam",
      "chicken broth",
      "clear broth",
      "broth",
      "kaldu",
      "kuah",
    ],
    category: "sauce",
    defaultServingGrams: 150,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 18,
      proteinG: 1.5,
      carbsG: 0.6,
      fatG: 0.9,
      fiberG: 0,
      sugarG: 0.2,
      sodiumMg: 320,
      waterMl: 90,
    },
  },
  {
    id: "kuah_soto",
    canonicalName: "Soto / Curry Broth (Kuah Soto / Kuah Gulai)",
    aliases: [
      "kuah soto",
      "soto",
      "kuah rawon",
      "kuah gulai",
      "kuah kari",
      "soto ayam",
    ],
    category: "sauce",
    defaultServingGrams: 200,
    estimatedPriceIdrPerServing: 6000,
    per100g: {
      calories: 55,
      proteinG: 2.5,
      carbsG: 3.0,
      fatG: 3.6,
      fiberG: 0.3,
      sugarG: 0.8,
      sodiumMg: 380,
      waterMl: 75,
    },
  },
  {
    id: "bumbu_kacang",
    canonicalName: "Peanut Sauce (Bumbu Kacang)",
    aliases: [
      "bumbu kacang",
      "saus kacang",
      "sambal kacang",
      "peanut sauce",
      "bumbu pecel",
      "bumbu gado",
    ],
    category: "sauce",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 60,
    estimatedPriceIdrPerServing: 4000,
    per100g: {
      calories: 325,
      proteinG: 11.5,
      carbsG: 21.0,
      fatG: 22.5,
      fiberG: 3.8,
      sugarG: 11.0,
      sodiumMg: 520,
      waterMl: 0,
    },
  },
  {
    id: "sambal",
    canonicalName: "Chili Sauce (Sambal Terasi / Bawang / Ijo)",
    aliases: [
      "sambal",
      "sambel",
      "sambal terasi",
      "sambal bawang",
      "sambal ijo",
      "sambal matah",
      "chili sauce",
    ],
    category: "sauce",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 20,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 145,
      proteinG: 2.2,
      carbsG: 10.5,
      fatG: 10.8,
      fiberG: 2.2,
      sugarG: 4.5,
      sodiumMg: 680,
      waterMl: 0,
    },
  },
  {
    id: "kecap_manis",
    canonicalName: "Sweet Soy Sauce (Kecap Manis)",
    aliases: ["kecap", "kecap manis", "sweet soy sauce"],
    category: "sauce",
    defaultServingGrams: 15,
    estimatedPriceIdrPerServing: 1000,
    per100g: {
      calories: 210,
      proteinG: 3.5,
      carbsG: 48.0,
      fatG: 0.2,
      fiberG: 0.5,
      sugarG: 44.0,
      sodiumMg: 2100,
      waterMl: 0,
    },
  },
  {
    id: "kerupuk",
    canonicalName: "Crackers (Kerupuk / Emping)",
    aliases: [
      "kerupuk",
      "krupuk",
      "emping",
      "crackers",
      "cracker",
      "rempeyek",
      "peyek",
    ],
    category: "snack",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 20,
    estimatedPriceIdrPerServing: 2000,
    per100g: {
      calories: 475,
      proteinG: 5.5,
      carbsG: 66.0,
      fatG: 21.0,
      fiberG: 1.0,
      sugarG: 2.0,
      sodiumMg: 650,
      waterMl: 0,
    },
  },
  {
    id: "bawang_goreng",
    canonicalName: "Fried Shallots (Bawang Goreng)",
    aliases: ["bawang goreng", "fried shallots", "crispy shallots"],
    category: "sauce",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 8,
    estimatedPriceIdrPerServing: 1000,
    per100g: {
      calories: 520,
      proteinG: 6.0,
      carbsG: 42.0,
      fatG: 36.0,
      fiberG: 4.0,
      sugarG: 8.0,
      sodiumMg: 240,
      waterMl: 0,
    },
  },

  // --- CEMILAN & GORENGAN ---
  {
    id: "gorengan",
    canonicalName: "Indonesian Fritters (Bakwan / Tahu Isi / Risoles)",
    aliases: [
      "gorengan",
      "bakwan",
      "bala bala",
      "tahu isi",
      "risol",
      "risoles",
      "cireng",
      "pastel",
      "pisang goreng",
      "fritter",
    ],
    category: "snack",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 65,
    estimatedPriceIdrPerServing: 3000,
    per100g: {
      calories: 285,
      proteinG: 5.5,
      carbsG: 31.0,
      fatG: 15.5,
      fiberG: 2.0,
      sugarG: 2.5,
      sodiumMg: 360,
      waterMl: 0,
    },
  },
  {
    id: "martabak_manis",
    canonicalName: "Sweet Pancake (Martabak Manis / Terang Bulan)",
    aliases: [
      "martabak manis",
      "terang bulan",
      "martabak coklat",
      "martabak keju",
    ],
    category: "snack",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 100,
    estimatedPriceIdrPerServing: 15000,
    per100g: {
      calories: 345,
      proteinG: 6.8,
      carbsG: 46.0,
      fatG: 14.8,
      fiberG: 1.2,
      sugarG: 24.0,
      sodiumMg: 320,
      waterMl: 0,
    },
  },
  {
    id: "martabak_telur",
    canonicalName: "Savory Egg Martabak (Martabak Telur)",
    aliases: ["martabak telur", "martabak asin"],
    category: "snack",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 110,
    estimatedPriceIdrPerServing: 15000,
    per100g: {
      calories: 265,
      proteinG: 11.2,
      carbsG: 20.5,
      fatG: 15.4,
      fiberG: 1.5,
      sugarG: 1.2,
      sodiumMg: 440,
      waterMl: 0,
    },
  },
  {
    id: "siomay_batagor",
    canonicalName: "Steamed/Fried Dumplings (Siomay / Batagor)",
    aliases: ["siomay", "somay", "batagor", "dimsum", "dumpling"],
    category: "dish",
    alreadyIncludesCookingOil: true,
    defaultServingGrams: 180,
    estimatedPriceIdrPerServing: 15000,
    per100g: {
      calories: 195,
      proteinG: 8.5,
      carbsG: 23.0,
      fatG: 7.8,
      fiberG: 1.4,
      sugarG: 2.0,
      sodiumMg: 390,
      waterMl: 0,
    },
  },

  // --- BUAH ---
  {
    id: "pisang",
    canonicalName: "Banana (Pisang)",
    aliases: ["pisang", "banana"],
    category: "fruit",
    defaultServingGrams: 110,
    estimatedPriceIdrPerServing: 3000,
    per100g: {
      calories: 89,
      proteinG: 1.1,
      carbsG: 22.8,
      fatG: 0.3,
      fiberG: 2.6,
      sugarG: 12.2,
      sodiumMg: 1,
      waterMl: 0,
    },
  },
  {
    id: "apel",
    canonicalName: "Apple (Apel)",
    aliases: ["apel", "apple"],
    category: "fruit",
    defaultServingGrams: 150,
    estimatedPriceIdrPerServing: 6000,
    per100g: {
      calories: 52,
      proteinG: 0.3,
      carbsG: 13.8,
      fatG: 0.2,
      fiberG: 2.4,
      sugarG: 10.4,
      sodiumMg: 1,
      waterMl: 0,
    },
  },
  {
    id: "pepaya_semangka",
    canonicalName: "Fresh Fruit (Pepaya / Semangka / Melon)",
    aliases: [
      "pepaya",
      "papaya",
      "semangka",
      "watermelon",
      "melon",
      "jeruk",
      "orange",
      "buah",
    ],
    category: "fruit",
    defaultServingGrams: 150,
    estimatedPriceIdrPerServing: 5000,
    per100g: {
      calories: 38,
      proteinG: 0.6,
      carbsG: 9.2,
      fatG: 0.2,
      fiberG: 1.4,
      sugarG: 7.2,
      sodiumMg: 4,
      waterMl: 0,
    },
  },

  // --- MINUMAN ---
  {
    id: "air_putih",
    canonicalName: "Mineral Water",
    aliases: [
      "air putih",
      "air mineral",
      "mineral water",
      "water",
      "air",
      "aqua",
    ],
    category: "beverage",
    defaultServingGrams: 300,
    estimatedPriceIdrPerServing: 4000,
    per100g: {
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 0,
      waterMl: 100,
    },
  },
  {
    id: "es_teh_manis",
    canonicalName: "Sweet Iced Tea (Es Teh Manis)",
    aliases: [
      "es teh manis",
      "teh manis",
      "sweet iced tea",
      "sweet tea",
      "es teh",
    ],
    category: "beverage",
    defaultServingGrams: 300,
    estimatedPriceIdrPerServing: 5000,
    per100g: {
      calories: 32,
      proteinG: 0,
      carbsG: 8.0,
      fatG: 0,
      fiberG: 0,
      sugarG: 7.8,
      sodiumMg: 5,
      waterMl: 92,
    },
  },
  {
    id: "teh_tawar",
    canonicalName: "Unsweetened Tea (Teh Tawar)",
    aliases: [
      "teh tawar",
      "es teh tawar",
      "unsweetened tea",
      "plain tea",
      "teh hijau",
      "green tea",
    ],
    category: "beverage",
    defaultServingGrams: 300,
    estimatedPriceIdrPerServing: 3000,
    per100g: {
      calories: 1,
      proteinG: 0,
      carbsG: 0.2,
      fatG: 0,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 3,
      waterMl: 98,
    },
  },
  {
    id: "kopi_hitam",
    canonicalName: "Black Coffee (Kopi Hitam / Americano)",
    aliases: [
      "kopi hitam",
      "americano",
      "black coffee",
      "kopi tanpa gula",
      "espresso",
    ],
    category: "beverage",
    defaultServingGrams: 250,
    estimatedPriceIdrPerServing: 12000,
    per100g: {
      calories: 2,
      proteinG: 0.1,
      carbsG: 0.2,
      fatG: 0,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 2,
      waterMl: 98,
    },
  },
  {
    id: "kopi_susu",
    canonicalName: "Milk Coffee (Es Kopi Susu / Latte)",
    aliases: [
      "kopi susu",
      "es kopi susu",
      "latte",
      "cappuccino",
      "iced coffee",
      "kopi",
    ],
    category: "beverage",
    defaultServingGrams: 280,
    estimatedPriceIdrPerServing: 20000,
    per100g: {
      calories: 65,
      proteinG: 1.8,
      carbsG: 9.5,
      fatG: 2.2,
      fiberG: 0,
      sugarG: 8.2,
      sodiumMg: 35,
      waterMl: 85,
    },
  },
  {
    id: "susu_uht",
    canonicalName: "Milk (Susu Full Cream / UHT)",
    aliases: ["susu", "susu full cream", "susu uht", "milk", "fresh milk"],
    category: "beverage",
    defaultServingGrams: 250,
    estimatedPriceIdrPerServing: 7000,
    per100g: {
      calories: 62,
      proteinG: 3.2,
      carbsG: 4.8,
      fatG: 3.3,
      fiberG: 0,
      sugarG: 4.8,
      sodiumMg: 44,
      waterMl: 87,
    },
  },
  {
    id: "jus_buah",
    canonicalName: "Fruit Juice (Jus Buah / Es Jeruk)",
    aliases: [
      "jus",
      "jus buah",
      "es jeruk",
      "orange juice",
      "fruit juice",
      "jus alpukat",
      "jus mangga",
    ],
    category: "beverage",
    defaultServingGrams: 300,
    estimatedPriceIdrPerServing: 12000,
    per100g: {
      calories: 56,
      proteinG: 0.7,
      carbsG: 12.8,
      fatG: 0.4,
      fiberG: 0.6,
      sugarG: 11.2,
      sodiumMg: 6,
      waterMl: 86,
    },
  },
];

// ============================================================================
// HELPER NORMALISASI & PENCOCOKAN ITEM KE CUSTOM FOODS / TKPI
// ============================================================================
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizeLookupText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasWholePhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

function getTkpiEntryById(id: string): TkpiFoodEntry | null {
  return TKPI_FOOD_DB.find((e) => e.id === id) || null;
}

export function normalizeCookingMethod(raw?: string): CookingMethod {
  const lower = (raw || "").toLowerCase().trim();
  if (lower.includes("fried") || lower.includes("goreng")) return "fried";
  if (lower.includes("stir") || lower.includes("tumis")) return "stir_fried";
  if (
    lower.includes("grill") ||
    lower.includes("bakar") ||
    lower.includes("panggang") ||
    lower.includes("roast")
  ) {
    return "grilled";
  }
  if (lower.includes("steam") || lower.includes("kukus")) return "steamed";
  if (
    lower.includes("boil") ||
    lower.includes("rebus") ||
    lower.includes("kuah") ||
    lower.includes("soup")
  ) {
    return "boiled";
  }
  if (
    lower.includes("sauce") ||
    lower.includes("bumbu") ||
    lower.includes("sambal")
  ) {
    return "sauce";
  }
  if (lower.includes("bake") || lower.includes("oven")) return "baked";
  if (
    lower.includes("drink") ||
    lower.includes("beverage") ||
    lower.includes("minum")
  ) {
    return "beverage";
  }
  return "raw";
}

export function findTkpiFoodMatch(
  rawName: string,
  cookingMethod?: CookingMethod,
  poultryPart?: string | null
): TkpiFoodEntry | null {
  const baseNorm = normalizeLookupText(rawName);
  if (!baseNorm) return null;

  // 1. Guard prioritas tinggi agar kuah/kaldu, bagian telur, dan garnish tidak pernah salah cocok
  if (/\b(kuah|kaldu|broth|bouillon|stock)\b/i.test(baseNorm)) {
    if (/\b(soto|gulai|rawon|kari|santan|opor)\b/i.test(baseNorm)) {
      return getTkpiEntryById("kuah_soto");
    }
    return getTkpiEntryById("kuah_kaldu");
  }

  if (/\b(putih\s+telur|egg\s+white)\b/i.test(baseNorm)) {
    return getTkpiEntryById("putih_telur");
  }
  if (/\b(kuning\s+telur|egg\s+yolk)\b/i.test(baseNorm)) {
    return getTkpiEntryById("kuning_telur");
  }
  if (
    /\b(daun\s+bawang|spring\s+onion|green\s+onion|scallion|seledri|celery)\b/i.test(
      baseNorm
    )
  ) {
    return getTkpiEntryById("daun_bawang");
  }
  if (
    /\b(sawi|caisim|pakcoy|pokcoy|bok\s+choy|sayuran\s+hijau|sayur\s+hijau|leafy\s+greens)\b/i.test(
      baseNorm
    )
  ) {
    return getTkpiEntryById("sayur_hijau_rebus");
  }

  const partHint = poultryPart ? normalizeLookupText(poultryPart) : "";
  const methodHint =
    cookingMethod === "fried"
      ? "goreng"
      : cookingMethod === "grilled"
      ? "bakar"
      : cookingMethod === "boiled"
      ? "rebus"
      : "";

  const expandedQuery = [baseNorm, partHint, methodHint]
    .filter(Boolean)
    .join(" ");
  const queryTokens = new Set(expandedQuery.split(" ").filter(Boolean));
  const baseTokens = new Set(baseNorm.split(" ").filter(Boolean));

  let bestEntry: TkpiFoodEntry | null = null;
  let bestScore = 0;

  for (const entry of TKPI_FOOD_DB) {
    let entryBest = 0;
    const candidates = [entry.canonicalName, ...entry.aliases].map(
      normalizeLookupText
    );

    for (const alias of candidates) {
      if (!alias) continue;
      if (alias === baseNorm || alias === expandedQuery) {
        entryBest = Math.max(entryBest, 100);
        continue;
      }

      const aliasTokens = alias.split(" ").filter(Boolean);

      // Wajib match per-kata utuh (bukan potongan substring seperti "sayur" di dalam "sayuran")
      if (hasWholePhrase(expandedQuery, alias) && alias.length >= 4) {
        // Beri bobot lebih tinggi jika alias mencakup lebih banyak kata dari baseNorm
        const coverageBonus = Math.round(
          (aliasTokens.length / Math.max(baseTokens.size, 1)) * 18
        );
        entryBest = Math.max(
          entryBest,
          62 + Math.min(20, alias.length) + coverageBonus
        );
      } else if (hasWholePhrase(alias, baseNorm) && baseNorm.length >= 4) {
        entryBest = Math.max(entryBest, 65);
      }

      let overlap = 0;
      let baseOverlap = 0;
      for (const t of aliasTokens) {
        if (queryTokens.has(t)) overlap += 1;
        if (baseTokens.has(t)) baseOverlap += 1;
      }

      if (baseOverlap > 0) {
        const aliasRatio = overlap / Math.max(aliasTokens.length, 1);
        const queryRatio = baseOverlap / Math.max(baseTokens.size, 1);
        const score = Math.round(
          aliasRatio * 42 + queryRatio * 28 + overlap * 6
        );
        entryBest = Math.max(entryBest, score);
      }
    }

    if (entryBest > bestScore) {
      bestScore = entryBest;
      bestEntry = entry;
    }
  }

  return bestScore >= 48 ? bestEntry : null;
}

function findCustomFoodMatch(
  rawName: string,
  customFoods?: CustomFoodReference[]
): CustomFoodReference | null {
  if (!customFoods || customFoods.length === 0) return null;
  const norm = normalizeLookupText(rawName);
  if (!norm) return null;

  for (const cf of customFoods) {
    const cfNorm = normalizeLookupText(cf.name);
    if (cfNorm === norm || hasWholePhrase(cfNorm, norm) || hasWholePhrase(norm, cfNorm)) {
      return cf;
    }
  }
  return null;
}

// ============================================================================
// KONVERSI PORSI TEKS / PILIHAN KE MULTIPLIER
// ============================================================================
export function parsePortionChoiceToMultiplier(
  portionChoice: string,
  totalBaseGrams: number
): { multiplier: number; badge: string } {
  const lower = (portionChoice || "medium").toLowerCase().trim();

  if (
    lower === "small" ||
    lower.includes("sedikit") ||
    lower.includes("1/2") ||
    lower.includes("half")
  ) {
    return { multiplier: PORTION_MULTIPLIER.small, badge: "Small (Sedikit)" };
  }
  if (lower === "large" || lower.includes("banyak") || lower.includes("jumbo")) {
    return { multiplier: PORTION_MULTIPLIER.large, badge: "Large (Banyak)" };
  }
  if (lower === "medium" || lower.includes("sedang") || lower === "1 serving") {
    return { multiplier: PORTION_MULTIPLIER.medium, badge: "Medium (Sedang)" };
  }

  const gramMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram)\b/i);
  if (gramMatch) {
    const targetGrams = parseFloat(gramMatch[1].replace(",", ".")) || 150;
    const base = Math.max(80, totalBaseGrams || 250);
    const mult = Math.max(0.25, Math.min(4, targetGrams / base));
    return { multiplier: mult, badge: `${Math.round(targetGrams)}g` };
  }

  const numMatch = lower.match(/(\d+(?:[.,]\d+)?)/);
  if (numMatch) {
    const mult = Math.max(
      0.25,
      Math.min(5, parseFloat(numMatch[1].replace(",", ".")) || 1)
    );
    return { multiplier: mult, badge: portionChoice };
  }

  return { multiplier: 1.0, badge: "Medium (Sedang)" };
}

// ============================================================================
// FILTER & PENYESUAIAN BERDASARKAN NOTE KOREKSI (MIS. "TANPA NASI / KERUPUK")
// ============================================================================
export function applyCorrectionNoteToComponents(
  components: DetectedFoodComponent[],
  userNote?: string
): {
  adjustedComponents: DetectedFoodComponent[];
  isNoSugar: boolean;
  isLessOil: boolean;
} {
  const note = (userNote || "").toLowerCase().trim();
  const isNoSugar =
    /\b(tanpa\s*gula|less\s*sugar|no\s*sugar|sugar\s*free|tawar)\b/i.test(note);
  const isLessOil =
    /\b(less\s*oil|sedikit\s*minyak|tanpa\s*minyak|rebus|kukus|air\s*fry)\b/i.test(
      note
    );

  if (!note) {
    return {
      adjustedComponents: components.map((c) => ({ ...c })),
      isNoSugar,
      isLessOil,
    };
  }

  const withoutRice =
    /\b(tanpa\s*nasi|tidak\s*pakai\s*nasi|ga\s*pake\s*nasi|nggak\s*pake\s*nasi|no\s*rice|without\s*rice)\b/i.test(
      note
    );
  const withoutKerupuk =
    /\b(tanpa\s*kerupuk|tanpa\s*krupuk|no\s*crackers?|without\s*crackers?)\b/i.test(
      note
    );
  const withoutSambal =
    /\b(tanpa\s*sambal|tanpa\s*sambel|no\s*sambal|without\s*sambal)\b/i.test(
      note
    );
  const withoutPeanutSauce =
    /\b(tanpa\s*bumbu\s*kacang|no\s*peanut\s*sauce)\b/i.test(note);
  const halfRice = /\b(nasi\s*setengah|setengah\s*nasi|half\s*rice)\b/i.test(
    note
  );
  const extraRice =
    /\b(tambah\s*nasi|extra\s*rice|nasi\s*double|nasi\s*banyak)\b/i.test(note);

  const adjusted = components.map((item) => {
    const copy = { ...item };
    const itemLower = copy.name.toLowerCase();

    if (
      withoutRice &&
      /\b(nasi|rice|lontong|ketupat)\b/i.test(itemLower) &&
      !itemLower.includes("goreng")
    ) {
      copy.enabled = false;
    }
    if (
      withoutKerupuk &&
      /\b(kerupuk|krupuk|emping|cracker)\b/i.test(itemLower)
    ) {
      copy.enabled = false;
    }
    if (withoutSambal && /\b(sambal|sambel|chili)\b/i.test(itemLower)) {
      copy.enabled = false;
    }
    if (
      withoutPeanutSauce &&
      /\b(bumbu\s*kacang|peanut\s*sauce)\b/i.test(itemLower)
    ) {
      copy.enabled = false;
    }
    if (halfRice && /\b(nasi|rice|lontong|ketupat)\b/i.test(itemLower)) {
      copy.estimatedGrams = Math.round(copy.estimatedGrams * 0.5);
    }
    if (extraRice && /\b(nasi|rice|lontong|ketupat)\b/i.test(itemLower)) {
      copy.estimatedGrams = Math.round(copy.estimatedGrams * 1.5);
    }

    return copy;
  });

  if (
    extraRice &&
    !adjusted.some(
      (c) => c.enabled && /\b(nasi|rice|lontong|ketupat)\b/i.test(c.name)
    )
  ) {
    adjusted.push({
      id: "extra-rice-note",
      name: "Steamed White Rice",
      cookingMethod: "steamed",
      estimatedGrams: 120,
      enabled: true,
      source: "tkpi",
    });
  }

  return { adjustedComponents: adjusted, isNoSugar, isLessOil };
}

// ============================================================================
// MESIN HITUNG DETERMINISTIK MULTI-ITEM (8 KOMPONEN NUTRISI METRIK)
// ============================================================================
export function calculateMultiItemNutrition(params: {
  components: DetectedFoodComponent[];
  portionChoice?: string;
  poultryPart?: string | null;
  userNote?: string;
  hasDrink?: boolean;
  drinkGlasses?: number;
  drinkGlassSize?: "small" | "large";
  drinkName?: string;
  customFoods?: CustomFoodReference[];
}): MultiItemCalculationResult {
  const { adjustedComponents, isNoSugar, isLessOil } =
    applyCorrectionNoteToComponents(params.components, params.userNote);

  const activeComponents = adjustedComponents.filter(
    (c) => c.enabled && c.estimatedGrams > 0
  );

  const totalBaseGrams = activeComponents.reduce(
    (acc, c) => acc + c.estimatedGrams,
    0
  );
  const { multiplier } = parsePortionChoiceToMultiplier(
    params.portionChoice || "medium",
    totalBaseGrams
  );

  const totals: NutritionMetrics = {
    calories: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fiberG: 0,
    sugarG: 0,
    sodiumMg: 0,
    waterMl: 0,
  };

  let totalPriceIdr = 0;
  let hasAiFallback = false;
  const calculatedItems: CalculatedComponentResult[] = [];

  for (const comp of activeComponents) {
    const method = normalizeCookingMethod(comp.cookingMethod);
    const grams = Math.max(5, Math.round(comp.estimatedGrams * multiplier));
    const ratio = grams / 100;

    // 1. Cek Custom Foods user terlebih dahulu
    const customMatch = findCustomFoodMatch(comp.name, params.customFoods);
    // 2. Cek Tabel Referensi TKPI lokal (kecuali item sudah secara eksplisit berasal dari PostgreSQL catalog)
    const isCatalogSource =
      comp.source === "catalog" &&
      comp.per100gFallback &&
      Number.isFinite(Number(comp.per100gFallback.calories));
    const tkpiMatch =
      customMatch || isCatalogSource
        ? null
        : findTkpiFoodMatch(comp.name, method, params.poultryPart);

    let per100: NutritionMetrics;
    let source: "custom" | "tkpi" | "catalog" | "ai_estimate";
    let matchedName = comp.name;
    let includeOilPenalty = false;

    if (customMatch) {
      source = "custom";
      matchedName = customMatch.name;
      if (customMatch.basisUnit === "serving") {
        const refGrams = Math.max(20, customMatch.servingGrams || 100);
        const to100 = 100 / refGrams;
        per100 = {
          calories: customMatch.metrics.calories * to100,
          proteinG: customMatch.metrics.proteinG * to100,
          carbsG: customMatch.metrics.carbsG * to100,
          fatG: customMatch.metrics.fatG * to100,
          fiberG: customMatch.metrics.fiberG * to100,
          sugarG: customMatch.metrics.sugarG * to100,
          sodiumMg: customMatch.metrics.sodiumMg * to100,
          waterMl: customMatch.metrics.waterMl * to100,
        };
      } else {
        per100 = { ...customMatch.metrics };
      }
      totalPriceIdr += 8000;
    } else if (tkpiMatch) {
      source = "tkpi";
      matchedName = tkpiMatch.canonicalName;
      per100 = { ...tkpiMatch.per100g };
      includeOilPenalty =
        !tkpiMatch.alreadyIncludesCookingOil &&
        (method === "fried" || method === "stir_fried");
      totalPriceIdr += Math.round(
        tkpiMatch.estimatedPriceIdrPerServing *
          (grams / Math.max(20, tkpiMatch.defaultServingGrams))
      );
    } else if (isCatalogSource && comp.per100gFallback) {
      // 3. Data resmi dari PostgreSQL pelita_food_catalog (TKPI / USDA / CIQUAL / CREA / MEXT)
      source = "catalog";
      matchedName = comp.matchedCanonicalName || comp.name;
      const fb = comp.per100gFallback;
      per100 = {
        calories: Number(fb.calories) || 0,
        proteinG: Number(fb.proteinG) || 0,
        carbsG: Number(fb.carbsG) || 0,
        fatG: Number(fb.fatG) || 0,
        fiberG: Number(fb.fiberG) || 0,
        sugarG: Number(fb.sugarG) || 0,
        sodiumMg: Number(fb.sodiumMg) || 0,
        waterMl: Number(fb.waterMl) || 0,
      };
      totalPriceIdr += Math.round((grams / 100) * 6000);
    } else {
      // 4. Fallback ke estimasi per-100g dari AI Vision
      source = "ai_estimate";
      hasAiFallback = true;
      const fb = comp.per100gFallback || {};
      per100 = {
        calories: Number.isFinite(Number(fb.calories))
          ? Number(fb.calories)
          : 150,
        proteinG: Number.isFinite(Number(fb.proteinG))
          ? Number(fb.proteinG)
          : 7,
        carbsG: Number.isFinite(Number(fb.carbsG)) ? Number(fb.carbsG) : 16,
        fatG: Number.isFinite(Number(fb.fatG)) ? Number(fb.fatG) : 5,
        fiberG: Number.isFinite(Number(fb.fiberG)) ? Number(fb.fiberG) : 1.5,
        sugarG: Number.isFinite(Number(fb.sugarG)) ? Number(fb.sugarG) : 2,
        sodiumMg: Number.isFinite(Number(fb.sodiumMg))
          ? Number(fb.sodiumMg)
          : 220,
        waterMl: Number.isFinite(Number(fb.waterMl)) ? Number(fb.waterMl) : 0,
      };
      totalPriceIdr += Math.round((grams / 100) * 6000);
    }

    let extraFatPer100 = 0;
    if (includeOilPenalty && !isLessOil) {
      extraFatPer100 = method === "fried" ? 5.0 : 2.5;
    } else if (isLessOil && per100.fatG > 4) {
      per100 = {
        ...per100,
        fatG: per100.fatG * 0.7,
        calories: Math.max(0, per100.calories - per100.fatG * 0.3 * 9),
      };
    }

    const itemFat = round1((per100.fatG + extraFatPer100) * ratio);
    const itemCalories = Math.round(
      (per100.calories + extraFatPer100 * 9) * ratio
    );
    const itemSugar = isNoSugar ? 0 : round1(per100.sugarG * ratio);

    const itemMetrics: NutritionMetrics = {
      calories: Math.max(0, itemCalories),
      proteinG: Math.max(0, round1(per100.proteinG * ratio)),
      carbsG: Math.max(0, round1(per100.carbsG * ratio)),
      fatG: Math.max(0, itemFat),
      fiberG: Math.max(0, round1(per100.fiberG * ratio)),
      sugarG: Math.max(0, itemSugar),
      sodiumMg: Math.max(0, Math.round(per100.sodiumMg * ratio)),
      waterMl: Math.max(0, Math.round(per100.waterMl * ratio)),
    };

    totals.calories += itemMetrics.calories;
    totals.proteinG = round1(totals.proteinG + itemMetrics.proteinG);
    totals.carbsG = round1(totals.carbsG + itemMetrics.carbsG);
    totals.fatG = round1(totals.fatG + itemMetrics.fatG);
    totals.fiberG = round1(totals.fiberG + itemMetrics.fiberG);
    totals.sugarG = round1(totals.sugarG + itemMetrics.sugarG);
    totals.sodiumMg += itemMetrics.sodiumMg;
    totals.waterMl += itemMetrics.waterMl;

    calculatedItems.push({
      id: comp.id,
      name: comp.name,
      matchedName,
      cookingMethod: method,
      grams,
      source,
      metrics: itemMetrics,
    });
  }

  // Tambahkan minuman pendamping jika dipilih user di kartu klarifikasi
  const glasses = params.hasDrink
    ? Math.max(1, Number(params.drinkGlasses) || 1)
    : 0;
  if (params.hasDrink && glasses > 0) {
    const mlPerGlass = params.drinkGlassSize === "small" ? 200 : 350;
    const totalDrinkMl = glasses * mlPerGlass;
    const drinkMatch = findTkpiFoodMatch(
      params.drinkName || "Mineral Water",
      "beverage"
    );

    if (drinkMatch) {
      const drinkRatio = totalDrinkMl / 100;
      const drinkSugar = isNoSugar
        ? 0
        : round1(drinkMatch.per100g.sugarG * drinkRatio);
      const drinkCal = isNoSugar
        ? Math.max(
            0,
            Math.round(
              (drinkMatch.per100g.calories - drinkMatch.per100g.sugarG * 4) *
                drinkRatio
            )
          )
        : Math.round(drinkMatch.per100g.calories * drinkRatio);

      totals.calories += drinkCal;
      totals.proteinG = round1(
        totals.proteinG + drinkMatch.per100g.proteinG * drinkRatio
      );
      totals.carbsG = round1(
        totals.carbsG +
          (isNoSugar ? 0 : drinkMatch.per100g.carbsG * drinkRatio)
      );
      totals.fatG = round1(
        totals.fatG + drinkMatch.per100g.fatG * drinkRatio
      );
      totals.sugarG = round1(totals.sugarG + drinkSugar);
      totals.sodiumMg += Math.round(drinkMatch.per100g.sodiumMg * drinkRatio);
      totals.waterMl += Math.round(drinkMatch.per100g.waterMl * drinkRatio);
    } else {
      totals.waterMl += totalDrinkMl;
    }
  }

  const itemLabels = calculatedItems.map((it) => `${it.name} (${it.grams}g)`);
  const drinkSuffix =
    params.hasDrink && glasses > 0
      ? ` + ${glasses} ${
          params.drinkGlassSize === "small" ? "Small" : "Large"
        } Glass (${
          glasses * (params.drinkGlassSize === "small" ? 200 : 350)
        }ml)`
      : "";

  return {
    totals,
    estimatedPriceIdr: Math.max(2000, Math.round(totalPriceIdr / 500) * 500),
    components: calculatedItems,
    itemsSummary: `${itemLabels.join(", ")}${drinkSuffix}`,
    hasAiFallback,
  };
}
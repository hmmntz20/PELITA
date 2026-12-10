// scripts/seed-food-catalog.mjs
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ENV_PATH = path.join(ROOT_DIR, ".env");
const CATALOG_PATH = path.join(ROOT_DIR, "data", "pelita-food-catalog.json");

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error(`.env tidak ditemukan di ${ENV_PATH}`);
  }
  const lines = fs.readFileSync(ENV_PATH, "utf-8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^(?:export\s+)?DATABASE_URL\s*=\s*(.+)$/);
    if (match) {
      return match[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  throw new Error("DATABASE_URL tidak ditemukan di .env");
}

async function main() {
  if (!fs.existsSync(CATALOG_PATH)) {
    throw new Error(`File katalog tidak ditemukan: ${CATALOG_PATH}`);
  }

  console.log("-> Membaca", CATALOG_PATH);
  const rawItems = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf-8"));
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error("Isi pelita-food-catalog.json kosong atau bukan array.");
  }

  // Pastikan tidak ada duplikat ID dalam 1 batch INSERT
  const byId = new Map();
  for (const item of rawItems) {
    if (item?.id && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  const items = Array.from(byId.values());
  console.log(`-> Siap import ${items.length} entri unik ke PostgreSQL...`);

  const client = new pg.Client({ connectionString: loadDatabaseUrl() });
  await client.connect();

  try {
    await client.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS pelita_food_catalog (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        region TEXT NOT NULL,
        priority_rank INT NOT NULL DEFAULT 50,
        local_name TEXT NOT NULL,
        english_name TEXT NOT NULL,
        search_text TEXT NOT NULL,
        food_state TEXT NOT NULL DEFAULT 'cooked',
        category TEXT NOT NULL DEFAULT 'dish',
        default_serving_grams REAL NOT NULL DEFAULT 100,
        portions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        calories REAL NOT NULL DEFAULT 0,
        protein_g REAL NOT NULL DEFAULT 0,
        carbs_g REAL NOT NULL DEFAULT 0,
        fat_g REAL NOT NULL DEFAULT 0,
        fiber_g REAL,
        sugar_g REAL,
        sodium_mg REAL,
        water_ml REAL NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_pelita_food_catalog_trgm
        ON pelita_food_catalog USING GIN (search_text gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS idx_pelita_food_catalog_state_region
        ON pelita_food_catalog (food_state, region, priority_rank);
      CREATE INDEX IF NOT EXISTS idx_pelita_food_catalog_category
        ON pelita_food_catalog (category);
    `);

    await client.query("BEGIN");

    const BATCH_SIZE = 400;
    let processed = 0;

    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      const values = [];
      const placeholders = [];

      batch.forEach((it, idx) => {
        const base = idx * 19;
        const p = it.per100g || {};
        placeholders.push(
          `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}::jsonb, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15}, $${base + 16}, $${base + 17}, $${base + 18}, $${base + 19})`
        );
        values.push(
          String(it.id),
          String(it.source || "unknown"),
          String(it.region || "GLOBAL"),
          Number(it.priorityRank ?? 50),
          String(it.localName || ""),
          String(it.englishName || it.localName || ""),
          String(it.searchText || "").toLowerCase(),
          String(it.foodState || "cooked"),
          String(it.category || "dish"),
          Number(it.defaultServingGrams ?? 100),
          JSON.stringify(Array.isArray(it.portions) ? it.portions : []),
          Number(p.calories ?? 0),
          Number(p.proteinG ?? 0),
          Number(p.carbsG ?? 0),
          Number(p.fatG ?? 0),
          p.fiberG !== null && p.fiberG !== undefined ? Number(p.fiberG) : null,
          p.sugarG !== null && p.sugarG !== undefined ? Number(p.sugarG) : null,
          p.sodiumMg !== null && p.sodiumMg !== undefined ? Number(p.sodiumMg) : null,
          Number(p.waterMl ?? 0)
        );
      });

      await client.query(
        `
        INSERT INTO pelita_food_catalog (
          id, source, region, priority_rank, local_name, english_name, search_text,
          food_state, category, default_serving_grams, portions_json,
          calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, water_ml
        ) VALUES ${placeholders.join(", ")}
        ON CONFLICT (id) DO UPDATE SET
          source = EXCLUDED.source,
          region = EXCLUDED.region,
          priority_rank = EXCLUDED.priority_rank,
          local_name = EXCLUDED.local_name,
          english_name = EXCLUDED.english_name,
          search_text = EXCLUDED.search_text,
          food_state = EXCLUDED.food_state,
          category = EXCLUDED.category,
          default_serving_grams = EXCLUDED.default_serving_grams,
          portions_json = EXCLUDED.portions_json,
          calories = EXCLUDED.calories,
          protein_g = EXCLUDED.protein_g,
          carbs_g = EXCLUDED.carbs_g,
          fat_g = EXCLUDED.fat_g,
          fiber_g = EXCLUDED.fiber_g,
          sugar_g = EXCLUDED.sugar_g,
          sodium_mg = EXCLUDED.sodium_mg,
          water_ml = EXCLUDED.water_ml,
          updated_at = NOW();
        `,
        values
      );

      processed += batch.length;
      if (processed % 4000 === 0 || processed === items.length) {
        console.log(`   Progres seed: ${processed}/${items.length}`);
      }
    }

    await client.query("COMMIT");

    const stats = await client.query(`
      SELECT source, region, COUNT(*)::int AS total
      FROM pelita_food_catalog
      GROUP BY source, region
      ORDER BY MIN(priority_rank), source;
    `);

    console.log("\n=== SEED POSTGRESQL SELESAI ===");
    console.table(stats.rows);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("[SEED ERROR]", err);
  process.exit(1);
});
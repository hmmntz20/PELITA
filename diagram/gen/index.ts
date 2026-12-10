#!/usr/bin/env node
/**
 * diagram/gen/index.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Main entry point for all PELITA diagram generators.
 *
 * Usage:
 *   npx tsx diagram/gen/index.ts                        # generate all diagrams
 *   npx tsx diagram/gen/index.ts --type class           # class diagram only
 *   npx tsx diagram/gen/index.ts --type er              # ER diagram only
 *   npx tsx diagram/gen/index.ts --type usecase         # use case diagram only
 *   npx tsx diagram/gen/index.ts --type sequence        # all sequence diagrams
 *   npx tsx diagram/gen/index.ts --type activity        # all activity diagrams
 *   npx tsx diagram/gen/index.ts --type state           # all state diagrams
 *   npx tsx diagram/gen/index.ts --type architecture    # all architecture diagrams
 *   npx tsx diagram/gen/index.ts --type sequence --id login  # specific sequence
 *   npx tsx diagram/gen/index.ts --no-png               # skip PNG export
 *   npx tsx diagram/gen/index.ts --no-svg               # skip SVG export
 *   npx tsx diagram/gen/index.ts --scale 3              # PNG scale 3x
 *   npx tsx diagram/gen/index.ts --theme zinc-dark      # choose theme
 */

const args = process.argv.slice(2);
const hasFlag = (f: string) => args.includes(f);
const getArg = (f: string): string | null => {
  const i = args.indexOf(f);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : null;
};

const TYPE = getArg("--type") ?? "all";
const FILTER_ID = getArg("--id");
const SCHEMA_PATH = getArg("--schema") ?? "prisma/schema.prisma";
const CONFIG_PATH = getArg("--config") ?? "diagram/gen/config.json";
const OUT_DIR = getArg("--out") ?? "diagram/docs";
const THEME_NAME = getArg("--theme") ?? "zinc-dark";
const SCALE = Math.max(1, Math.min(4, Number(getArg("--scale") ?? "2") || 2));
const SKIP_PNG = hasFlag("--no-png");
const SKIP_SVG = hasFlag("--no-svg");

const VALID_TYPES = ["all", "class", "er", "usecase", "sequence", "activity", "state", "architecture"];

async function main() {
  const startTime = Date.now();

  if (!VALID_TYPES.includes(TYPE)) {
    console.error(`❌  Unknown type: "${TYPE}". Options: ${VALID_TYPES.join(", ")}`);
    process.exit(1);
  }

  console.log(`\n╔════════════════════════════════════════════════════╗`);
  console.log(`║   PELITA — Diagram Generator                       ║`);
  console.log(`╚════════════════════════════════════════════════════╝`);
  console.log(`  Type   : ${TYPE === "all" ? "all diagrams" : TYPE}`);
  console.log(`  Output : ${OUT_DIR}/<category>/`);
  console.log(`  Theme  : ${THEME_NAME} | Scale: ${SCALE}x | PNG: ${SKIP_PNG ? "off" : "on"} | SVG: ${SKIP_SVG ? "off" : "on"}\n`);

  const baseOpts = {
    configPath: CONFIG_PATH,
    themeName: THEME_NAME as any,
    scale: SCALE,
    skipPng: SKIP_PNG,
    skipSvg: SKIP_SVG,
  };

  // Class Diagram → diagram/docs/class/
  if (TYPE === "all" || TYPE === "class") {
    const { generateClassDiagram } = await import("./class.js");
    await generateClassDiagram({
      ...baseOpts,
      schemaPath: SCHEMA_PATH,
      outBase: `${OUT_DIR}/class/class-diagram`,
    });
  }

  // ER Diagram → diagram/docs/er/
  if (TYPE === "all" || TYPE === "er") {
    const { generateErDiagram } = await import("./er.js");
    await generateErDiagram({
      ...baseOpts,
      schemaPath: SCHEMA_PATH,
      outBase: `${OUT_DIR}/er/er-diagram`,
    });
  }

  // Use Case Diagram → diagram/docs/usecase/
  if (TYPE === "all" || TYPE === "usecase") {
    const { generateUseCaseDiagram } = await import("./usecase.js");
    await generateUseCaseDiagram({
      ...baseOpts,
      outBase: `${OUT_DIR}/usecase/usecase-diagram`,
    });
  }

  // Sequence Diagrams → diagram/docs/sequence/
  if (TYPE === "all" || TYPE === "sequence") {
    const { generateSequenceDiagrams } = await import("./sequence.js");
    await generateSequenceDiagrams({
      ...baseOpts,
      outDir: `${OUT_DIR}/sequence`,
      filterId: FILTER_ID,
    });
  }

  // Activity Diagrams → diagram/docs/activity/
  if (TYPE === "all" || TYPE === "activity") {
    const { generateActivityDiagrams } = await import("./activity.js");
    await generateActivityDiagrams({
      ...baseOpts,
      outDir: `${OUT_DIR}/activity`,
      filterId: FILTER_ID,
    });
  }

  // State Diagrams → diagram/docs/state/
  if (TYPE === "all" || TYPE === "state") {
    const { generateStateDiagrams } = await import("./state.js");
    await generateStateDiagrams({
      ...baseOpts,
      outDir: `${OUT_DIR}/state`,
      filterId: FILTER_ID,
    });
  }

  // Architecture Diagrams → diagram/docs/architecture/
  if (TYPE === "all" || TYPE === "architecture") {
    const { generateArchitectureDiagrams } = await import("./architecture.js");
    await generateArchitectureDiagrams({
      ...baseOpts,
      outDir: `${OUT_DIR}/architecture`,
      filterId: FILTER_ID,
    });
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`╔════════════════════════════════════════════════════╗`);
  console.log(`║   ✅  Done in ${elapsed}s`);
  console.log(`║   📁  Output: ${OUT_DIR}/<category>/`);
  console.log(`╚════════════════════════════════════════════════════╝\n`);
}

main().catch((err) => {
  console.error("\n❌  Generator failed:", err);
  process.exit(1);
});

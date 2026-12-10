#!/usr/bin/env node
/**
 * diagram/gen/er.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * ER Diagram Generator — auto-generate dari prisma/schema.prisma
 * Menggunakan notasi `erDiagram` Mermaid (lebih fokus ke entitas & relasi DB)
 *
 * Penggunaan:
 *   npx tsx diagram/gen/er.ts
 *   npx tsx diagram/gen/er.ts --schema prisma/schema.prisma --no-png
 */

import * as fs from "fs";
import * as path from "path";
import type { ThemeName } from "beautiful-mermaid";
import {
  parsePrismaSchema,
  toDefaultClassName,
  PRISMA_SCALARS,
  type ParsedModel,
  type ParsedField,
} from "./lib/prisma-parser.js";
import { generateMarkdown, writeOutputs } from "./lib/core.js";

// ─── CLI ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const hasFlag = (f: string) => args.includes(f);
const getArg = (f: string): string | null => {
  const i = args.indexOf(f);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : null;
};

const SCHEMA_PATH = getArg("--schema") ?? "prisma/schema.prisma";
const CONFIG_PATH = getArg("--config") ?? "diagram/gen/config.json";
const OUT_BASE = getArg("--out") ?? "diagram/docs/er-diagram";
const THEME_NAME = (getArg("--theme") ?? "zinc-dark") as ThemeName;
const SCALE = Math.max(1, Math.min(4, Number(getArg("--scale") ?? "2") || 2));
const SKIP_PNG = hasFlag("--no-png");
const SKIP_SVG = hasFlag("--no-svg");

// ─── ER Config ────────────────────────────────────────────────────────────────
interface ErConfig {
  title?: string;
  classNames?: Record<string, string>;
  /** Model yang dieksklusi dari ER diagram */
  exclude?: string[];
}

function loadConfig(configPath: string): ErConfig {
  if (!fs.existsSync(configPath)) return {};
  const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return (raw.er ?? { title: raw.title, classNames: raw.classNames }) as ErConfig;
}

// ─── Mermaid ER Generator ────────────────────────────────────────────────────

/** Map Prisma scalar → ER type singkat */
const ER_TYPE_MAP: Record<string, string> = {
  String: "string",
  Int: "int",
  Boolean: "boolean",
  DateTime: "datetime",
  Decimal: "decimal",
  Json: "json",
  Float: "float",
  BigInt: "bigint",
  Bytes: "bytes",
  UUID: "uuid",
};

function toErType(field: ParsedField): string {
  const base = ER_TYPE_MAP[field.type] ?? field.type.toLowerCase();
  return field.array ? `${base}[]` : base;
}

function generateErMermaid(
  models: Map<string, ParsedModel>,
  cfg: ErConfig
): string {
  const lines: string[] = ["erDiagram"];
  const excluded = new Set(cfg.exclude ?? []);

  const resolveClass = (raw: string) =>
    cfg.classNames?.[raw] ?? toDefaultClassName(raw);

  // Entitas & atribut
  for (const [rawName, model] of models.entries()) {
    if (excluded.has(rawName)) continue;
    const className = resolveClass(rawName);
    lines.push(`    ${className} {`);

    for (const f of model.fields) {
      if (f.isRelation) continue; // relasi ditangani sebagai edges
      const erType = f.type === "UUID" ? "uuid" : ER_TYPE_MAP[f.type] ?? f.type.toLowerCase();
      const pk = f.name === "id" ? " PK" : model.fkFields.has(f.name) ? " FK" : "";
      lines.push(`        ${erType} ${f.name}${pk}`);
    }

    lines.push(`    }`);
  }

  // Relasi (FK-based)
  const seenPairs = new Set<string>();
  for (const [childRaw, childModel] of models.entries()) {
    if (excluded.has(childRaw)) continue;
    for (const field of childModel.fields) {
      if (!field.isRelation || !field.rawLine.includes("@relation") || !field.rawLine.includes("fields:")) continue;

      const parentRaw = field.type;
      if (parentRaw === childRaw || excluded.has(parentRaw)) continue;
      if (!models.has(parentRaw)) continue;

      const fromCls = resolveClass(parentRaw);
      const toCls = resolveClass(childRaw);
      const pairKey = `${fromCls}--${toCls}:${field.name}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const parentModel = models.get(parentRaw)!;
      const relNameMatch = field.rawLine.match(/@relation\("([^"]+)"/);
      const inverseField = parentModel.fields.find((pf) => {
        if (pf.type !== childRaw) return false;
        if (relNameMatch) return pf.rawLine.includes(`"${relNameMatch[1]}"`);
        return true;
      });

      const isOptional = field.optional;
      const isMany = inverseField?.array ?? true;

      // Notasi ER: ||--o{ (one-to-many), ||--|| (one-to-one)
      const leftSide = "||";
      const rightSide = isOptional ? "o|" : isMany ? "}o" : "||";
      const verb = field.name.replace(/_id$/, "").replace(/_/g, " ");

      lines.push(`    ${fromCls} ${leftSide}--${rightSide} ${toCls} : "${verb}"`);
    }
  }

  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export async function generateErDiagram(opts?: {
  schemaPath?: string;
  configPath?: string;
  outBase?: string;
  themeName?: ThemeName;
  scale?: number;
  skipPng?: boolean;
  skipSvg?: boolean;
}): Promise<void> {
  const schemaPath = opts?.schemaPath ?? SCHEMA_PATH;
  const configPath = opts?.configPath ?? CONFIG_PATH;
  const outBase = opts?.outBase ?? OUT_BASE;
  const themeName = opts?.themeName ?? THEME_NAME;
  const scale = opts?.scale ?? SCALE;
  const skipPng = opts?.skipPng ?? SKIP_PNG;
  const skipSvg = opts?.skipSvg ?? SKIP_SVG;

  const cfg = loadConfig(configPath);
  const title = cfg.title ?? path.basename(process.cwd());

  console.log(`\n🗄️   ER Diagram Generator`);
  console.log(`    Title  : ${title}`);
  console.log(`    Schema : ${schemaPath}\n`);

  if (!fs.existsSync(schemaPath)) {
    console.error(`❌  Schema tidak ditemukan: ${schemaPath}`);
    process.exit(1);
  }

  const { models } = parsePrismaSchema(schemaPath);
  const mermaidCode = generateErMermaid(models, cfg);

  const mdPath = `${outBase}.md`;
  const svgPath = `${outBase}.svg`;
  const pngPath = `${outBase}.png`;
  const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

  const markdown = generateMarkdown(mermaidCode, {
    diagramType: "ER Diagram",
    title,
    sourceNote: `\`${schemaPath}\``,
    notation: "Mermaid `erDiagram`",
    themeName,
    pngRelPath,
    legend: [
      `| Notasi | Arti |`,
      `|:---|:---|`,
      `| \`PK\` | Primary Key |`,
      `| \`FK\` | Foreign Key |`,
      `| \`||\` | Exactly one |`,
      `| \`}o\` | Zero or many |`,
      `| \`o|\` | Zero or one |`,
    ],
  });

  await writeOutputs(mermaidCode, markdown, { mdPath, svgPath, pngPath }, { themeName, scale, skipSvg, skipPng });
  console.log(`    Total  : ${models.size} entitas\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateErDiagram().catch((err) => {
    console.error("❌  Gagal:", err);
    process.exit(1);
  });
}

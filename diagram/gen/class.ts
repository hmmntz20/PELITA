#!/usr/bin/env node
/**
 * diagram/gen/class.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Class Diagram Generator — auto-generate dari prisma/schema.prisma
 *
 * Penggunaan:
 *   npx tsx diagram/gen/class.ts
 *   npx tsx diagram/gen/class.ts --schema prisma/schema.prisma
 *   npx tsx diagram/gen/class.ts --keep-fk --no-png --theme zinc-dark
 */

import * as fs from "fs";
import * as path from "path";
import type { ThemeName } from "beautiful-mermaid";
import {
  parsePrismaSchema,
  toDefaultClassName,
  PRISMA_SCALARS,
  type ParsedModel,
} from "./lib/prisma-parser.js";
import { generateMarkdown, writeOutputs } from "./lib/core.js";

// ─── CLI Arguments ────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const hasFlag = (flag: string) => args.includes(flag);
const getArg = (flag: string): string | null => {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null;
};

const SCHEMA_PATH = getArg("--schema") ?? "prisma/schema.prisma";
const CONFIG_PATH = getArg("--config") ?? "diagram/gen/config.json";
const OUT_BASE = getArg("--out") ?? "diagram/docs/class-diagram";
const THEME_NAME = (getArg("--theme") ?? "zinc-dark") as ThemeName;
const SCALE = Math.max(1, Math.min(4, Number(getArg("--scale") ?? "2") || 2));
const SKIP_PNG = hasFlag("--no-png");
const SKIP_SVG = hasFlag("--no-svg");
const KEEP_FK = hasFlag("--keep-fk");
const IGNORE_CONFIG = hasFlag("--no-config");

// ─── Types ────────────────────────────────────────────────────────────────────
interface ServiceClass {
  name: string;
  stereotype: string;
  attributes: string[];
  methods: string[];
}

interface ExtraRelation {
  from: string;
  to: string;
  fromCard?: string;
  toCard?: string;
  label?: string;
  sym: "*--" | "o--" | "-->" | "..>" | "<|--" | "<|..";
}

interface ClassDiagramConfig {
  title?: string;
  classNames?: Record<string, string>;
  classOrder?: string[];
  extraMethods?: Record<string, string[]>;
  serviceClasses?: ServiceClass[];
  relationLabels?: Record<string, string>;
  extraRelations?: ExtraRelation[];
}

interface RelationEdge {
  from: string;
  to: string;
  fromCard: string;
  toCard: string;
  label: string;
  sym: "*--" | "o--" | "-->" | "..>" | "<|--" | "<|..";
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function loadConfig(configPath: string): ClassDiagramConfig {
  if (IGNORE_CONFIG || !fs.existsSync(configPath)) return {};
  const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return (raw.class ?? raw) as ClassDiagramConfig;
}

function resolveClassName(rawName: string, cfg: ClassDiagramConfig): string {
  return cfg.classNames?.[rawName] ?? toDefaultClassName(rawName);
}

function inferRelations(
  models: Map<string, ParsedModel>,
  cfg: ClassDiagramConfig
): RelationEdge[] {
  const edges: RelationEdge[] = [];
  const seenPairs = new Set<string>();

  for (const [childRaw, childModel] of models.entries()) {
    for (const field of childModel.fields) {
      if (!field.isRelation) continue;
      if (!field.rawLine.includes("@relation") || !field.rawLine.includes("fields:")) continue;

      const parentRaw = field.type;
      if (parentRaw === childRaw) continue;

      const parentModel = models.get(parentRaw);
      if (!parentModel) continue;

      const fromCls = resolveClassName(parentRaw, cfg);
      const toCls = resolveClassName(childRaw, cfg);
      const pairKey = `${fromCls}->${toCls}:${field.name}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const hasCascade = /onDelete:\s*Cascade/.test(field.rawLine);
      const parentCard = field.optional ? "0..1" : "1";

      const relNameMatch = field.rawLine.match(/@relation\("([^"]+)"/);
      const inverseField = parentModel.fields.find((pf) => {
        if (pf.type !== childRaw) return false;
        if (relNameMatch) return pf.rawLine.includes(`"${relNameMatch[1]}"`);
        return true;
      });
      const childCard = inverseField && !inverseField.array ? "0..1" : "0..*";

      const sym: "*--" | "o--" = hasCascade ? "*--" : "o--";
      const customLabel =
        cfg.relationLabels?.[`${fromCls}->${toCls}`] ?? (hasCascade ? "has" : "references");

      edges.push({ from: fromCls, to: toCls, fromCard: parentCard, toCard: childCard, label: customLabel, sym });
    }
  }

  return edges;
}

// ─── Mermaid Generator ────────────────────────────────────────────────────────

function generateMermaid(
  models: Map<string, ParsedModel>,
  enums: Array<{ name: string; values: string[] }>,
  cfg: ClassDiagramConfig
): string {
  const lines: string[] = ["classDiagram"];

  const configured = (cfg.classOrder ?? []).filter((m) => models.has(m));
  const remaining = [...models.keys()].filter((m) => !configured.includes(m));
  const orderedModels = [...configured, ...remaining];

  for (const rawName of orderedModels) {
    const model = models.get(rawName);
    if (!model) continue;

    const className = resolveClassName(rawName, cfg);
    const methods = cfg.extraMethods?.[rawName] ?? [];

    lines.push(`    class ${className} {`);
    for (const f of model.fields) {
      if (f.isRelation) continue;
      if (!KEEP_FK && model.fkFields.has(f.name)) {
        const isSelfRefFk = model.fields.some(
          (rf) => rf.isRelation && rf.type === rawName && rf.rawLine.includes(f.name)
        );
        if (!isSelfRefFk) continue;
      }
      const vis = f.isPrivate ? "-" : "+";
      const arr = f.array ? "[]" : "";
      lines.push(`        ${vis}${f.type}${arr} ${f.name}`);
    }
    for (const mt of methods) {
      lines.push(`        +${mt}`);
    }
    lines.push(`    }`);
  }

  for (const en of enums) {
    lines.push(`    class ${en.name} {`);
    lines.push(`        <<Enumeration>>`);
    for (const val of en.values) lines.push(`        ${val}`);
    lines.push(`    }`);
  }

  for (const svc of cfg.serviceClasses ?? []) {
    lines.push(`    class ${svc.name} {`);
    lines.push(`        <<${svc.stereotype}>>`);
    for (const attr of svc.attributes) lines.push(`        ${attr}`);
    for (const mt of svc.methods) lines.push(`        ${mt}`);
    lines.push(`    }`);
  }

  const autoRelations = inferRelations(models, cfg);
  const allRelations: RelationEdge[] = [
    ...autoRelations,
    ...(cfg.extraRelations ?? []).map((r) => ({
      from: r.from, to: r.to,
      fromCard: r.fromCard ?? "", toCard: r.toCard ?? "",
      label: r.label ?? "", sym: r.sym,
    })),
  ];

  lines.push("");
  for (const r of allRelations) {
    const cardFrom = r.fromCard ? ` "${r.fromCard}"` : "";
    const cardTo = r.toCard ? ` "${r.toCard}"` : "";
    const labelSuffix = r.label ? ` : ${r.label}` : "";
    lines.push(`    ${r.from}${cardFrom} ${r.sym}${cardTo} ${r.to}${labelSuffix}`);
  }

  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export async function generateClassDiagram(opts?: {
  schemaPath?: string;
  configPath?: string;
  outBase?: string;
  themeName?: ThemeName;
  scale?: number;
  skipPng?: boolean;
  skipSvg?: boolean;
  keepFk?: boolean;
  ignoreConfig?: boolean;
}): Promise<void> {
  const schemaPath = opts?.schemaPath ?? SCHEMA_PATH;
  const configPath = opts?.configPath ?? CONFIG_PATH;
  const outBase = opts?.outBase ?? OUT_BASE;
  const themeName = opts?.themeName ?? THEME_NAME;
  const scale = opts?.scale ?? SCALE;
  const skipPng = opts?.skipPng ?? SKIP_PNG;
  const skipSvg = opts?.skipSvg ?? SKIP_SVG;

  const { THEMES } = await import("beautiful-mermaid");
  const theme = THEMES[themeName] ?? THEMES["zinc-dark"];
  const cfg = loadConfig(configPath);
  const title = cfg.title ?? path.basename(process.cwd());

  console.log(`\n🎨  Class Diagram Generator`);
  console.log(`    Title  : ${title}`);
  console.log(`    Schema : ${schemaPath}`);
  console.log(`    Theme  : ${themeName} (${theme.bg}) | Scale: ${scale}x\n`);

  if (!fs.existsSync(schemaPath)) {
    console.error(`❌  Schema tidak ditemukan: ${schemaPath}`);
    process.exit(1);
  }

  const { models, enums } = parsePrismaSchema(schemaPath);
  const mermaidCode = generateMermaid(models, enums, cfg);

  const mdPath = `${outBase}.md`;
  const svgPath = `${outBase}.svg`;
  const pngPath = `${outBase}.png`;
  const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

  const markdown = generateMarkdown(mermaidCode, {
    diagramType: "Class Diagram",
    title,
    sourceNote: `\`${schemaPath}\``,
    themeName,
    pngRelPath,
    legend: [
      `| Sintaks | Bentuk Garis & Panah | Jenis Relasi | Arti |`,
      `|:---:|:---|:---|:---|`,
      `| \`*--\` | \`♦──────>\` | **Komposisi** | Parent memiliki penuh Child (\`onDelete: Cascade\`) |`,
      `| \`o--\` | \`◇──────>\` | **Agregasi** | Relasi referensial; Child bisa hidup mandiri |`,
      `| \`-->\` | \`──────▶\` | **Asosiasi** | Hubungan struktural langsung |`,
      `| \`..\`> | \`- - - - >\` | **Dependency** | Ketergantungan sementara (Service memakai Entity) |`,
      `| \`<|--\` | \`──────▷\` | **Inheritance** | Pewarisan kelas |`,
      `| \`+\` / \`-\` | Visibility | **Akses** | \`+\` Public, \`-\` Private (field sensitif) |`,
    ],
  });

  await writeOutputs(mermaidCode, markdown, { mdPath, svgPath, pngPath }, { themeName, scale, skipSvg, skipPng });
  console.log(`    Total  : ${models.size} model, ${enums.length} enum\n`);
}

// Run standalone
if (import.meta.url === `file://${process.argv[1]}`) {
  generateClassDiagram().catch((err) => {
    console.error("❌  Gagal:", err);
    process.exit(1);
  });
}

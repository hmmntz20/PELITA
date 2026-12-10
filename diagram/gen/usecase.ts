#!/usr/bin/env node
/**
 * diagram/gen/usecase.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Use Case & Use Case Realization Diagram Generator — dari diagram/gen/config.json
 * Menghasilkan 2 diagram sekaligus:
 *   1. Use Case Diagram (SRS)         → <outBase>.{md,svg,png}
 *   2. Diagram Realisasi Use Case (SDD)→ <dir>/<fileName>.{md,svg,png}
 *
 * Penggunaan:
 *   npx tsx diagram/gen/usecase.ts
 *   npx tsx diagram/gen/usecase.ts --theme zinc-light
 *   npx tsx diagram/gen/usecase.ts --only srs
 *   npx tsx diagram/gen/usecase.ts --only sdd
 *   npx tsx diagram/gen/usecase.ts --no-png
 */

import * as fs from "fs";
import * as path from "path";
import type { ThemeName } from "beautiful-mermaid";
import { generateMarkdown, writeOutputs } from "./lib/core.js";

// ─── CLI ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const hasFlag = (f: string) => args.includes(f);
const getArg = (f: string): string | null => {
  const i = args.indexOf(f);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : null;
};

const CONFIG_PATH = getArg("--config") ?? "diagram/gen/config.json";
const OUT_BASE = getArg("--out") ?? "diagram/docs/usecase/usecase-diagram";
const THEME_NAME = (getArg("--theme") ?? "zinc-dark") as ThemeName;
const SCALE = Math.max(1, Math.min(4, Number(getArg("--scale") ?? "2") || 2));
const SKIP_PNG = hasFlag("--no-png");
const SKIP_SVG = hasFlag("--no-svg");
const ONLY_TARGET = getArg("--only") as "srs" | "sdd" | null;

// ─── Types ────────────────────────────────────────────────────────────────────

interface Actor {
  id: string;
  label: string;
  subtitle?: string;
  position?: "left" | "right";
}

interface UseCase {
  id: string;
  label: string;
  actors: string[];        // actor ids yang berinteraksi langsung
  includes?: string[];     // base -.->|«include»| included
  extends?: string[];      // extension -.->|«extend»| base
}

interface RealizationSubsystem {
  id: string;
  name: string;
  detail?: string;
  usecases: string[];      // daftar use case id yang direalisasikan subsistem ini
}

interface UseCaseRealizationConfig {
  fileName?: string;
  title?: string;
  useCaseGroupLabel?: string;
  subsystemGroupLabel?: string;
  subsystems: RealizationSubsystem[];
}

interface UseCaseConfig {
  title?: string;
  systemName?: string;
  actors: Actor[];
  usecases: UseCase[];
  realization?: UseCaseRealizationConfig;
}

// ─── Load Config ─────────────────────────────────────────────────────────────

function loadConfig(configPath: string): UseCaseConfig {
  if (!fs.existsSync(configPath)) {
    console.error(`❌  Config tidak ditemukan: ${configPath}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return raw.usecase as UseCaseConfig;
}

// ─── Mermaid Generators ───────────────────────────────────────────────────────

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function formatActorNode(actor: Actor): string {
  const id = sanitizeId(actor.id);
  const label = actor.subtitle
    ? `«actor»\\n${actor.label}\\n${actor.subtitle}`
    : `«actor»\\n${actor.label}`;
  return `    ${id}["${label}"]`;
}

function formatSubsystemNode(sub: RealizationSubsystem): string {
  const id = sanitizeId(sub.id);
  const label = sub.detail
    ? `«subsystem»\\n${sub.name}\\n${sub.detail}`
    : `«subsystem»\\n${sub.name}`;
  return `        ${id}["${label}"]`;
}

/** 1. Generator Use Case Diagram (SRS — Black-box) */
function generateUseCaseMermaid(cfg: UseCaseConfig): string {
  const lines: string[] = ["flowchart LR"];
  const systemName = cfg.systemName ?? "Sistem PELITA";

  const leftActors = cfg.actors.filter((a) => a.position !== "right");
  const rightActors = cfg.actors.filter((a) => a.position === "right");
  const rightActorIds = new Set(rightActors.map((a) => a.id));

  for (const actor of leftActors) {
    lines.push(formatActorNode(actor));
  }
  lines.push("");

  lines.push(`    subgraph SystemBoundary["${systemName}"]`);
  for (const uc of cfg.usecases) {
    lines.push(`        ${sanitizeId(uc.id)}(["${uc.label}"])`);
  }
  lines.push(`    end`);
  lines.push("");

  if (rightActors.length > 0) {
    for (const actor of rightActors) {
      lines.push(formatActorNode(actor));
    }
    lines.push("");
  }

  for (const uc of cfg.usecases) {
    const ucId = sanitizeId(uc.id);
    for (const actorId of uc.actors) {
      const aId = sanitizeId(actorId);
      if (rightActorIds.has(actorId)) {
        lines.push(`    ${ucId} --- ${aId}`);
      } else {
        lines.push(`    ${aId} --- ${ucId}`);
      }
    }
  }

  lines.push("");

  for (const uc of cfg.usecases) {
    const ucId = sanitizeId(uc.id);
    for (const incId of uc.includes ?? []) {
      lines.push(`    ${ucId} -.->|«include»| ${sanitizeId(incId)}`);
    }
    for (const extId of uc.extends ?? []) {
      lines.push(`    ${ucId} -.->|«extend»| ${sanitizeId(extId)}`);
    }
  }

  return lines.join("\n");
}

/** 2. Generator Diagram Realisasi Use Case (SDD — White-box / Subsistem BCE) */
function generateRealizationMermaid(cfg: UseCaseConfig): string {
  const real = cfg.realization!;
  const lines: string[] = ["flowchart LR"];

  const ucGroupLabel = real.useCaseGroupLabel ?? "Use Case Sistem PELITA (SRS)";
  const subGroupLabel =
    real.subsystemGroupLabel ?? "Subsistem Layanan Perancangan (SDD — Pola BCE)";

  // Kiri: Aktor di luar batas sistem (otomatis jadi stickman via core.ts)
  for (const actor of cfg.actors) {
    lines.push(formatActorNode(actor));
  }
  lines.push("");

  // Tengah: 10 Use Case (SRS)
  lines.push(`    subgraph UseCases["${ucGroupLabel}"]`);
  for (const uc of cfg.usecases) {
    lines.push(`        ${sanitizeId(uc.id)}(["${uc.label}"])`);
  }
  lines.push(`    end`);
  lines.push("");

  // Kanan: 7 Subsistem Layanan Perancangan (SDD)
  lines.push(`    subgraph Subsystems["${subGroupLabel}"]`);
  for (const sub of real.subsystems) {
    lines.push(formatSubsystemNode(sub));
  }
  lines.push(`    end`);
  lines.push("");

  // Relasi Asosiasi: Aktor --- Use Case
  for (const uc of cfg.usecases) {
    const ucId = sanitizeId(uc.id);
    for (const actorId of uc.actors) {
      lines.push(`    ${sanitizeId(actorId)} --- ${ucId}`);
    }
  }
  lines.push("");

  // Relasi Realisasi: Use Case -.->|«realized by»| Subsistem
  for (const sub of real.subsystems) {
    const subId = sanitizeId(sub.id);
    for (const ucId of sub.usecases) {
      lines.push(`    ${sanitizeId(ucId)} -.->|«realized by»| ${subId}`);
    }
  }

  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export async function generateUseCaseDiagram(opts?: {
  configPath?: string;
  outBase?: string;
  themeName?: ThemeName;
  scale?: number;
  skipPng?: boolean;
  skipSvg?: boolean;
  only?: "srs" | "sdd" | null;
}): Promise<void> {
  const configPath = opts?.configPath ?? CONFIG_PATH;
  const outBase = opts?.outBase ?? OUT_BASE;
  const themeName = opts?.themeName ?? THEME_NAME;
  const scale = opts?.scale ?? SCALE;
  const skipPng = opts?.skipPng ?? SKIP_PNG;
  const skipSvg = opts?.skipSvg ?? SKIP_SVG;
  const only = opts?.only ?? ONLY_TARGET;

  const cfg = loadConfig(configPath);
  const outDir = path.dirname(outBase);

  console.log(`\n🎭  Use Case & Realization Diagram Generator`);
  console.log(`    Config : ${configPath}\n`);

  // ── 1. Use Case Diagram (SRS) ──────────────────────────────────────────────
  if (!only || only === "srs") {
    const title = cfg.title ?? "Use Case Diagram";
    console.log(`  ► [SRS] ${title}`);

    const mermaidCode = generateUseCaseMermaid(cfg);
    const mdPath = `${outBase}.md`;
    const svgPath = `${outBase}.svg`;
    const pngPath = `${outBase}.png`;
    const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

    const markdown = generateMarkdown(mermaidCode, {
      diagramType: "Use Case Diagram",
      title,
      sourceNote: `\`${configPath}\``,
      notation: "Mermaid `flowchart LR` (UML 2.5)",
      themeName,
      pngRelPath,
      legend: [
        `| Element | Meaning |`,
        `|:---|:---|`,
        `| **Stickman Aktor** | Aktor di luar batas sistem yang berinteraksi dengan PELITA |`,
        `| **Kotak Sistem** | System Boundary — ruang lingkup Sistem PELITA |`,
        `| **Oval** | Use Case — fungsionalitas utama sistem (UC-01 s.d. UC-10) |`,
        `| **───** | Association — interaksi antara Aktor dan Use Case |`,
        `| **- - - ▶ \`«include»\`** | Use Case utama selalu menyertakan sub-Use Case target |`,
        `| **- - - ▶ \`«extend»\`** | Use Case opsional memperluas perilaku Use Case target |`,
      ],
    });

    await writeOutputs(
      mermaidCode,
      markdown,
      { mdPath, svgPath, pngPath },
      { themeName, scale, skipSvg, skipPng }
    );
    console.log(`    Total  : ${cfg.actors.length} aktor, ${cfg.usecases.length} use case\n`);
  }

  // ── 2. Diagram Realisasi Use Case (SDD) ────────────────────────────────────
  if ((!only || only === "sdd") && cfg.realization) {
    const real = cfg.realization;
    const realTitle = real.title ?? "Diagram Realisasi Use Case";
    const realBase = path.join(outDir, real.fileName ?? "usecase-realization");

    console.log(`  ► [SDD] ${realTitle}`);

    const mermaidCode = generateRealizationMermaid(cfg);
    const mdPath = `${realBase}.md`;
    const svgPath = `${realBase}.svg`;
    const pngPath = `${realBase}.png`;
    const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

    const markdown = generateMarkdown(mermaidCode, {
      diagramType: "Use Case Realization Diagram",
      title: realTitle,
      sourceNote: `\`${configPath}\` (section \`usecase.realization\`)`,
      notation: "Mermaid `flowchart LR` (UML 2.5 — BCE Subsystem Realization)",
      themeName,
      pngRelPath,
      legend: [
        `| Element | Meaning |`,
        `|:---|:---|`,
        `| **Stickman Aktor** | Aktor pengguna yang memicu Use Case |`,
        `| **Oval** | Use Case fungsional dari dokumen SKPL/SRS (UC-01 s.d. UC-10) |`,
        `| **Kotak \`«subsystem»\`** | Subsistem layanan perancangan (Boundary–Controller–Entity) pada DPPL/SDD |`,
        `| **───** | Association — interaksi Aktor terhadap Use Case |`,
        `| **- - - ▶ \`«realized by»\`** | Pemetaan realisasi Use Case ke subsistem perancangan terkait |`,
      ],
    });

    await writeOutputs(
      mermaidCode,
      markdown,
      { mdPath, svgPath, pngPath },
      { themeName, scale, skipSvg, skipPng }
    );
    console.log(
      `    Total  : ${cfg.actors.length} aktor, ${cfg.usecases.length} use case, ${real.subsystems.length} subsistem\n`
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateUseCaseDiagram().catch((err) => {
    console.error("❌  Gagal:", err);
    process.exit(1);
  });
}
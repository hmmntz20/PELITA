#!/usr/bin/env node
/**
 * diagram/gen/state.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * State Diagram Generator — render state machine dari diagram/gen/config.json
 * Menggunakan Mermaid `stateDiagram-v2`.
 *
 * Penggunaan:
 *   npx tsx diagram/gen/state.ts
 *   npx tsx diagram/gen/state.ts --id reminder-job
 *   npx tsx diagram/gen/state.ts --no-png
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
const OUT_DIR = getArg("--out") ?? "diagram/docs";
const THEME_NAME = (getArg("--theme") ?? "zinc-dark") as ThemeName;
const SCALE = Math.max(1, Math.min(4, Number(getArg("--scale") ?? "2") || 2));
const SKIP_PNG = hasFlag("--no-png");
const SKIP_SVG = hasFlag("--no-svg");
const FILTER_ID = getArg("--id");

// ─── Types ────────────────────────────────────────────────────────────────────

interface StateNode {
  id: string;
  label?: string;
  /** State komposit: berisi sub-state machine */
  substates?: StateDiagram;
  note?: string;
}

interface StateTransition {
  from: string;    // state id atau "[*]" untuk initial/final
  to: string;
  label?: string;  // event / kondisi
}

interface StateChoice {
  id: string;
  transitions: StateTransition[];
}

interface StateDiagram {
  id: string;
  title: string;
  direction?: "TB" | "LR";
  states: StateNode[];
  transitions: StateTransition[];
  choices?: StateChoice[];
}

interface StateConfig {
  title?: string;
  stateDiagrams: StateDiagram[];
}

// ─── Load Config ─────────────────────────────────────────────────────────────

function loadConfig(configPath: string): StateConfig {
  if (!fs.existsSync(configPath)) {
    console.error(`❌  Config tidak ditemukan: ${configPath}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return raw.state as StateConfig;
}

// ─── Mermaid Generator ────────────────────────────────────────────────────────

function renderStateDiagram(sd: StateDiagram, indent = "    "): string[] {
  const lines: string[] = [];

  for (const state of sd.states) {
    if (state.substates) {
      lines.push(`${indent}state "${state.label ?? state.id}" as ${state.id} {`);
      lines.push(...renderStateDiagram(state.substates, indent + "    "));
      lines.push(`${indent}}`);
    } else if (state.label && state.label !== state.id) {
      lines.push(`${indent}state "${state.label}" as ${state.id}`);
    }
    if (state.note) {
      lines.push(`${indent}note right of ${state.id}`);
      lines.push(`${indent}    ${state.note}`);
      lines.push(`${indent}end note`);
    }
  }

  for (const choice of sd.choices ?? []) {
    lines.push(`${indent}state ${choice.id} <<choice>>`);
  }

  for (const tr of sd.transitions) {
    const label = tr.label ? ` : ${tr.label}` : "";
    lines.push(`${indent}${tr.from} --> ${tr.to}${label}`);
  }

  for (const choice of sd.choices ?? []) {
    for (const tr of choice.transitions) {
      const label = tr.label ? ` : ${tr.label}` : "";
      lines.push(`${indent}${tr.from} --> ${tr.to}${label}`);
    }
  }

  return lines;
}

function generateStateMermaid(sd: StateDiagram): string {
  const lines: string[] = ["stateDiagram-v2"];
  if (sd.direction) lines.push(`    direction ${sd.direction}`);
  lines.push("");
  lines.push(...renderStateDiagram(sd));
  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export async function generateStateDiagrams(opts?: {
  configPath?: string;
  outDir?: string;
  themeName?: ThemeName;
  scale?: number;
  skipPng?: boolean;
  skipSvg?: boolean;
  filterId?: string | null;
}): Promise<void> {
  const configPath = opts?.configPath ?? CONFIG_PATH;
  const outDir = opts?.outDir ?? OUT_DIR;
  const themeName = opts?.themeName ?? THEME_NAME;
  const scale = opts?.scale ?? SCALE;
  const skipPng = opts?.skipPng ?? SKIP_PNG;
  const skipSvg = opts?.skipSvg ?? SKIP_SVG;
  const filterId = opts?.filterId ?? FILTER_ID;

  const cfg = loadConfig(configPath);
  const diagrams = filterId
    ? cfg.stateDiagrams.filter((s) => s.id === filterId)
    : cfg.stateDiagrams;

  if (diagrams.length === 0) {
    console.warn(`⚠️  Tidak ada state diagram${filterId ? ` dengan id "${filterId}"` : ""}`);
    return;
  }

  console.log(`\n🔵  State Diagram Generator`);
  console.log(`    Total  : ${diagrams.length} diagram\n`);

  for (const sd of diagrams) {
    console.log(`  ► ${sd.id}: ${sd.title}`);
    const mermaidCode = generateStateMermaid(sd);
    const slug = sd.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const outBase = path.join(outDir, `state-${slug}`);

    const mdPath = `${outBase}.md`;
    const svgPath = `${outBase}.svg`;
    const pngPath = `${outBase}.png`;
    const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

    const markdown = generateMarkdown(mermaidCode, {
      diagramType: "State Diagram",
      title: sd.title,
      sourceNote: `\`${configPath}\``,
      notation: "Mermaid `stateDiagram-v2`",
      themeName,
      pngRelPath,
      legend: [
        `| Notation | Meaning |`,
        `|:---|:---|`,
        `| **[*] -->** | Transition from Initial State |`,
        `| **--> [*]** | Transition to Final State |`,
        `| **state { }** | Composite state with sub-state machine |`,
        `| **<<choice>>** | Choice pseudo-state (dynamic branching) |`,
        `| **note** | Explanatory annotation for a specific state |`,
      ],
    });

    await writeOutputs(mermaidCode, markdown, { mdPath, svgPath, pngPath }, { themeName, scale, skipSvg, skipPng });
  }

  console.log("");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateStateDiagrams().catch((err) => {
    console.error("❌  Gagal:", err);
    process.exit(1);
  });
}

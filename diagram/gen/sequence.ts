#!/usr/bin/env node
/**
 * diagram/gen/sequence.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Sequence Diagram Generator — render beberapa alur dari diagram/gen/config.json
 *
 * Penggunaan:
 *   npx tsx diagram/gen/sequence.ts              # generate semua sequence
 *   npx tsx diagram/gen/sequence.ts --id login   # hanya alur "login"
 *   npx tsx diagram/gen/sequence.ts --no-png
 */

import * as fs from "fs";
import * as path from "path";
import type { ThemeName } from "beautiful-mermaid";
import { generateMarkdown, writeOutputs, ensureDir } from "./lib/core.js";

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
const FILTER_ID = getArg("--id"); // filter sequence tertentu

// ─── Types ────────────────────────────────────────────────────────────────────

type MessageType =
  | "->"    // solid line, open arrow
  | "->>"   // solid line, filled arrow
  | "-->"   // dashed line, open arrow
  | "-->>"  // dashed line, filled arrow
  | "-x"    // solid line, X arrow (async)
  | "+->>" | "->>+" | "-)";  // activation/deactivation

interface SequenceMessage {
  from: string;
  to: string;
  type?: MessageType;
  label: string;
  note?: string;        // note left/right of participant
  activate?: boolean;   // activate target
  deactivate?: boolean; // deactivate target
}

interface SequenceLoop {
  label: string;
  messages: SequenceMessage[];
}

interface SequenceAlt {
  condition: string;
  messages: SequenceMessage[];
  else?: { condition: string; messages: SequenceMessage[] }[];
}

type SequenceStep =
  | ({ kind: "message" } & SequenceMessage)
  | ({ kind: "loop" } & SequenceLoop)
  | ({ kind: "alt" } & SequenceAlt)
  | { kind: "note"; position: "left" | "right" | "over"; participants: string[]; text: string }
  | { kind: "rect"; color: string; steps: SequenceStep[] };

interface SequenceDiagram {
  id: string;
  title: string;
  autonumber?: boolean;
  participants: Array<{ id: string; label?: string; type?: "actor" | "participant" }>;
  steps: SequenceStep[];
}

interface SequenceConfig {
  title?: string;
  sequences: SequenceDiagram[];
}

// ─── Load Config ─────────────────────────────────────────────────────────────

function loadConfig(configPath: string): SequenceConfig {
  if (!fs.existsSync(configPath)) {
    console.error(`❌  Config tidak ditemukan: ${configPath}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return raw.sequence as SequenceConfig;
}

// ─── Mermaid Generator ────────────────────────────────────────────────────────

function renderStep(step: SequenceStep, indent = "    "): string[] {
  const lines: string[] = [];

  if (step.kind === "message") {
    const type = step.type ?? "->>";
    if (step.activate) lines.push(`${indent}activate ${step.to}`);
    if (step.note) lines.push(`${indent}Note over ${step.from},${step.to}: ${step.note}`);
    lines.push(`${indent}${step.from}${type}${step.to}: ${step.label}`);
    if (step.deactivate) lines.push(`${indent}deactivate ${step.to}`);
  } else if (step.kind === "loop") {
    lines.push(`${indent}loop ${step.label}`);
    for (const msg of step.messages) {
      lines.push(...renderStep({ kind: "message", ...msg }, indent + "    "));
    }
    lines.push(`${indent}end`);
  } else if (step.kind === "alt") {
    lines.push(`${indent}alt ${step.condition}`);
    for (const msg of step.messages) {
      lines.push(...renderStep({ kind: "message", ...msg }, indent + "    "));
    }
    for (const el of step.else ?? []) {
      lines.push(`${indent}else ${el.condition}`);
      for (const msg of el.messages) {
        lines.push(...renderStep({ kind: "message", ...msg }, indent + "    "));
      }
    }
    lines.push(`${indent}end`);
  } else if (step.kind === "note") {
    const participants = step.participants.join(",");
    const pos = step.position === "over" ? "over" : `${step.position} of`;
    lines.push(`${indent}Note ${pos} ${participants}: ${step.text}`);
  } else if (step.kind === "rect") {
    lines.push(`${indent}rect ${step.color}`);
    for (const sub of step.steps) {
      lines.push(...renderStep(sub, indent + "    "));
    }
    lines.push(`${indent}end`);
  }

  return lines;
}

function generateSequenceMermaid(seq: SequenceDiagram): string {
  const lines: string[] = ["sequenceDiagram"];
  if (seq.autonumber) lines.push("    autonumber");

  for (const p of seq.participants) {
    const keyword = p.type === "actor" ? "actor" : "participant";
    const label = p.label ? ` as ${p.label}` : "";
    lines.push(`    ${keyword} ${p.id}${label}`);
  }

  lines.push("");

  for (const step of seq.steps) {
    lines.push(...renderStep(step));
  }

  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export async function generateSequenceDiagrams(opts?: {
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
  const sequences = filterId
    ? cfg.sequences.filter((s) => s.id === filterId)
    : cfg.sequences;

  if (sequences.length === 0) {
    console.warn(`⚠️  Tidak ada sequence diagram${filterId ? ` dengan id "${filterId}"` : ""}`);
    return;
  }

  console.log(`\n🔄  Sequence Diagram Generator`);
  console.log(`    Total  : ${sequences.length} diagram\n`);

  for (const seq of sequences) {
    console.log(`  ► ${seq.id}: ${seq.title}`);
    const mermaidCode = generateSequenceMermaid(seq);
    const slug = seq.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const outBase = path.join(outDir, `sequence-${slug}`);

    const mdPath = `${outBase}.md`;
    const svgPath = `${outBase}.svg`;
    const pngPath = `${outBase}.png`;
    const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

    const markdown = generateMarkdown(mermaidCode, {
      diagramType: "Sequence Diagram",
      title: seq.title,
      sourceNote: `\`${configPath}\``,
      notation: "Mermaid `sequenceDiagram`",
      themeName,
      pngRelPath,
      legend: [
        `| Notasi | Arti |`,
        `|:---|:---|`,
        `| **->>** | Pesan sinkron (panah terisi) |`,
        `| **-->>\`** | Respons/return (garis putus-putus, panah terisi) |`,
        `| **activate / deactivate** | Periode objek sedang aktif memproses |`,
        `| **loop** | Pengulangan kondisional |`,
        `| **alt / else** | Percabangan kondisi |`,
        `| **rect** | Pengelompokan visual (warna latar) |`,
      ],
    });

    await writeOutputs(mermaidCode, markdown, { mdPath, svgPath, pngPath }, { themeName, scale, skipSvg, skipPng });
  }

  console.log("");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateSequenceDiagrams().catch((err) => {
    console.error("❌  Gagal:", err);
    process.exit(1);
  });
}

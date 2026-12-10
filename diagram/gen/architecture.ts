#!/usr/bin/env node
/**
 * diagram/gen/architecture.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Architecture Diagram Generator — renders architecture diagrams from
 * diagram/gen/config.json using Mermaid `flowchart`.
 *
 * Usage:
 *   npx tsx diagram/gen/architecture.ts
 *   npx tsx diagram/gen/architecture.ts --id techstack
 *   npx tsx diagram/gen/architecture.ts --no-png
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
const OUT_DIR = getArg("--out") ?? "diagram/docs/architecture";
const THEME_NAME = (getArg("--theme") ?? "zinc-dark") as ThemeName;
const SCALE = Math.max(1, Math.min(4, Number(getArg("--scale") ?? "2") || 2));
const SKIP_PNG = hasFlag("--no-png");
const SKIP_SVG = hasFlag("--no-svg");
const FILTER_ID = getArg("--id");

// ─── Types ────────────────────────────────────────────────────────────────────

interface ArchNode {
  id: string;
  label: string;
  shape?: "default" | "db" | "rounded" | "hexagon";
}

interface ArchEdge {
  from: string;
  to: string;
  label?: string;
  style?: "solid" | "dashed";
}

interface ArchSubgraph {
  id: string;
  label: string;
  nodes: ArchNode[];
}

interface ArchDiagram {
  id: string;
  title: string;
  direction?: "TD" | "LR" | "TB" | "BT" | "RL";
  subgraphs?: ArchSubgraph[];
  nodes?: ArchNode[];
  edges: ArchEdge[];
  /** Inline mermaid: if present, skip building and use this directly */
  mermaid?: string;
}

interface ArchConfig {
  title?: string;
  diagrams: ArchDiagram[];
}

// ─── Load Config ─────────────────────────────────────────────────────────────

function loadConfig(configPath: string): ArchConfig {
  if (!fs.existsSync(configPath)) {
    console.error(`❌  Config not found: ${configPath}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return raw.architecture as ArchConfig;
}

// ─── Mermaid Generator ────────────────────────────────────────────────────────

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function nodeToMermaid(node: ArchNode, indent = "        "): string {
  const id = sanitizeId(node.id);
  const label = node.label;
  switch (node.shape) {
    case "db":       return `${indent}${id}[("${label}")]`;
    case "rounded":  return `${indent}${id}("${label}")`;
    case "hexagon":  return `${indent}${id}{{"${label}"}}`;
    default:         return `${indent}${id}["${label}"]`;
  }
}

function generateArchMermaid(diag: ArchDiagram): string {
  if (diag.mermaid) return diag.mermaid;

  const dir = diag.direction ?? "TB";
  const lines: string[] = [`flowchart ${dir}`];

  // Subgraphs
  for (const sg of diag.subgraphs ?? []) {
    lines.push(`    subgraph ${sanitizeId(sg.id)}["${sg.label}"]`);
    for (const node of sg.nodes) {
      lines.push(nodeToMermaid(node));
    }
    lines.push(`    end`);
    lines.push("");
  }

  // Top-level nodes
  for (const node of diag.nodes ?? []) {
    lines.push(nodeToMermaid(node, "    "));
  }

  if (diag.nodes?.length) lines.push("");

  // Edges
  for (const edge of diag.edges) {
    const from = sanitizeId(edge.from);
    const to = sanitizeId(edge.to);
    const label = edge.label ? `|"${edge.label}"|` : "";
    const arrow = edge.style === "dashed" ? `-. ${label} .->` : `-->${label}`;
    lines.push(`    ${from} ${arrow} ${to}`);
  }

  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export async function generateArchitectureDiagrams(opts?: {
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
    ? cfg.diagrams.filter((d) => d.id === filterId)
    : cfg.diagrams;

  if (diagrams.length === 0) {
    console.warn(`⚠️  No architecture diagrams${filterId ? ` with id "${filterId}"` : ""}`);
    return;
  }

  console.log(`\n🏗️   Architecture Diagram Generator`);
  console.log(`    Total  : ${diagrams.length} diagram\n`);

  for (const diag of diagrams) {
    console.log(`  ► ${diag.id}: ${diag.title}`);
    const mermaidCode = generateArchMermaid(diag);
    const slug = diag.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const outBase = path.join(outDir, `architecture-${slug}`);

    const mdPath = `${outBase}.md`;
    const svgPath = `${outBase}.svg`;
    const pngPath = `${outBase}.png`;
    const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

    const markdown = generateMarkdown(mermaidCode, {
      diagramType: "Architecture Diagram",
      title: diag.title,
      sourceNote: `\`${configPath}\``,
      notation: "Mermaid `flowchart`",
      themeName,
      pngRelPath,
      legend: [
        `| Element | Meaning |`,
        `|:---|:---|`,
        `| **subgraph** | Architectural layer or bounded context |`,
        `| **[(db)]** | Database / persistent store |`,
        `| **→** | Data flow or dependency |`,
        `| **- - →** | Optional / indirect dependency |`,
      ],
    });

    await writeOutputs(mermaidCode, markdown, { mdPath, svgPath, pngPath }, { themeName, scale, skipSvg, skipPng });
  }

  console.log("");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateArchitectureDiagrams().catch((err) => {
    console.error("❌  Failed:", err);
    process.exit(1);
  });
}

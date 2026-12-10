#!/usr/bin/env node
/**
 * diagram/gen/activity.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Activity Diagram Generator — render alur aktivitas dari diagram/gen/config.json
 * Menggunakan Mermaid `flowchart TD` sebagai representasi Activity Diagram UML.
 *
 * Penggunaan:
 *   npx tsx diagram/gen/activity.ts
 *   npx tsx diagram/gen/activity.ts --id register
 *   npx tsx diagram/gen/activity.ts --no-png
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

type NodeShape = "action" | "decision" | "start" | "end" | "merge" | "fork" | "note";

interface ActivityNode {
  id: string;
  label: string;
  shape?: NodeShape;
}

interface ActivityEdge {
  from: string;
  to: string;
  label?: string;
}

interface ActivityLane {
  id: string;
  label: string;
  nodes: string[]; // node ids dalam lane ini
}

interface ActivityDiagram {
  id: string;
  title: string;
  nodes: ActivityNode[];
  edges: ActivityEdge[];
  lanes?: ActivityLane[];
}

interface ActivityConfig {
  title?: string;
  activities: ActivityDiagram[];
}

// ─── Load Config ─────────────────────────────────────────────────────────────

function loadConfig(configPath: string): ActivityConfig {
  if (!fs.existsSync(configPath)) {
    console.error(`❌  Config tidak ditemukan: ${configPath}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return raw.activity as ActivityConfig;
}

// ─── Mermaid Generator ────────────────────────────────────────────────────────

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function nodeToMermaid(node: ActivityNode): string {
  const id = sanitizeId(node.id);
  const label = node.label;
  switch (node.shape ?? "action") {
    case "start":    return `    ${id}([●])`;
    case "end":      return `    ${id}([◉])`;
    case "decision": return `    ${id}{${label}}`;
    case "merge":    return `    ${id}{${label}}`;
    case "fork":     return `    ${id}[/${label}/]`;
    case "note":     return `    ${id}>"${label}"]`;
    case "action":
    default:         return `    ${id}[${label}]`;
  }
}

function generateActivityMermaid(act: ActivityDiagram): string {
  const lines: string[] = [];

  if (act.lanes && act.lanes.length > 0) {
    lines.push("flowchart TD");
    // Swimlane pakai subgraph
    const nodeMap = new Map(act.nodes.map((n) => [n.id, n]));
    for (const lane of act.lanes) {
      lines.push(`    subgraph ${sanitizeId(lane.id)}["${lane.label}"]`);
      for (const nodeId of lane.nodes) {
        const node = nodeMap.get(nodeId);
        if (node) lines.push("  " + nodeToMermaid(node));
      }
      lines.push(`    end`);
      lines.push("");
    }
    // Nodes yang tidak masuk lane mana pun
    const laneNodeIds = new Set(act.lanes.flatMap((l) => l.nodes));
    for (const node of act.nodes) {
      if (!laneNodeIds.has(node.id)) lines.push(nodeToMermaid(node));
    }
  } else {
    lines.push("flowchart TD");
    for (const node of act.nodes) {
      lines.push(nodeToMermaid(node));
    }
  }

  lines.push("");

  for (const edge of act.edges) {
    const from = sanitizeId(edge.from);
    const to = sanitizeId(edge.to);
    const label = edge.label ? `|${edge.label}|` : "";
    lines.push(`    ${from} -->${label} ${to}`);
  }

  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export async function generateActivityDiagrams(opts?: {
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
  const activities = filterId
    ? cfg.activities.filter((a) => a.id === filterId)
    : cfg.activities;

  if (activities.length === 0) {
    console.warn(`⚠️  Tidak ada activity diagram${filterId ? ` dengan id "${filterId}"` : ""}`);
    return;
  }

  console.log(`\n⚡  Activity Diagram Generator`);
  console.log(`    Total  : ${activities.length} diagram\n`);

  for (const act of activities) {
    console.log(`  ► ${act.id}: ${act.title}`);
    const mermaidCode = generateActivityMermaid(act);
    const slug = act.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const outBase = path.join(outDir, `activity-${slug}`);

    const mdPath = `${outBase}.md`;
    const svgPath = `${outBase}.svg`;
    const pngPath = `${outBase}.png`;
    const pngRelPath = !skipPng ? path.relative(path.dirname(mdPath), pngPath) : undefined;

    const markdown = generateMarkdown(mermaidCode, {
      diagramType: "Activity Diagram",
      title: act.title,
      sourceNote: `\`${configPath}\``,
      notation: "Mermaid `flowchart TD`",
      themeName,
      pngRelPath,
      legend: [
        `| Shape | Arti |`,
        `|:---|:---|`,
        `| **● (oval)** | Initial Node — mulai aktivitas |`,
        `| **◉ (oval ganda)** | Activity Final Node — selesai |`,
        `| **[persegi]** | Action — langkah aksi/aktivitas |`,
        `| **{belah ketupat}** | Decision/Merge Node — percabangan kondisi |`,
        `| **[/miring/]** | Fork/Join — paralel aktivitas |`,
        `| **subgraph** | Swimlane — aktor/komponen yang bertanggung jawab |`,
      ],
    });

    await writeOutputs(mermaidCode, markdown, { mdPath, svgPath, pngPath }, { themeName, scale, skipSvg, skipPng });
  }

  console.log("");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateActivityDiagrams().catch((err) => {
    console.error("❌  Gagal:", err);
    process.exit(1);
  });
}

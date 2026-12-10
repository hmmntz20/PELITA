#!/usr/bin/env node
/**
 * diagram/gen/lib/core.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Shared utilities untuk semua diagram generator:
 *   - ensureDir          : buat direktori jika belum ada
 *   - injectActorStickmen: ubah node «actor» menjadi vektor stickman UML 2.5
 *   - renderStyledSVG    : render Mermaid code ke SVG via beautiful-mermaid
 *   - renderSvgToHdPng   : export SVG ke PNG HD via Playwright Chromium
 *   - generateMarkdown   : bungkus Mermaid code dalam dokumen Markdown siap pakai
 *   - writeOutputs       : tulis .md, .svg, .png sesuai flag CLI
 */

import * as fs from "fs";
import * as path from "path";
import type { ThemeName } from "beautiful-mermaid";

export interface RenderOptions {
  themeName?: ThemeName;
  scale?: number;
  skipSvg?: boolean;
  skipPng?: boolean;
}

export interface DiagramOutput {
  mdPath: string;
  svgPath: string;
  pngPath: string;
}

// ─── File System ──────────────────────────────────────────────────────────────

export function ensureDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// ─── UML Actor Stickman Injector ──────────────────────────────────────────────

/**
 * Mengganti node flowchart yang memiliki penanda «actor» menjadi ilustrasi
 * vektor stickman UML 2.5 (tanpa kotak pembungkus) dengan label rapi di bawahnya.
 */
function injectActorStickmen(svg: string): string {
  const actorGroupRe =
    /<g\b[^>]*>(?:(?!<g\b)[\s\S])*?(?:«|&laquo;|&#171;)actor(?:»|&raquo;|&#187;)[\s\S]*?<\/g>/g;
  const actorMarkerRe = /^(?:«|&laquo;|&#171;)actor(?:»|&raquo;|&#187;)$/i;

  const getNumAttr = (attrs: string, name: string): number | null => {
    const m = attrs.match(new RegExp(`\\b${name}="([0-9.-]+)"`));
    return m ? Number(m[1]) : null;
  };

  return svg.replace(actorGroupRe, (groupHtml) => {
    const rectMatch = groupHtml.match(/<rect\b([^>]*?)(?:\/>|><\/rect>)/);
    if (!rectMatch) return groupHtml;

    const x = getNumAttr(rectMatch[1], "x");
    const y = getNumAttr(rectMatch[1], "y");
    const width = getNumAttr(rectMatch[1], "width");
    const height = getNumAttr(rectMatch[1], "height");
    if (x === null || y === null || width === null || height === null) {
      return groupHtml;
    }

    // Ambil baris teks selain penanda «actor» (mendukung <tspan> maupun multi-<text>)
    let rawLines: string[] = [];
    const tspanMatches = [...groupHtml.matchAll(/<tspan\b[^>]*>([\s\S]*?)<\/tspan>/g)];
    if (tspanMatches.length > 0) {
      rawLines = tspanMatches.map((m) => m[1].trim());
    } else {
      const textMatches = [...groupHtml.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)];
      rawLines = textMatches.map((m) => m[1].replace(/<[^>]+>/g, "").trim());
    }

    const labelLines = rawLines.filter((line) => line.length > 0 && !actorMarkerRe.test(line));

    // Posisi pusat vertikal & horizontal berdasarkan bounding box asli
    const cx = x + width / 2;
    const cy = y + height / 2;
    const stickHeight = 45;
    const lineGap = 15;
    const totalHeight =
      stickHeight + (labelLines.length > 0 ? 16 + (labelLines.length - 1) * lineGap : 0);

    const stickTop = cy - totalHeight / 2;
    const headCy = stickTop + 8;
    const neckY = stickTop + 16;
    const armsY = stickTop + 22;
    const hipY = stickTop + 32;
    const footY = stickTop + 45;
    const firstTextY = footY + 16;

    const stickmanSvg = `<g class="uml-actor-stickman" stroke="var(--fg)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <circle cx="${cx}" cy="${headCy}" r="8" fill="var(--bg)" />
    <line x1="${cx}" y1="${neckY}" x2="${cx}" y2="${hipY}" />
    <line x1="${cx - 14}" y1="${armsY}" x2="${cx + 14}" y2="${armsY}" />
    <line x1="${cx}" y1="${hipY}" x2="${cx - 11}" y2="${footY}" />
    <line x1="${cx}" y1="${hipY}" x2="${cx + 11}" y2="${footY}" />
  </g>`;

    const labelsSvg = labelLines
      .map((line, idx) => {
        const ty = firstTextY + idx * lineGap;
        const isMain = idx === 0;
        return `<text x="${cx}" y="${ty}" text-anchor="middle" font-family="'Inter', 'Noto Sans', 'Liberation Sans', system-ui, sans-serif" font-size="${isMain ? "13" : "11"}" font-weight="${isMain ? "600" : "400"}" fill="var(--fg)"${isMain ? "" : ' opacity="0.75"'}>${line}</text>`;
      })
      .join("\n  ");

    const openTagMatch = groupHtml.match(/^<g\b[^>]*>/);
    const openTag = openTagMatch ? openTagMatch[0] : "<g>";

    return `${openTag}\n  ${stickmanSvg}\n  ${labelsSvg}\n</g>`;
  });
}

// ─── SVG Renderer ─────────────────────────────────────────────────────────────

/**
 * Render Mermaid code ke SVG menggunakan beautiful-mermaid.
 * - flowchart    : mengubah node «actor» menjadi vektor stickman UML
 * - classDiagram : memperkuat simbol UML (composition ♦, aggregation ◇, dll.)
 */
export async function renderStyledSVG(
  mermaidCode: string,
  themeName: ThemeName = "zinc-dark"
): Promise<{ svg: string; bgColor: string }> {
  const { renderMermaidSVG, THEMES } = await import("beautiful-mermaid");
  const theme = THEMES[themeName] ?? THEMES["zinc-dark"];

  let svg = renderMermaidSVG(mermaidCode, {
    ...theme,
    padding: 48,
    nodeSpacing: 28,
    layerSpacing: 48,
  });

  svg = svg
    .replace(/@import url\([^)]+\);\s*/g, "")
    .replace(
      /'Inter', system-ui, sans-serif/g,
      "'Inter', 'Noto Sans', 'Liberation Sans', system-ui, sans-serif"
    )
    .replace(
      /'JetBrains Mono', 'SF Mono', 'Fira Code', ui-monospace, monospace/g,
      "'JetBrains Mono', 'Liberation Mono', 'DejaVu Sans Mono', monospace"
    )
    .replace(".mono {", ".mono { font-size: 9.4px;")
    .replace(
      /color-mix\(in srgb, var\(--fg\) 50%, var\(--bg\)\)/g,
      "color-mix(in srgb, var(--fg) 75%, var(--bg))"
    );

  const diagramType = detectMermaidType(mermaidCode);

  if (diagramType === "flowchart") {
    svg = injectActorStickmen(svg);
  }

  // Enhanced UML markers — hanya diterapkan pada classDiagram agar marker
  // arrowhead milik flowchart/usecase/activity/sequence/state/er tidak terhapus
  if (diagramType === "classDiagram") {
    const enhancedDefs = `<defs>
  <marker id="cls-inherit" markerWidth="12" markerHeight="10" refX="12" refY="5" orient="auto-start-reverse">
    <polygon points="0 0.5, 11.5 5, 0 9.5" fill="var(--bg)" stroke="var(--_arrow)" stroke-width="1.5" />
  </marker>
  <marker id="cls-composition" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto-start-reverse">
    <polygon points="5 0.5, 9.5 3.5, 5 6.5, 0.5 3.5" fill="var(--_arrow)" stroke="var(--_arrow)" stroke-width="1" />
  </marker>
  <marker id="cls-aggregation" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto-start-reverse">
    <polygon points="5 0.5, 9.5 3.5, 5 6.5, 0.5 3.5" fill="var(--bg)" stroke="var(--_arrow)" stroke-width="1.4" />
  </marker>
  <marker id="cls-arrow" markerWidth="9" markerHeight="7" refX="8.5" refY="3.5" orient="auto-start-reverse">
    <polyline points="0.5 0.5, 8 3.5, 0.5 6.5" fill="none" stroke="var(--_arrow)" stroke-width="1.4" />
  </marker>
  <marker id="cls-arrow-solid" markerWidth="9" markerHeight="7" refX="8.5" refY="3.5" orient="auto-start-reverse">
    <polygon points="0.5 0.5, 8.5 3.5, 0.5 6.5" fill="var(--_arrow)" stroke="var(--_arrow)" stroke-width="1" />
  </marker>
</defs>`;

    svg = svg.replace(/<defs>[\s\S]*?<\/defs>/, enhancedDefs);

    svg = svg.replace(
      /<polyline([^>]*class="class-relationship"[^>]*?)(\s*\/>)/g,
      (full, attrs: string, close: string) => {
        const typeMatch = attrs.match(/data-type="([^"]+)"/);
        const markerAtMatch = attrs.match(/data-marker-at="([^"]+)"/);
        if (!typeMatch) return full;

        const relType = typeMatch[1];
        const markerAt = markerAtMatch?.[1] ?? "to";
        let updated = attrs;

        if (relType === "composition" || relType === "aggregation") {
          if (markerAt === "from" && !updated.includes("marker-end=")) {
            updated += ' marker-end="url(#cls-arrow)"';
          } else if (markerAt === "to" && !updated.includes("marker-start=")) {
            updated += ' marker-start="url(#cls-arrow)"';
          }
        } else if (relType === "association") {
          updated = updated.replace(/url\(#cls-arrow\)/g, "url(#cls-arrow-solid)");
        } else if (relType === "realization") {
          if (!updated.includes("stroke-dasharray")) {
            updated += ' stroke-dasharray="6 4"';
          }
        }

        return `<polyline${updated}${close}`;
      }
    );
  }

  return { svg, bgColor: theme.bg };
}

// ─── PNG Renderer ─────────────────────────────────────────────────────────────

export async function renderSvgToHdPng(
  svg: string,
  outPngPath: string,
  scale: number,
  bgColor: string
): Promise<{ width: number; height: number }> {
  const { chromium } = await import("playwright");
  const vb = svg.match(/viewBox="0 0 ([0-9.]+) ([0-9.]+)"/);
  if (!vb) throw new Error("viewBox SVG tidak valid.");

  const baseW = Math.ceil(Number(vb[1]));
  const baseH = Math.ceil(Number(vb[2]));

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: baseW, height: baseH },
      deviceScaleFactor: scale,
    });

    await page.setContent(
      `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    html, body { margin: 0; padding: 0; background: ${bgColor}; overflow: hidden; }
    svg { display: block; width: ${baseW}px; height: ${baseH}px; }
  </style>
</head>
<body>${svg}</body>
</html>`,
      { waitUntil: "load" }
    );

    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: outPngPath, fullPage: true });
    return { width: baseW * scale, height: baseH * scale };
  } finally {
    await browser.close();
  }
}

// ─── Markdown Generator ───────────────────────────────────────────────────────

export interface MarkdownOptions {
  diagramType: string;
  title: string;
  sourceNote?: string;
  notation?: string;
  themeName?: string;
  legend?: string[];
  pngRelPath?: string;
}

export function generateMarkdown(mermaidCode: string, opts: MarkdownOptions): string {
  const now = new Date().toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const notation = opts.notation ?? `Mermaid \`${detectMermaidType(mermaidCode)}\``;
  const sections = [
    `# ${opts.diagramType} — ${opts.title}`,
    ``,
    opts.sourceNote ? `> **Source:** ${opts.sourceNote}` : null,
    `> **Notation:** UML 2.5 · Format: ${notation} · Theme: \`${opts.themeName ?? "zinc-dark"}\``,
    `> **Generated:** ${now}`,
    ``,
    `---`,
    ``,
    "```mermaid",
    mermaidCode,
    "```",
  ].filter((l) => l !== null) as string[];

  if (opts.pngRelPath) {
    sections.push(``, `### HD Image Preview`, ``, `![${opts.title}](${opts.pngRelPath})`);
  }

  if (opts.legend && opts.legend.length > 0) {
    sections.push(``, `---`, ``, `## Legend`, ``);
    for (const line of opts.legend) {
      sections.push(line);
    }
  }

  return sections.join("\n");
}

function detectMermaidType(code: string): string {
  const first = code.trim().split("\n")[0].trim().toLowerCase();
  if (first.startsWith("classdiagram")) return "classDiagram";
  if (first.startsWith("sequencediagram")) return "sequenceDiagram";
  if (first.startsWith("erdiagram")) return "erDiagram";
  if (first.startsWith("statediagram")) return "stateDiagram-v2";
  if (first.startsWith("flowchart") || first.startsWith("graph")) return "flowchart";
  return first;
}

// ─── Write Outputs ────────────────────────────────────────────────────────────

export async function writeOutputs(
  mermaidCode: string,
  markdown: string,
  paths: DiagramOutput,
  opts: RenderOptions = {}
): Promise<void> {
  const themeName = (opts.themeName ?? "zinc-dark") as ThemeName;
  const scale = opts.scale ?? 2;

  ensureDir(paths.mdPath);
  fs.writeFileSync(paths.mdPath, markdown, "utf-8");
  console.log(`  ✅  Markdown : ${paths.mdPath}`);

  if (!opts.skipSvg || !opts.skipPng) {
    const { svg, bgColor } = await renderStyledSVG(mermaidCode, themeName);

    if (!opts.skipSvg) {
      ensureDir(paths.svgPath);
      fs.writeFileSync(paths.svgPath, svg, "utf-8");
      console.log(`  ✅  SVG      : ${paths.svgPath}`);
    }

    if (!opts.skipPng) {
      ensureDir(paths.pngPath);
      const dims = await renderSvgToHdPng(svg, paths.pngPath, scale, bgColor);
      const sizeKb = Math.round(fs.statSync(paths.pngPath).size / 1024);
      console.log(`  ✅  PNG HD   : ${paths.pngPath} (${dims.width}×${dims.height} px, ${sizeKb} KB)`);
    }
  }
}
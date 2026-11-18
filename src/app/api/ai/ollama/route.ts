// src/app/api/ai/ollama/route.ts
import { NextResponse } from "next/server";

const OLLAMA_BASE_URL =
  process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";

// Satu model terbaik yang dipilih untuk menangani seluruh fitur PELITA (Nutrition, Finance, Schedule)
export const DEFAULT_LOCAL_OLLAMA_MODEL =
  process.env.OLLAMA_MODEL || "jetelain/Qwen3.8-27B:iq3";

const PRIMARY_BUILT_IN_MODEL = {
  id: DEFAULT_LOCAL_OLLAMA_MODEL,
  name: "PELITA Built-in AI (Qwen3.8-27B · 12 GB)",
  sizeGb: "12 GB",
};

export async function GET() {
  try {
    const res = await fetch(`${OLLAMA_BASE_URL.replace(/\/$/, "")}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({
        online: false,
        baseUrl: OLLAMA_BASE_URL,
        defaultModel: DEFAULT_LOCAL_OLLAMA_MODEL,
        models: [PRIMARY_BUILT_IN_MODEL],
      });
    }

    const data = await res.json();
    const rawModels: Array<{ name?: string; size?: number }> = Array.isArray(
      data?.models
    )
      ? data.models
      : [];

    const hasPrimary = rawModels.some(
      (m) =>
        String(m.name || "").toLowerCase() ===
        DEFAULT_LOCAL_OLLAMA_MODEL.toLowerCase()
    );

    return NextResponse.json({
      online: true,
      baseUrl: OLLAMA_BASE_URL,
      defaultModel: DEFAULT_LOCAL_OLLAMA_MODEL,
      modelReady: hasPrimary || rawModels.length > 0,
      models: [PRIMARY_BUILT_IN_MODEL],
    });
  } catch {
    return NextResponse.json({
      online: false,
      baseUrl: OLLAMA_BASE_URL,
      defaultModel: DEFAULT_LOCAL_OLLAMA_MODEL,
      models: [PRIMARY_BUILT_IN_MODEL],
    });
  }
}
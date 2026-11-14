// src/app/api/ai/verify-key/route.ts
import { NextRequest, NextResponse } from "next/server";

export type ProviderId =
  | "gemini"
  | "openai"
  | "anthropic"
  | "groq"
  | "openrouter";

export interface ModelOption {
  id: string;
  name: string;
}

const FALLBACK_MODELS: Record<ProviderId, ModelOption[]> = {
  gemini: [
    { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" },
    { id: "gemini-2.5-flash-lite", name: "Gemini 2.5 Flash-Lite" },
    { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro" },
  ],
  openai: [
    { id: "gpt-4o-mini", name: "GPT-4o Mini" },
    { id: "gpt-4o", name: "GPT-4o" },
    { id: "o3-mini", name: "o3 Mini" },
  ],
  anthropic: [
    { id: "claude-3-7-sonnet-latest", name: "Claude 3.7 Sonnet" },
    { id: "claude-3-5-haiku-latest", name: "Claude 3.5 Haiku" },
  ],
  groq: [
    { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B Versatile" },
    { id: "llama-3.2-11b-vision-preview", name: "Llama 3.2 11B Vision" },
  ],
  openrouter: [
    { id: "deepseek/deepseek-chat:free", name: "DeepSeek V3 (Free)" },
    { id: "google/gemini-2.5-flash-preview", name: "Gemini 2.5 Flash" },
  ],
};

export function cleanApiKey(raw: string): string {
  return raw.replace(/\s+/g, "").replace(/^["']|["']$/g, "");
}

export function detectProviderFromApiKey(
  rawKey: string
): { provider: ProviderId; providerName: string } | null {
  const key = cleanApiKey(rawKey);
  if (key.length < 8) return null;

  const lower = key.toLowerCase();
  if (lower.startsWith("aiza")) {
    return { provider: "gemini", providerName: "Google Gemini" };
  }
  if (lower.startsWith("sk-ant")) {
    return { provider: "anthropic", providerName: "Anthropic Claude" };
  }
  if (lower.startsWith("sk-or")) {
    return { provider: "openrouter", providerName: "OpenRouter" };
  }
  if (lower.startsWith("gsk_")) {
    return { provider: "groq", providerName: "Groq Cloud" };
  }
  if (lower.startsWith("sk-")) {
    return { provider: "openai", providerName: "OpenAI" };
  }

  // Default fallback ke Google Gemini jika user memasukkan key format Google lainnya
  return { provider: "gemini", providerName: "Google Gemini" };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const apiKey = cleanApiKey(String(body.apiKey || ""));

    const detected = detectProviderFromApiKey(apiKey);
    if (!detected) {
      return NextResponse.json(
        { error: "API key is too short or invalid." },
        { status: 400 }
      );
    }

    const { provider, providerName } = detected;
    let discoveredModels: ModelOption[] = [];

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      if (provider === "gemini") {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
            apiKey
          )}`,
          { signal: controller.signal }
        );

        if (!res.ok) {
          clearTimeout(timeout);
          return NextResponse.json(
            { error: "Invalid Google Gemini API key." },
            { status: 400 }
          );
        }

        const data = await res.json();
        if (Array.isArray(data.models)) {
          discoveredModels = data.models
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((m: any) =>
              Array.isArray(m.supportedGenerationMethods)
                ? m.supportedGenerationMethods.includes("generateContent")
                : true
            )
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((m: any) => {
              const cleanId = String(m.name || "").replace(/^models\//, "");
              return {
                id: cleanId,
                name: String(m.displayName || cleanId),
              };
            })
            .filter((m: ModelOption) => m.id.startsWith("gemini"));
        }
      } else if (provider === "openai" || provider === "groq") {
        const baseUrl =
          provider === "groq"
            ? "https://api.groq.com/openai/v1/models"
            : "https://api.openai.com/v1/models";
        const res = await fetch(baseUrl, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: controller.signal,
        });
        if (!res.ok) {
          clearTimeout(timeout);
          return NextResponse.json(
            { error: `Invalid ${providerName} API key.` },
            { status: 400 }
          );
        }
        const data = await res.json();
        if (Array.isArray(data.data)) {
          discoveredModels = data.data
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((m: any) => ({
              id: String(m.id),
              name: String(m.id),
            }))
            .filter((m: ModelOption) =>
              provider === "openai"
                ? /^(gpt-|o1|o3|chatgpt)/.test(m.id)
                : true
            );
        }
      } else if (provider === "openrouter") {
        const res = await fetch("https://openrouter.ai/api/v1/models", {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            discoveredModels = data.data
              .slice(0, 25)
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              .map((m: any) => ({
                id: String(m.id),
                name: String(m.name || m.id),
              }));
          }
        }
      } else if (provider === "anthropic") {
        const res = await fetch("https://api.anthropic.com/v1/models", {
          headers: {
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            discoveredModels = data.data
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              .map((m: any) => ({
                id: String(m.id),
                name: String(m.display_name || m.id),
              }));
          }
        }
      }

      clearTimeout(timeout);
    } catch {
      // Fallback ke daftar model standar jika koneksi keluar terhalang jaringan lokal
    }

    if (discoveredModels.length === 0) {
      discoveredModels = FALLBACK_MODELS[provider];
    }

    return NextResponse.json(
      {
        valid: true,
        provider,
        providerName,
        models: discoveredModels,
        defaultModel: discoveredModels[0]?.id || "",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/ai/verify-key] Error:", error);
    return NextResponse.json(
      { error: "Failed to verify API key." },
      { status: 500 }
    );
  }
}
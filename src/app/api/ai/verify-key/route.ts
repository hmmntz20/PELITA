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
    { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash (Recommended)" },
    { id: "gemini-2.5-flash-lite", name: "Gemini 2.5 Flash-Lite (Fast & High Quota)" },
    { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro (Deep Reasoning)" },
    { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash" },
  ],
  openai: [
    { id: "gpt-4o-mini", name: "GPT-4o Mini (Recommended)" },
    { id: "gpt-4o", name: "GPT-4o (Multimodal Vision)" },
    { id: "o3-mini", name: "o3 Mini (Reasoning)" },
  ],
  anthropic: [
    { id: "claude-3-7-sonnet-latest", name: "Claude 3.7 Sonnet" },
    { id: "claude-3-5-haiku-latest", name: "Claude 3.5 Haiku" },
  ],
  groq: [
    { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B Versatile" },
    { id: "llama-3.2-11b-vision-preview", name: "Llama 3.2 11B Vision" },
    { id: "mixtral-8x7b-32768", name: "Mixtral 8x7B" },
  ],
  openrouter: [
    { id: "deepseek/deepseek-chat:free", name: "DeepSeek V3 (Free)" },
    { id: "google/gemini-2.5-flash-preview", name: "Gemini 2.5 Flash" },
    { id: "meta-llama/llama-3.3-70b-instruct:free", name: "Llama 3.3 70B (Free)" },
  ],
};

// Daftar model inti Gemini yang diizinkan tampil untuk PELITA (Chat, JSON & Vision/OCR)
const ALLOWED_GEMINI_MODEL_IDS = new Set([
  "gemini-2.5-pro",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash-preview-04-17",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-1.5-pro",
  "gemini-1.5-flash",
]);

// Kata kunci model yang TIDAK relevan untuk asisten teks/OCR PELITA (misal banana, image gen, audio, embedding)
const EXCLUDED_MODEL_KEYWORDS = [
  "banana",
  "imagen",
  "image",
  "veo",
  "video",
  "audio",
  "tts",
  "whisper",
  "speech",
  "transcribe",
  "embedding",
  "embed",
  "aqa",
  "learnlm",
  "gemma",
  "robotics",
  "computer-use",
  "moderation",
  "realtime",
  "search",
  "dall-e",
  "babbage",
  "davinci",
  "guard",
  "vision-free",
];

/**
 * Menyaring apakah suatu model layak digunakan untuk aplikasi PELITA
 */
function isModelSuitableForPelita(
  provider: ProviderId,
  modelId: string,
  displayName = ""
): boolean {
  const idLower = modelId.toLowerCase();
  const nameLower = displayName.toLowerCase();

  // Tolak semua model yang mengandung kata kunci gambar/banana/audio/embedding/eksperimental
  for (const blocked of EXCLUDED_MODEL_KEYWORDS) {
    if (idLower.includes(blocked) || nameLower.includes(blocked)) {
      return false;
    }
  }

  if (provider === "gemini") {
    // Hanya izinkan model utama Gemini yang bersih (tanpa duplikat versi -001, -002, -8b, atau -exp)
    if (ALLOWED_GEMINI_MODEL_IDS.has(idLower)) {
      return true;
    }
    const isCleanMainGemini =
      /^gemini-(1\.5|2\.0|2\.5|3\.0)-(pro|flash|flash-lite)$/.test(idLower);
    return isCleanMainGemini;
  }

  if (provider === "openai") {
    // Hanya tampilkan keluarga utama GPT-4o, GPT-4.1, o1, dan o3-mini tanpa snapshot tanggal (contoh: -2024-08-06)
    return /^(gpt-4o|gpt-4o-mini|gpt-4\.1|gpt-4\.1-mini|o1|o3-mini)$/.test(
      idLower
    );
  }

  if (provider === "groq") {
    return /^(llama-3\.3-70b-versatile|llama-3\.1-8b-instant|llama-3\.2-11b-vision-preview|llama-3\.2-90b-vision-preview|mixtral-8x7b-32768|qwen-2\.5-32b)$/.test(
      idLower
    );
  }

  if (provider === "anthropic") {
    return (
      idLower.startsWith("claude-3-5-") ||
      idLower.startsWith("claude-3-7-") ||
      idLower.startsWith("claude-sonnet-4") ||
      idLower.startsWith("claude-opus-4")
    );
  }

  return true;
}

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
          const seenIds = new Set<string>();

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
              const rawDisplayName = String(m.displayName || cleanId);
              return {
                id: cleanId,
                name: rawDisplayName,
              };
            })
            .filter((m: ModelOption) => {
              if (seenIds.has(m.id)) return false;
              const suitable = isModelSuitableForPelita(
                "gemini",
                m.id,
                m.name
              );
              if (suitable) seenIds.add(m.id);
              return suitable;
            })
            // Urutkan agar seri Gemini 2.5 berada paling atas
            .sort((a: ModelOption, b: ModelOption) =>
              b.id.localeCompare(a.id)
            );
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
              isModelSuitableForPelita(provider, m.id, m.name)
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
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              .map((m: any) => ({
                id: String(m.id),
                name: String(m.name || m.id),
              }))
              .filter((m: ModelOption) =>
                isModelSuitableForPelita("openrouter", m.id, m.name)
              )
              .slice(0, 12);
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
              }))
              .filter((m: ModelOption) =>
                isModelSuitableForPelita("anthropic", m.id, m.name)
              );
          }
        }
      }

      clearTimeout(timeout);
    } catch {
      // Gunakan fallback kurasi jika koneksi ke luar terhambat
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
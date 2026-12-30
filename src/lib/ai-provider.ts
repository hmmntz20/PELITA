// FILE: src/lib/ai-provider.ts
import {
  formatGoogleAiEngineLabel,
  formatLocalAiEngineLabel,
  getServerAiEngineConfig,
} from "@/lib/settings-auth-store";

export interface HybridAiRequest {
  userEmail?: string;
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string | null;
  expectJson?: boolean;
  maxTokens?: number;
}

export interface HybridAiResponse {
  text: string;
  engineLabel: string;
  providerUsed: "google" | "local";
  fallbackTriggered: boolean;
}

const DEFAULT_LOCAL_OLLAMA_URL = "http://127.0.0.1:11434";

function getOllamaBaseUrl(): string {
  return (process.env.OLLAMA_BASE_URL || DEFAULT_LOCAL_OLLAMA_URL).trim();
}

function isLocalhostUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0"
    );
  } catch {
    return /(?:localhost|127\.0\.0\.1|::1|0\.0\.0\.0)/i.test(url);
  }
}

function extractValidJsonString(raw: string): string | null {
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<thought>[\s\S]*?<\/thought>/gi, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  const candidate = match ? match[0] : cleaned;

  try {
    JSON.parse(candidate);
    return candidate;
  } catch {
    return null;
  }
}

function parseImageDataUrl(
  dataUrl: string
): { mimeType: string; data: string } | null {
  const match = dataUrl
    .trim()
    .match(/^data:(image\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?;base64,([\s\S]+)$/i);
  if (!match || !match[2]) return null;
  return {
    mimeType: match[1].toLowerCase(),
    data: match[2].replace(/\s+/g, ""),
  };
}

class AiHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function callGoogleAiStudio(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string | null;
  expectJson?: boolean;
  maxTokens?: number;
  minimalCompat?: boolean;
}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 75000);

  try {
    const cleanModel = params.model
      .trim()
      .replace(/^models\//i, "")
      .replace(/^google\//i, "")
      .replace(/:free$/i, "");
    const lowerModel = cleanModel.toLowerCase();
    const isGemmaModel = lowerModel.startsWith("gemma");
    const isGemini25Flash =
      lowerModel.startsWith("gemini-2.5-flash") ||
      lowerModel.startsWith("gemini-2.5-flash-lite");

    const foldSystemIntoUser = isGemmaModel || Boolean(params.minimalCompat);
    const promptText = foldSystemIntoUser
      ? `${params.systemPrompt}\n\n---\nUser Request:\n${params.userPrompt}`
      : params.userPrompt;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const userParts: any[] = [{ text: promptText }];
    if (params.imageDataUrl) {
      const parsedImage = parseImageDataUrl(params.imageDataUrl);
      if (parsedImage) {
        userParts.push({
          inlineData: {
            mimeType: parsedImage.mimeType,
            data: parsedImage.data,
          },
        });
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const generationConfig: Record<string, any> = {
      temperature: 0.2,
      maxOutputTokens: Math.max(
        params.maxTokens ?? 2500,
        isGemmaModel ? 4096 : 2500
      ),
    };

    if (!isGemmaModel && !params.minimalCompat && params.expectJson) {
      generationConfig.responseMimeType = "application/json";
    }

    if (isGemini25Flash && !params.minimalCompat) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body: Record<string, any> = {
      contents: [{ role: "user", parts: userParts }],
      generationConfig,
    };

    if (!foldSystemIntoUser) {
      body.systemInstruction = {
        parts: [{ text: params.systemPrompt }],
      };
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cleanModel
    )}:generateContent`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "x-goog-api-key": params.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const apiMsg =
        data?.error?.message || `Google AI Studio HTTP ${res.status}`;
      const apiStatus = data?.error?.status ? ` [${data.error.status}]` : "";
      throw new AiHttpError(
        `${apiMsg} (HTTP ${res.status})${apiStatus}`,
        res.status
      );
    }

    const candidate = data?.candidates?.[0];
    const parts = candidate?.content?.parts;
    const content = Array.isArray(parts)
      ? parts
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .filter((p: any) => !p?.thought && typeof p?.text === "string")
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map((p: any) => p.text)
          .join("\n")
          .trim()
      : "";

    if (!content) {
      const finishReason =
        candidate?.finishReason ||
        data?.promptFeedback?.blockReason ||
        "unknown";
      throw new Error(
        `Google AI Studio returned empty content (finishReason: ${finishReason}).`
      );
    }

    if (params.expectJson) {
      const validJson = extractValidJsonString(content);
      if (!validJson) {
        throw new Error(
          `Google AI Studio returned invalid/truncated JSON: ${content.slice(0, 180)}`
        );
      }
      return validJson;
    }

    return content;
  } finally {
    clearTimeout(timeout);
  }
}

async function callLocalOllama(params: {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string | null;
  expectJson?: boolean;
}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);

  try {
    const cleanBase64 = params.imageDataUrl
      ? params.imageDataUrl.replace(
          /^data:image\/[a-zA-Z0-9.+-]+(?:;[^;]+)*;base64,/,
          ""
        )
      : null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const userMessage: Record<string, any> = {
      role: "user",
      content: params.userPrompt,
    };
    if (cleanBase64) {
      userMessage.images = [cleanBase64];
    }

    const res = await fetch(`${getOllamaBaseUrl().replace(/\/+$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: params.model,
        stream: false,
        think: false,
        format: params.expectJson ? "json" : undefined,
        options: {
          temperature: 0.0,
          num_ctx: 4096,
          num_predict: 1024,
        },
        messages: [
          { role: "system", content: params.systemPrompt },
          userMessage,
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Ollama HTTP ${res.status}`);
    }

    const data = await res.json();
    const content = String(data?.message?.content || "").trim();
    if (!content) {
      throw new Error("Ollama returned empty content.");
    }

    if (params.expectJson) {
      const validJson = extractValidJsonString(content);
      if (!validJson) {
        throw new Error(
          `Ollama returned invalid JSON: ${content.slice(0, 180)}`
        );
      }
      return validJson;
    }

    return content;
  } finally {
    clearTimeout(timeout);
  }
}

export async function callHybridAiEngine(
  req: HybridAiRequest
): Promise<HybridAiResponse> {
  const cfg = await getServerAiEngineConfig(req.userEmail);
  let lastGoogleError: string | null = null;

  // 1. Primary: Google AI Studio jika GEMINI_API_KEY tersedia
  if (cfg.googleApiKey) {
    const googleLabel = formatGoogleAiEngineLabel(cfg.googleModel);
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const text = await callGoogleAiStudio({
          apiKey: cfg.googleApiKey,
          model: cfg.googleModel,
          systemPrompt: req.systemPrompt,
          userPrompt: req.userPrompt,
          imageDataUrl: req.imageDataUrl,
          expectJson: req.expectJson,
          maxTokens: req.maxTokens ?? 2500,
          minimalCompat: attempt === 2,
        });
        return {
          text,
          engineLabel: googleLabel,
          providerUsed: "google",
          fallbackTriggered: false,
        };
      } catch (err) {
        lastGoogleError = err instanceof Error ? err.message : String(err);
        console.warn(
          `[callHybridAiEngine] ${googleLabel} attempt ${attempt} failed:`,
          lastGoogleError
        );
        if (
          err instanceof AiHttpError &&
          (err.status === 401 || err.status === 403 || err.status === 404)
        ) {
          break;
        }
        if (attempt === 1) {
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    }
  } else {
    console.warn(
      "[callHybridAiEngine] GEMINI_API_KEY belum diisi di .env, menggunakan Local Ollama."
    );
  }

  // 2. Vercel Guard: hindari timeout ke localhost Ollama pada deployment cloud
  const isVercel = Boolean(process.env.VERCEL);
  const configuredOllamaUrl = (process.env.OLLAMA_BASE_URL || "").trim();
  if (isVercel && (!configuredOllamaUrl || isLocalhostUrl(configuredOllamaUrl))) {
    throw new Error(
      cfg.googleApiKey
        ? `Google AI Studio failed (${lastGoogleError || "unknown error"}) and no public OLLAMA_BASE_URL is configured for Vercel fallback.`
        : "GEMINI_API_KEY is not configured and no public OLLAMA_BASE_URL is set on Vercel."
    );
  }

  // 3. Automatic Fallback: Local / Tunnel Ollama
  const localLabel = formatLocalAiEngineLabel(cfg.localModel);
  const localText = await callLocalOllama({
    model: cfg.localModel,
    systemPrompt: req.systemPrompt,
    userPrompt: req.userPrompt,
    imageDataUrl: req.imageDataUrl,
    expectJson: req.expectJson,
  });
  return {
    text: localText,
    engineLabel: cfg.googleApiKey ? `${localLabel} (Fallback)` : localLabel,
    providerUsed: "local",
    fallbackTriggered: Boolean(cfg.googleApiKey),
  };
}
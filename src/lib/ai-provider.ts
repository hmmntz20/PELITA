// src/lib/ai-provider.ts
import { getServerAiEngineConfig } from "@/lib/settings-auth-store";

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
  providerUsed: "openrouter" | "local";
  fallbackTriggered: boolean;
}

const OLLAMA_BASE_URL =
  process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";

function extractValidJsonString(raw: string): string | null {
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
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

async function callOpenRouter(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string | null;
  expectJson?: boolean;
  maxTokens?: number;
}): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const userContent: any = params.imageDataUrl
      ? [
          { type: "text", text: params.userPrompt },
          {
            type: "image_url",
            image_url: { url: params.imageDataUrl },
          },
        ]
      : params.userPrompt;

    const isMuseEmber = params.model.toLowerCase().includes("muse-ember");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body: Record<string, any> = {
      model: params.model,
      messages: [
        { role: "system", content: params.systemPrompt },
        { role: "user", content: userContent },
      ],
      temperature: 0.2,
      // Beri ruang cukup agar token reasoning + JSON tidak terpotong
      max_tokens: Math.max(params.maxTokens ?? 2500, 2500),
    };

    if (isMuseEmber) {
      body.reasoning = { effort: "low" };
    } else if (params.expectJson) {
      // Hindari memaksa response_format pada model reasoning yang kadang membalas 400
      body.response_format = { type: "json_object" };
    }

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer":
          process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        "X-Title": "PELITA Personal Life Assistant",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data?.error?.message || `OpenRouter HTTP ${res.status}`;
      throw new Error(errMsg);
    }

    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      const finishReason = data?.choices?.[0]?.finish_reason || "unknown";
      throw new Error(
        `OpenRouter returned empty content (finish_reason: ${finishReason}).`
      );
    }

    if (params.expectJson) {
      const validJson = extractValidJsonString(content);
      if (!validJson) {
        throw new Error(
          `OpenRouter returned invalid/truncated JSON: ${content.slice(0, 180)}`
        );
      }
      return validJson;
    }

    return content.trim();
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

    const res = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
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

  if (cfg.aiProvider === "openrouter") {
    if (cfg.openRouterApiKey) {
      // Coba hingga 2 kali jika kena error sementara / JSON terpotong
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const text = await callOpenRouter({
            apiKey: cfg.openRouterApiKey,
            model: cfg.openRouterModel,
            systemPrompt: req.systemPrompt,
            userPrompt: req.userPrompt,
            imageDataUrl: req.imageDataUrl,
            expectJson: req.expectJson,
            maxTokens: req.maxTokens ?? 2500,
          });
          return {
            text,
            engineLabel: "Muse 1.1",
            providerUsed: "openrouter",
            fallbackTriggered: false,
          };
        } catch (err) {
          console.warn(
            `[callHybridAiEngine] Muse 1.1 attempt ${attempt} failed:`,
            err instanceof Error ? err.message : err
          );
          if (attempt === 1) {
            await new Promise((r) => setTimeout(r, 800));
          }
        }
      }
    } else {
      console.warn(
        "[callHybridAiEngine] OPENROUTER_API_KEY belum diisi di .env, fallback ke Local AI."
      );
    }

    const localText = await callLocalOllama({
      model: cfg.localModel,
      systemPrompt: req.systemPrompt,
      userPrompt: req.userPrompt,
      imageDataUrl: req.imageDataUrl,
      expectJson: req.expectJson,
    });
    return {
      text: localText,
      engineLabel: "Local AI (Fallback)",
      providerUsed: "local",
      fallbackTriggered: true,
    };
  }

  const localText = await callLocalOllama({
    model: cfg.localModel,
    systemPrompt: req.systemPrompt,
    userPrompt: req.userPrompt,
    imageDataUrl: req.imageDataUrl,
    expectJson: req.expectJson,
  });
  return {
    text: localText,
    engineLabel: "Local AI",
    providerUsed: "local",
    fallbackTriggered: false,
  };
}
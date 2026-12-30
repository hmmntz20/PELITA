// FILE: src/lib/ai-provider.ts
import {
  formatGoogleAiEngineLabel,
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
  providerUsed: "google";
  fallbackTriggered: boolean;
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

function parseDataUrl(
  dataUrl: string
): { mimeType: string; data: string } | null {
  const match = dataUrl
    .trim()
    .match(/^data:([^;,]+)(?:;[^,]*)*;base64,([\s\S]+)$/i);
  if (!match || !match[2]) return null;
  return {
    mimeType: match[1].trim().toLowerCase(),
    data: match[2].replace(/\s+/g, ""),
  };
}

function normalizeGeminiModel(model: string): string {
  return model
    .trim()
    .replace(/^models\//i, "")
    .replace(/^google\//i, "")
    .replace(/:free$/i, "");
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
  const timeout = setTimeout(() => controller.abort(), 55000);

  try {
    const cleanModel = normalizeGeminiModel(params.model);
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
      const parsedImage = parseDataUrl(params.imageDataUrl);
      if (parsedImage && parsedImage.mimeType.startsWith("image/")) {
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

export async function transcribeAudioWithGemini(
  audioDataUrl: string,
  userEmail?: string
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const cfg = await getServerAiEngineConfig(userEmail);
  if (!cfg.googleApiKey) {
    return {
      ok: false,
      error: "GEMINI_API_KEY is not configured for audio transcription.",
    };
  }

  const parsed = parseDataUrl(audioDataUrl);
  if (!parsed || !parsed.data) {
    return { ok: false, error: "Invalid audio data format." };
  }

  const mimeType = parsed.mimeType.startsWith("audio/")
    ? parsed.mimeType
    : "audio/webm";
  const cleanModel = normalizeGeminiModel(cfg.googleModel);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "x-goog-api-key": cfg.googleApiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "Transcribe the spoken words in this audio accurately in the original language (Indonesian or English). Output ONLY the plain verbatim transcript with no quotes, timestamps, or extra commentary. If no speech is audible, output an empty string.",
              },
              {
                inlineData: {
                  mimeType,
                  data: parsed.data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 1024,
        },
      }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error?.message || `Gemini audio HTTP ${res.status}`,
      };
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const transcript = Array.isArray(parts)
      ? parts
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .filter((p: any) => !p?.thought && typeof p?.text === "string")
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map((p: any) => p.text)
          .join(" ")
          .trim()
      : "";

    return { ok: true, text: transcript };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to transcribe audio with Gemini.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function callHybridAiEngine(
  req: HybridAiRequest
): Promise<HybridAiResponse> {
  const cfg = await getServerAiEngineConfig(req.userEmail);

  if (!cfg.googleApiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured in environment variables."
    );
  }

  const googleLabel = formatGoogleAiEngineLabel(cfg.googleModel);
  let lastError: Error | null = null;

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
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(
        `[callHybridAiEngine] ${googleLabel} attempt ${attempt} failed:`,
        lastError.message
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

  throw lastError ?? new Error("Google AI Studio request failed.");
}

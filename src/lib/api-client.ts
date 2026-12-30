// src/lib/api-client.ts

export type ApiQueryValue = string | number | boolean | null | undefined;

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  query?: Record<string, ApiQueryValue>;
  json?: unknown;
  body?: BodyInit | null;
}

export class ApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(
  /\/+$/,
  ""
);

function buildUrl(
  path: string,
  query?: Record<string, ApiQueryValue>
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  let url = /^https?:\/\//i.test(path)
    ? path
    : `${API_BASE}${normalizedPath}`;

  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") continue;
      params.set(key, String(value));
    }
    const qs = params.toString();
    if (qs) {
      url += (url.includes("?") ? "&" : "?") + qs;
    }
  }

  return url;
}

function isBinaryOrFormBody(body: BodyInit): boolean {
  if (typeof FormData !== "undefined" && body instanceof FormData) return true;
  if (typeof Blob !== "undefined" && body instanceof Blob) return true;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return true;
  if (body instanceof URLSearchParams) return true;
  return false;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { query, json, body: rawBody, headers: rawHeaders, ...rest } = options;
  const method = (rest.method ?? "GET").toUpperCase();
  const headers = new Headers(rawHeaders);

  let body: BodyInit | null | undefined = rawBody;
  if (json !== undefined) {
    body = JSON.stringify(json);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  } else if (body !== undefined && body !== null && !isBinaryOrFormBody(body)) {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }

  const cache = rest.cache ?? (method === "GET" ? "no-store" : undefined);

  const res = await fetch(buildUrl(path, query), {
    ...rest,
    method,
    headers,
    body,
    ...(cache ? { cache } : {}),
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const rawText = await res.text().catch(() => "");
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }

  if (!res.ok) {
    const record =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    const message =
      (typeof record?.error === "string" && record.error) ||
      (typeof record?.message === "string" && record.message) ||
      res.statusText ||
      `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status, parsed);
  }

  return parsed as T;
}

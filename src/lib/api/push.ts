// src/lib/api/push.ts
import { apiFetch } from "@/lib/api-client";

export interface PushStatusResponse {
  configured: boolean;
  subscribedCount: number;
  publicKey: string | null;
}

export interface PushSubscribePayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushTestResponse {
  ok: boolean;
  sent: number;
  failed: number;
  pruned: number;
  error?: string;
}

export const pushApi = {
  status() {
    return apiFetch<PushStatusResponse>("/api/push/status");
  },

  subscribe(payload: PushSubscribePayload) {
    return apiFetch<{ ok: boolean; subscribedCount: number }>(
      "/api/push/subscribe",
      {
        method: "POST",
        json: payload,
      }
    );
  },

  unsubscribe(endpoint: string) {
    return apiFetch<{ ok: boolean; subscribedCount: number }>(
      "/api/push/unsubscribe",
      {
        method: "POST",
        json: { endpoint },
      }
    );
  },

  sendTest() {
    return apiFetch<PushTestResponse>("/api/push/test", {
      method: "POST",
    });
  },
};

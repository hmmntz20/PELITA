// src/lib/web-push.ts
import webpush from "web-push";
import { prisma } from "@/lib/prisma";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface SendPushResult {
  sent: number;
  failed: number;
  pruned: number;
  skippedReason?: string;
}

let vapidConfiguredForKey: string | null = null;

function readVapidConfig() {
  const publicKey = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    process.env.VAPID_PUBLIC_KEY ||
    ""
  ).trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (
    process.env.VAPID_SUBJECT || "mailto:admin@pelita.local"
  ).trim();
  return { publicKey, privateKey, subject };
}

export function getVapidPublicKey(): string | null {
  const { publicKey } = readVapidConfig();
  return publicKey || null;
}

export function isWebPushConfigured(): boolean {
  const { publicKey, privateKey, subject } = readVapidConfig();
  return Boolean(publicKey && privateKey && subject);
}

function ensureVapidDetails(): boolean {
  const { publicKey, privateKey, subject } = readVapidConfig();
  if (!publicKey || !privateKey || !subject) return false;

  const fingerprint = `${subject}|${publicKey}|${privateKey}`;
  if (vapidConfiguredForKey !== fingerprint) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfiguredForKey = fingerprint;
  }
  return true;
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<SendPushResult> {
  if (!ensureVapidDetails()) {
    return {
      sent: 0,
      failed: 0,
      pruned: 0,
      skippedReason: "VAPID keys are not configured on the server.",
    };
  }

  const subscriptions = await prisma.push_subscriptions.findMany({
    where: { user_id: userId, is_active: true },
  });

  if (subscriptions.length === 0) {
    return {
      sent: 0,
      failed: 0,
      pruned: 0,
      skippedReason: "No active push subscriptions found for user.",
    };
  }

  const serialized = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/dashboard",
    tag: payload.tag || "pelita-notification",
  });

  let sent = 0;
  let failed = 0;
  let pruned = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh_key,
              auth: sub.auth_key,
            },
          },
          serialized
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          err && typeof err === "object" && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.push_subscriptions
            .delete({ where: { id: sub.id } })
            .catch(() => {});
          pruned += 1;
        } else {
          failed += 1;
        }
      }
    })
  );

  return { sent, failed, pruned };
}

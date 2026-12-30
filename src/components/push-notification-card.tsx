// src/components/push-notification-card.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { Bell, BellOff, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { Loader } from "@/components/ui/loader";
import { ApiError, pushApi } from "@/lib/api";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushNotificationCard() {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [serverConfigured, setServerConfigured] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscribedCount, setSubscribedCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isToggling, setIsToggling] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadPushState = useCallback(async () => {
    setIsLoading(true);
    try {
      const browserSupported =
        typeof window !== "undefined" &&
        "Notification" in window &&
        "serviceWorker" in navigator &&
        "PushManager" in window;
      setSupported(browserSupported);

      if (browserSupported) {
        setPermission(Notification.permission);
      }

      const [serverStatus, localSub] = await Promise.all([
        pushApi.status().catch(() => null),
        browserSupported
          ? navigator.serviceWorker.ready
              .then((reg) => reg.pushManager.getSubscription())
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      if (serverStatus) {
        setServerConfigured(serverStatus.configured);
        setPublicKey(serverStatus.publicKey);
        setSubscribedCount(serverStatus.subscribedCount);
      }

      setIsSubscribed(Boolean(localSub));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPushState();
  }, [loadPushState]);

  async function handleEnablePush() {
    setStatusNotice(null);
    if (!supported) return;
    if (!serverConfigured || !publicKey) {
      setStatusNotice({
        type: "error",
        text: "Web Push is not configured on the server yet.",
      });
      return;
    }

    setIsToggling(true);
    try {
      const nextPermission = await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== "granted") {
        setStatusNotice({
          type: "error",
          text: "Notification permission was not granted.",
        });
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Browser returned an incomplete push subscription.");
      }

      const res = await pushApi.subscribe({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      });

      setIsSubscribed(true);
      setSubscribedCount(res.subscribedCount);
      setStatusNotice({
        type: "success",
        text: "Push notifications enabled on this device.",
      });
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to enable push notifications.";
      setStatusNotice({ type: "error", text: msg });
    } finally {
      setIsToggling(false);
    }
  }

  async function handleDisablePush() {
    setStatusNotice(null);
    setIsToggling(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        const res = await pushApi.unsubscribe(endpoint);
        setSubscribedCount(res.subscribedCount);
      }
      setIsSubscribed(false);
      setStatusNotice({
        type: "success",
        text: "Push notifications disabled on this device.",
      });
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to disable push notifications.";
      setStatusNotice({ type: "error", text: msg });
    } finally {
      setIsToggling(false);
    }
  }

  async function handleSendTestPush() {
    setStatusNotice(null);
    setIsTesting(true);
    try {
      const res = await pushApi.sendTest();
      setStatusNotice({
        type: "success",
        text: `Test push sent (${res.sent} delivered${res.pruned ? `, ${res.pruned} pruned` : ""}).`,
      });
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to send test push notification.";
      setStatusNotice({ type: "error", text: msg });
    } finally {
      setIsTesting(false);
    }
  }

  const badgeLabel = isLoading
    ? "Checking..."
    : !supported
    ? "Unsupported"
    : !serverConfigured
    ? "Not Configured on Server"
    : permission === "denied"
    ? "Permission Blocked"
    : isSubscribed
    ? "Enabled"
    : "Supported";

  return (
    <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl shadow-2xs overflow-hidden flex flex-col transition-colors">
      <div className="p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-[var(--icon-important)]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Notifications &amp; PWA Push
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Receive schedule reminders (1 hour before start) and daily
                nutrition check-ins
              </p>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.65rem] font-bold text-[var(--text-primary)]">
            {badgeLabel}
          </span>
        </div>

        {statusNotice && (
          <div className="rounded-xl border border-[var(--border-input)] bg-[var(--bg-supporting)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] flex items-center gap-2">
            {statusNotice.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--icon-important)]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-[var(--icon-important)]" />
            )}
            <span>{statusNotice.text}</span>
          </div>
        )}

        <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              This Device Push Subscription
            </p>
            <p className="text-[0.7rem] text-[var(--text-muted)] mt-0.5">
              {!supported
                ? "Your browser does not support Web Push notifications."
                : !serverConfigured
                ? "Set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server to activate push."
                : permission === "denied"
                ? "Notifications are blocked in your browser site settings."
                : isSubscribed
                ? `Active on this device (${subscribedCount} total active ${subscribedCount === 1 ? "device" : "devices"}).`
                : "Enable push notifications to get alerts even when PELITA is closed."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isSubscribed ? (
              <>
                <button
                  type="button"
                  disabled={isTesting || isToggling || !serverConfigured}
                  onClick={handleSendTestPush}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isTesting ? (
                    <Loader mode="inline" size="xs" label="Sending..." />
                  ) : (
                    <>
                      <Send className="w-3 h-3" />
                      <span>Send Test Push</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isToggling || isTesting}
                  onClick={handleDisablePush}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isToggling ? (
                    <Loader mode="inline" size="xs" label="Disabling..." />
                  ) : (
                    <>
                      <BellOff className="w-3.5 h-3.5" />
                      <span>Disable Push Notifications</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={
                  isLoading ||
                  isToggling ||
                  !supported ||
                  !serverConfigured ||
                  permission === "denied"
                }
                onClick={handleEnablePush}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isToggling ? (
                  <Loader mode="inline" size="xs" label="Enabling..." />
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5" />
                    <span>Enable Push Notifications</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

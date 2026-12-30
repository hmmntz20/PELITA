// src/components/pwa-register.tsx
"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    let cancelled = false;
    async function register() {
      try {
        if (cancelled) return;
        await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
      } catch {
        // Silently ignore registration errors (e.g., unsupported context)
      }
    }

    register();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}

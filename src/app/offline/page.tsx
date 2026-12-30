// src/app/offline/page.tsx
"use client";

import { WifiOff, RefreshCw } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-6 py-12 bg-[var(--bg-main)] text-[var(--text-primary)]">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-7 text-center shadow-sm flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center">
          <WifiOff className="w-5 h-5 text-[var(--icon-important)]" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            You&apos;re offline
          </h1>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            PELITA needs an internet connection to sync your Schedule, Finance,
            and Nutrition workspace.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-1 w-full h-11 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Try again</span>
        </button>
      </div>
    </div>
  );
}

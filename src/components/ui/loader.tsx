// src/components/ui/loader.tsx
"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

// ============================================================================
// 1. FULLSCREEN LOADER (AUTH REDIRECTS)
// ============================================================================
export interface FullscreenLoaderProps {
  label?: string;
  brandTitle?: string;
  variant?: "auto" | "dark" | "light";
  children?: React.ReactNode;
}

export function FullscreenLoader({
  label,
  brandTitle = "PELITA",
  variant = "auto",
  children,
}: FullscreenLoaderProps) {
  const { theme } = useTheme();
  const resolvedVariant = variant === "auto" ? theme : variant;
  const isDark = resolvedVariant === "dark";

  return (
    <div
      role="alert"
      aria-busy="true"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center p-6 overflow-hidden select-none transition-colors duration-200 ${
        isDark ? "bg-[#18181B] text-[#F4F4F5]" : "bg-[#EDEDEE] text-[#18181B]"
      }`}
    >
      <div className="relative z-10 flex flex-col items-center gap-4 w-full max-w-[290px]">
        <Loader2 className="w-7 h-7 animate-spin opacity-80" />
        {brandTitle && (
          <h1
            className={`text-xl font-bold uppercase tracking-[0.38em] pl-[0.38em] ${
              isDark ? "text-[#F4F4F5]" : "text-[#18181B]"
            }`}
          >
            {brandTitle}
          </h1>
        )}
        {label && (
          <p className="text-xs opacity-65 animate-pulse">{label}</p>
        )}
      </div>

      {children}
    </div>
  );
}

// ============================================================================
// 2. INLINE / BUTTON LOADER (USES LUCIDE Loader2)
// ============================================================================
export interface InlineLoaderProps {
  size?: "xs" | "sm";
  tone?: "light" | "dark" | "theme" | "current";
  label?: string;
  className?: string;
}

export function InlineLoader({
  size = "sm",
  label,
  className = "",
}: InlineLoaderProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Loader2
        className={`${size === "xs" ? "w-3.5 h-3.5" : "w-4 h-4"} animate-spin shrink-0`}
      />
      {label && <span>{label}</span>}
    </span>
  );
}

// ============================================================================
// 3. AI CHAT SKELETON LOADER
// ============================================================================
export interface AIChatLoaderProps {
  label?: string;
  showSkeletonLines?: boolean;
  className?: string;
}

export function AIChatLoader({
  className = "",
}: AIChatLoaderProps) {
  return (
    <div
      className={`w-full rounded-2xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] p-3.5 space-y-2 animate-pulse transition-colors ${className}`}
    >
      <div className="h-2.5 w-4/5 rounded-full bg-[var(--progress-track)]" />
      <div className="h-2.5 w-3/5 rounded-full bg-[var(--progress-track)]/75" />
      <div className="h-2.5 w-2/5 rounded-full bg-[var(--progress-track)]/60" />
    </div>
  );
}

// ============================================================================
// 4. WORKSPACE PAGE SKELETON (PURE MONOCHROME SKELETON)
// ============================================================================
export interface DashboardSkeletonProps {
  label?: string;
}

export function DashboardSkeleton(_props: DashboardSkeletonProps) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 space-y-6 animate-in fade-in duration-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] px-5 py-4 shadow-[0_1px_4px_rgba(0,0,0,0.02)]">
        <div className="space-y-2 min-w-0">
          <div className="h-3 w-24 rounded-full bg-[var(--progress-track)] animate-pulse" />
          <div className="h-6 w-40 sm:w-48 max-w-full rounded-lg bg-[var(--bg-supporting)] animate-pulse" />
        </div>
        <div className="h-9 w-36 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] animate-pulse shrink-0" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded-full bg-[var(--progress-track)] animate-pulse" />
              <div className="h-7 w-7 rounded-lg bg-[var(--bg-supporting)] animate-pulse" />
            </div>
            <div className="h-7 w-36 rounded-lg bg-[var(--progress-track)] animate-pulse" />
            <div className="space-y-2 pt-1">
              <div className="h-2 w-full rounded-full bg-[var(--progress-track)] animate-pulse" />
              <div className="h-2 w-2/3 rounded-full bg-[var(--bg-supporting)] animate-pulse" />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-surface)]">
          <div className="h-4 w-40 rounded-full bg-[var(--progress-track)] animate-pulse" />
          <div className="h-8 w-24 rounded-lg bg-[var(--bg-supporting)] animate-pulse" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between rounded-xl border border-[var(--border-surface)] p-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-[var(--progress-track)] animate-pulse" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-36 rounded-full bg-[var(--progress-track)] animate-pulse" />
                  <div className="h-2.5 w-24 rounded-full bg-[var(--bg-supporting)] animate-pulse" />
                </div>
              </div>
              <div className="h-4 w-20 rounded-full bg-[var(--progress-track)] animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. WRAPPER COMPONENT <Loader mode="..." />
// ============================================================================
export interface LoaderProps {
  mode?: "fullscreen" | "inline" | "mini" | "skeleton" | "ai-chat";
  variant?: "auto" | "dark" | "light";
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  label?: string;
  brandTitle?: string;
  className?: string;
  children?: React.ReactNode;
}

export function Loader({
  mode = "fullscreen",
  variant = "auto",
  size,
  label,
  brandTitle = "PELITA",
  className = "",
  children,
}: LoaderProps) {
  if (mode === "inline" || mode === "mini") {
    return (
      <InlineLoader
        size={size === "xs" ? "xs" : "sm"}
        label={label}
        className={className}
      />
    );
  }

  if (mode === "ai-chat") {
    return <AIChatLoader label={label} className={className} />;
  }

  if (mode === "skeleton") {
    return <DashboardSkeleton label={label} />;
  }

  return (
    <FullscreenLoader
      label={label}
      brandTitle={brandTitle}
      variant={variant}
    >
      {children}
    </FullscreenLoader>
  );
}

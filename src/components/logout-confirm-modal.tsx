// src/components/logout-confirm-modal.tsx
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogOut, X } from "lucide-react";
import { Loader } from "@/components/ui/loader";
import { authApi } from "@/lib/api";

interface LogoutConfirmModalProps {
  open: boolean;
  onClose: () => void;
}

export function LogoutConfirmModal({ open, onClose }: LogoutConfirmModalProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoggingOut) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isLoggingOut, onClose]);

  if (!open) return null;

  async function handleConfirmLogout() {
    setIsLoggingOut(true);
    try {
      await authApi.logout();
    } catch (err) {
      console.error("Sign out error:", err);
    } finally {
      router.push("/sign-in");
      router.refresh();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-modal-title"
      className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150 select-none"
      onClick={() => {
        if (!isLoggingOut) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
            <LogOut className="w-4 h-4 text-[var(--icon-important)]" />
          </div>
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <h3
            id="logout-modal-title"
            className="text-base font-bold text-[var(--text-primary)] tracking-tight"
          >
            Sign out of PELITA?
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
            Your current session will be ended. You will need to sign in again
            to access your workspace.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={onClose}
            className="flex-1 h-10 rounded-xl border border-[var(--border-input)] bg-transparent text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={handleConfirmLogout}
            className="flex-1 h-10 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            {isLoggingOut ? (
              <Loader mode="inline" size="xs" label="Signing out..." />
            ) : (
              "Sign Out"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

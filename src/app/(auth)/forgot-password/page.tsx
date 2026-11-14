// src/app/(auth)/forgot-password/page.tsx
"use client";

import { useState } from "react";
import { KeyRound, Eye, EyeOff, CheckCircle2, AlertCircle } from "lucide-react";
import Link from "next/link";
import { Loader } from "@/components/ui/loader";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim()) {
      setErrorMsg("Please enter your email address.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to verify email.");
        return;
      }

      setInfoMsg(data.message);
      setStep("reset");
    } catch {
      setErrorMsg("Network error while connecting to server.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleConfirmNewPassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (
      newPassword.length < 8 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setErrorMsg(
        "Password must be at least 8 characters with letters and numbers."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg("New password and confirmation do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to reset local password.");
        return;
      }

      setInfoMsg(data.message);
      setStep("done");
    } catch {
      setErrorMsg("Network error while updating password.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm bg-[var(--surface)] rounded-2xl shadow-sm border border-[var(--border-surface)] p-7 flex flex-col gap-5 transition-colors duration-200">
      {/* Icon banner */}
      <div className="w-full h-20 bg-[var(--bg-supporting)] rounded-xl flex items-center justify-center border border-[var(--border-surface)] transition-colors">
        <KeyRound
          className="w-7 h-7 text-[var(--text-muted)]"
          strokeWidth={1.5}
        />
      </div>

      {/* Label + Title */}
      <div>
        <p className="text-[0.6rem] tracking-[0.18em] uppercase text-[var(--text-muted)] font-medium mb-1">
          LOCAL ACCOUNT RECOVERY
        </p>
        <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Reset Local Password
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
          Updates your Local Account password while keeping your linked Google
          OAuth sign-in intact.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[var(--border-input)] bg-[var(--bg-supporting)] p-3 text-xs text-[var(--text-primary)] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--icon-important)]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/70 p-3 text-xs text-[var(--text-secondary)] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[var(--icon-important)]" />
          <span>{infoMsg}</span>
        </div>
      )}

      {step === "request" && (
        <form className="flex flex-col gap-4" onSubmit={handleRequestReset}>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="forgot-email"
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              Email Address
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="w-full h-10 rounded-lg border border-[var(--border-input)] bg-transparent px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)] transition"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            {isLoading ? (
              <Loader mode="inline" size="xs" label="Verifying..." />
            ) : (
              "Continue to Reset Password"
            )}
          </button>
        </form>
      )}

      {step === "reset" && (
        <form
          className="flex flex-col gap-4"
          onSubmit={handleConfirmNewPassword}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              New Local Password
            </label>
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 8 chars (letters & numbers)"
                required
                className="w-full h-10 rounded-lg border border-[var(--border-input)] bg-transparent pl-3.5 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)] transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Confirm New Local Password
            </label>
            <input
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              required
              className="w-full h-10 rounded-lg border border-[var(--border-input)] bg-transparent px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)] transition"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            {isLoading ? (
              <Loader mode="inline" size="xs" label="Updating..." />
            ) : (
              "Save New Local Password"
            )}
          </button>
        </form>
      )}

      {step === "done" && (
        <Link
          href="/sign-in"
          className="w-full h-11 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-sm font-semibold flex items-center justify-center transition"
        >
          Go to Sign In
        </Link>
      )}

      <p className="text-center text-xs text-[var(--text-muted)]">
        <Link
          href="/sign-in"
          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium transition"
        >
          Back to Sign In
        </Link>
      </p>
    </div>
  );
}
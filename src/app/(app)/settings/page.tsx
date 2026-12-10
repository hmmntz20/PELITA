// src/app/(app)/settings/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  User,
  Mail,
  Clock,
  Globe,
  Key,
  Eye,
  EyeOff,
  Save,
  Check,
  CheckCircle2,
  AlertCircle,
  Bot,
  ChevronDown,
  ChevronUp,
  Lock,
  ShieldCheck,
  RefreshCw,
  Cloud,
  Cpu,
} from "lucide-react";
import { Loader } from "@/components/ui/loader";

export type TimeFormatType = "24h" | "12h";
export type AiProviderType = "openrouter" | "local";

export interface UserSettingsState {
  displayName: string;
  avatarUrl: string;
  email: string;
  timezone: string;
  timeFormat: TimeFormatType;
  localConnected: boolean;
  googleConnected: boolean;
  googleEmail: string;
  aiProvider: AiProviderType;
  aiEngineName: string;
  aiModelName: string;
}

export const SETTINGS_STORAGE_KEY = "pelita-settings-v2";
export const SETTINGS_SYNC_EVENT = "pelita-settings-updated";
export const DEFAULT_PELITA_AI_MODEL = "qwen3.5:9b";
export const DEFAULT_OPENROUTER_MODEL = "meta/muse-ember-1.1:free";

const DEFAULT_STATE: UserSettingsState = {
  displayName: "Hamam",
  avatarUrl: "",
  email: "hamam@pelita.local",
  timezone: "Asia/Jakarta",
  timeFormat: "24h",
  localConnected: true,
  googleConnected: false,
  googleEmail: "",
  aiProvider: "openrouter",
  aiEngineName: "Muse 1.1",
  aiModelName: DEFAULT_OPENROUTER_MODEL,
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettingsState>(DEFAULT_STATE);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const [savedProfileBaseline, setSavedProfileBaseline] = useState<{
    displayName: string;
    timezone: string;
    timeFormat: TimeFormatType;
  }>({
    displayName: DEFAULT_STATE.displayName,
    timezone: DEFAULT_STATE.timezone,
    timeFormat: DEFAULT_STATE.timeFormat,
  });

  const [savedAiBaseline, setSavedAiBaseline] = useState<AiProviderType>(
    DEFAULT_STATE.aiProvider
  );

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingAi, setIsSavingAi] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Change Local Password Drawer
  const [showPasswordDrawer, setShowPasswordDrawer] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassText, setShowPassText] = useState(false);
  const [isUpdatingPass, setIsUpdatingPass] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  }

  const broadcastSettingsToWorkspace = useCallback(
    (next: UserSettingsState) => {
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(
          new CustomEvent(SETTINGS_SYNC_EVENT, { detail: next })
        );
      } catch (e) {
        console.error("Failed to broadcast settings:", e);
      }
    },
    []
  );

  useEffect(() => {
    setAvatarLoadError(false);
  }, [settings.avatarUrl]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("googleSynced") === "1") {
        showToast("Google profile name & photo synced!");
        window.history.replaceState({}, "", "/settings");
      }
    }
  }, []);

  useEffect(() => {
    async function loadSettings() {
      try {
        const savedLocal = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (savedLocal) {
          const parsed = JSON.parse(savedLocal) as Partial<UserSettingsState>;
          const merged: UserSettingsState = {
            ...DEFAULT_STATE,
            ...parsed,
            avatarUrl: parsed.avatarUrl || "",
            aiProvider: parsed.aiProvider === "local" ? "local" : "openrouter",
          };
          setSettings(merged);
          setSavedProfileBaseline({
            displayName: merged.displayName,
            timezone: merged.timezone,
            timeFormat: merged.timeFormat,
          });
          setSavedAiBaseline(merged.aiProvider);
        }

        const res = await fetch("/api/settings", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data.settings) {
            const loaded: UserSettingsState = {
              ...DEFAULT_STATE,
              ...data.settings,
              avatarUrl: data.settings.avatarUrl || "",
              aiProvider:
                data.settings.aiProvider === "local" ? "local" : "openrouter",
            };
            setSettings(loaded);
            setSavedProfileBaseline({
              displayName: loaded.displayName,
              timezone: loaded.timezone,
              timeFormat: loaded.timeFormat,
            });
            setSavedAiBaseline(loaded.aiProvider);
            broadcastSettingsToWorkspace(loaded);
          }
        }
      } catch (e) {
        console.error("Failed to load settings:", e);
      }
    }
    loadSettings();
  }, [broadcastSettingsToWorkspace]);

  const hasUnsavedProfileOrTimezone = useMemo(() => {
    return (
      settings.displayName.trim() !== savedProfileBaseline.displayName.trim() ||
      settings.timezone !== savedProfileBaseline.timezone ||
      settings.timeFormat !== savedProfileBaseline.timeFormat
    );
  }, [settings, savedProfileBaseline]);

  const hasUnsavedAiConfig = useMemo(() => {
    return settings.aiProvider !== savedAiBaseline;
  }, [settings.aiProvider, savedAiBaseline]);

  const canSaveProfile =
    hasUnsavedProfileOrTimezone &&
    settings.displayName.trim().length > 0 &&
    !isSavingProfile;

  const canSaveAi = hasUnsavedAiConfig && !isSavingAi;

  async function persistSettingsToBackend(
    payload: Record<string, unknown>,
    message?: string
  ): Promise<UserSettingsState | null> {
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;

      const data = await res.json();
      if (data.settings) {
        const synced: UserSettingsState = {
          ...DEFAULT_STATE,
          ...data.settings,
          avatarUrl: data.settings.avatarUrl || "",
          aiProvider:
            data.settings.aiProvider === "local" ? "local" : "openrouter",
        };
        setSettings(synced);
        broadcastSettingsToWorkspace(synced);
        if (message) showToast(message);
        return synced;
      }
    } catch (e) {
      console.error("Failed to persist settings to DB:", e);
    }
    return null;
  }

  async function handleSaveProfileAndRegional() {
    if (!canSaveProfile) return;
    setIsSavingProfile(true);
    const synced = await persistSettingsToBackend(
      {
        email: settings.email,
        displayName: settings.displayName.trim(),
        timezone: settings.timezone,
        timeFormat: settings.timeFormat,
      },
      "Profile, timezone & regional preferences saved."
    );
    if (synced) {
      setSavedProfileBaseline({
        displayName: synced.displayName,
        timezone: synced.timezone,
        timeFormat: synced.timeFormat,
      });
    }
    setIsSavingProfile(false);
  }

  async function handleSaveAiEngineSettings() {
    if (!canSaveAi) return;
    setIsSavingAi(true);
    const synced = await persistSettingsToBackend(
      {
        email: settings.email,
        aiProvider: settings.aiProvider,
      },
      settings.aiProvider === "openrouter"
        ? "AI Engine switched to Muse 1.1."
        : "AI Engine switched to Local AI."
    );
    if (synced) {
      setSavedAiBaseline(synced.aiProvider);
    }
    setIsSavingAi(false);
  }

  function handleSyncOrConnectGoogle() {
    window.location.href = "/api/auth/google?from=settings";
  }

  async function handleDisconnectGoogle() {
    await persistSettingsToBackend(
      {
        email: settings.email,
        toggleGoogle: false,
      },
      "Google OAuth unlinked."
    );
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordStatus(null);

    if (
      newPassword.length < 8 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setPasswordStatus({
        type: "error",
        text: "New password must be at least 8 characters with letters and numbers.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({
        type: "error",
        text: "New password and confirmation do not match.",
      });
      return;
    }

    setIsUpdatingPass(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: settings.email,
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordStatus({
          type: "error",
          text: data.error || "Failed to update local password.",
        });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordStatus({
        type: "success",
        text: "Local account password updated!",
      });
      setTimeout(() => {
        setShowPasswordDrawer(false);
        setPasswordStatus(null);
      }, 1800);
    } catch {
      setPasswordStatus({
        type: "error",
        text: "Network error while updating password.",
      });
    } finally {
      setIsUpdatingPass(false);
    }
  }

  const avatarLetter = (settings.displayName.trim()[0] || "H").toUpperCase();
  const showGoogleAvatar = Boolean(settings.avatarUrl && !avatarLoadError);

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-6 text-[var(--text-primary)]">
      <div>
        <p className="text-[0.65rem] tracking-[0.18em] uppercase text-[var(--text-muted)] font-semibold mb-1">
          WORKSPACE PREFERENCES
        </p>
        <h1 className="text-[1.85rem] sm:text-[2rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
          Settings
        </h1>
        <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
          Manage your profile, dual sign-in identity, timezone, and PELITA AI
          engine.
        </p>
      </div>

      {toastMessage && (
        <div className="rounded-xl border border-[var(--border-input)] bg-[var(--surface)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between shadow-2xs animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[var(--icon-important)] shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* =====================================================================
          CARD 1: PROFILE, SIGN-IN & REGIONAL PREFERENCES
         ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl shadow-2xs overflow-hidden flex flex-col transition-colors">
        <div className="p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {showGoogleAvatar ? (
                <img
                  src={settings.avatarUrl}
                  alt={settings.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="w-10 h-10 rounded-xl object-cover border border-[var(--border-surface)] shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center text-sm font-black shrink-0">
                  {avatarLetter}
                </div>
              )}
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Profile &amp; Sign-In Accounts
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Your identity and connected login methods (Local and Google
                  can be active together)
                </p>
              </div>
            </div>

            {hasUnsavedProfileOrTimezone && (
              <span className="px-2.5 py-1 rounded-full bg-[var(--bg-supporting)] border border-[var(--border-input)] text-[0.65rem] font-bold text-[var(--text-primary)]">
                Unsaved changes
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="display-name-input"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Display Name
              </label>
              <div className="relative flex items-center">
                <User className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                <input
                  id="display-name-input"
                  type="text"
                  value={settings.displayName}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      displayName: e.target.value,
                    }))
                  }
                  placeholder="Enter your name"
                  className="w-full h-10 bg-transparent border border-[var(--border-input)] rounded-xl pl-9 pr-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] transition"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="email-input"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                <input
                  id="email-input"
                  type="email"
                  value={settings.email}
                  readOnly
                  className="w-full h-10 bg-[var(--bg-supporting)] border border-[var(--border-surface)] rounded-xl pl-9 pr-3 text-xs font-medium text-[var(--text-secondary)] outline-none cursor-default"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border-surface)] flex flex-col gap-3">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Connected Login Methods
            </p>

            {/* 1. Local Account Row */}
            <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 overflow-hidden transition-all">
              <div className="p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4 text-[var(--icon-important)]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Local Account (Email &amp; Password)
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-surface)] text-[0.62rem] font-semibold text-[var(--text-primary)]">
                        <Check className="w-2.5 h-2.5" />
                        Connected
                      </span>
                    </div>
                    <p className="text-[0.7rem] text-[var(--text-muted)] mt-0.5">
                      Sign in directly using {settings.email} and your password
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordDrawer((prev) => !prev);
                    setPasswordStatus(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Change Password</span>
                  {showPasswordDrawer ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showPasswordDrawer && (
                <form
                  onSubmit={handlePasswordSubmit}
                  className="px-4 pb-4 pt-3 border-t border-[var(--border-surface)] bg-[var(--surface)] flex flex-col gap-3.5 animate-in fade-in duration-150"
                >
                  {passwordStatus && (
                    <div className="rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] flex items-center gap-2">
                      {passwordStatus.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{passwordStatus.text}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1">
                        Current Password
                      </label>
                      <input
                        type={showPassText ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Current password"
                        className="w-full h-9 bg-transparent border border-[var(--border-input)] rounded-lg px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] [&::-ms-reveal]:hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1">
                        New Password
                      </label>
                      <input
                        type={showPassText ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min. 8 chars (A-Z, 0-9)"
                        className="w-full h-9 bg-transparent border border-[var(--border-input)] rounded-lg px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] [&::-ms-reveal]:hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-[0.7rem] font-semibold text-[var(--text-secondary)] mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type={showPassText ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full h-9 bg-transparent border border-[var(--border-input)] rounded-lg px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] [&::-ms-reveal]:hidden"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setShowPassText((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showPassText ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide passwords</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show passwords</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPasswordDrawer(false)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isUpdatingPass}
                        className="px-3.5 py-1.5 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {isUpdatingPass ? "Updating..." : "Update Password"}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* 2. Google Account Row */}
            <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4 text-[var(--icon-important)]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Google Account (OAuth)
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[0.62rem] font-semibold ${
                        settings.googleConnected
                          ? "bg-[var(--surface)] border-[var(--border-surface)] text-[var(--text-primary)]"
                          : "border-[var(--border-surface)] text-[var(--text-muted)]"
                      }`}
                    >
                      {settings.googleConnected ? (
                        <>
                          <Check className="w-2.5 h-2.5" />
                          Connected
                        </>
                      ) : (
                        "Not Connected"
                      )}
                    </span>
                  </div>
                  <p className="text-[0.7rem] text-[var(--text-muted)] mt-0.5">
                    {settings.googleConnected
                      ? `Linked to ${settings.email} · Syncs Google profile photo & name`
                      : "Connect your Google account for 1-click sign-in & profile sync"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {settings.googleConnected ? (
                  <>
                    <button
                      type="button"
                      onClick={handleSyncOrConnectGoogle}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-input)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Sync Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDisconnectGoogle}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-input)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                    >
                      Disconnect
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleSyncOrConnectGoogle}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--action-primary)] bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] transition cursor-pointer"
                  >
                    Connect Google
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Timezone & Regional */}
        <div className="p-5 sm:p-6 border-t border-[var(--border-surface)] flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-[var(--icon-important)]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Timezone &amp; Regional
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Used for schedule reminders, daily nutrition resets, and weekly
                finance cycles
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="timezone-select"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Primary Timezone
              </label>
              <div className="relative">
                <select
                  id="timezone-select"
                  value={settings.timezone}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      timezone: e.target.value,
                    }))
                  }
                  className="w-full h-10 appearance-none bg-transparent border border-[var(--border-input)] rounded-xl pl-3.5 pr-8 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] cursor-pointer"
                >
                  <option value="Asia/Jakarta">
                    Asia/Jakarta (WIB · GMT+7)
                  </option>
                  <option value="Asia/Makassar">
                    Asia/Makassar (WITA · GMT+8)
                  </option>
                  <option value="Asia/Jayapura">
                    Asia/Jayapura (WIT · GMT+9)
                  </option>
                  <option value="Asia/Singapore">
                    Asia/Singapore (SGT · GMT+8)
                  </option>
                  <option value="UTC">UTC (GMT+0)</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Time Format
              </label>
              <div className="grid grid-cols-2 gap-2 h-10 p-1 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)]">
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({ ...prev, timeFormat: "24h" }))
                  }
                  className={`rounded-lg text-xs font-semibold transition cursor-pointer ${
                    settings.timeFormat === "24h"
                      ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-2xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  24-Hour (13:00)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({ ...prev, timeFormat: "12h" }))
                  }
                  className={`rounded-lg text-xs font-semibold transition cursor-pointer ${
                    settings.timeFormat === "12h"
                      ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-2xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  12-Hour (1:00 PM)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Save Bar for Profile & Timezone */}
        <div className="px-5 sm:px-6 py-3.5 bg-[var(--bg-supporting)]/60 border-t border-[var(--border-surface)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-secondary)]">
            {hasUnsavedProfileOrTimezone
              ? "You have unsaved changes in your Profile or Timezone settings."
              : "Profile, Display Name, and Timezone settings are up to date."}
          </p>

          <button
            type="button"
            disabled={!canSaveProfile}
            onClick={handleSaveProfileAndRegional}
            className="inline-flex items-center gap-2 bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] px-4 py-2 rounded-xl text-xs font-bold shadow-2xs active:translate-y-px transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:hover:bg-[var(--action-primary)]"
          >
            {isSavingProfile ? (
              <Loader mode="inline" size="xs" label="Saving..." />
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save Profile &amp; Timezone</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* =====================================================================
          CARD 2: PELITA AI ENGINE (SYSTEM-MANAGED: MUSE 1.1 DEFAULT / LOCAL)
         ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl shadow-2xs overflow-hidden flex flex-col transition-colors">
        <div className="p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-[var(--icon-important)]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    PELITA AI Engine
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Select which built-in AI engine handles chat, food photos,
                  receipts, and schedules.
                </p>
              </div>
            </div>

            {hasUnsavedAiConfig && (
              <span className="px-2.5 py-1 rounded-full bg-[var(--bg-supporting)] border border-[var(--border-input)] text-[0.65rem] font-bold text-[var(--text-primary)]">
                Unsaved changes
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="ai-provider-select"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              AI Engine
            </label>
            <div className="relative">
              <select
                id="ai-provider-select"
                value={settings.aiProvider}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    aiProvider:
                      e.target.value === "local" ? "local" : "openrouter",
                  }))
                }
                className="w-full h-10 appearance-none bg-transparent border border-[var(--border-input)] rounded-xl pl-3.5 pr-9 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] cursor-pointer"
              >
                <option value="openrouter">Muse 1.1 (Default)</option>
                <option value="local">Qwen 3.5:9B</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0">
              {settings.aiProvider === "openrouter" ? (
                <Cloud className="w-4 h-4" />
              ) : (
                <Cpu className="w-4 h-4" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                {settings.aiProvider === "openrouter"
                  ? "Muse 1.1 (Managed by System)"
                  : "Qwen 3.5:9B (Local AI)"}
              </p>
              <p className="text-[0.7rem] text-[var(--text-secondary)] mt-0.5">
                {settings.aiProvider === "openrouter"
                  ? "Higher vision accuracy for complex meals, receipts, and schedules. Automatically falls back to Local AI if unavailable."
                  : "Runs 100% locally on home server with zero external requests for maximum privacy."}
              </p>
            </div>
          </div>
        </div>

        {/* Save Bar for AI Engine */}
        <div className="px-5 sm:px-6 py-3.5 bg-[var(--bg-supporting)]/60 border-t border-[var(--border-surface)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-secondary)]">
            {hasUnsavedAiConfig
              ? "Click Save to apply your selected AI engine."
              : `Active engine: ${
                  savedAiBaseline === "openrouter" ? "Muse 1.1" : "Local AI"
                }.`}
          </p>

          <button
            type="button"
            disabled={!canSaveAi}
            onClick={handleSaveAiEngineSettings}
            className="inline-flex items-center gap-2 bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] px-4 py-2 rounded-xl text-xs font-bold shadow-2xs active:translate-y-px transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:hover:bg-[var(--action-primary)]"
          >
            {isSavingAi ? (
              <Loader mode="inline" size="xs" label="Saving..." />
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save AI Engine</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
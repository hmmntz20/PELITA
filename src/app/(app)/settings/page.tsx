// src/app/(app)/settings/page.tsx
"use client";

import { useState, useEffect } from "react";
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
  Sparkles,
  Zap,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Lock,
  Cpu,
} from "lucide-react";
import { Loader } from "@/components/ui/loader";

type TimeFormatType = "24h" | "12h";
type AiMode = "builtin" | "custom";
type ProviderId = "gemini" | "openai" | "anthropic" | "groq" | "openrouter";

interface UserSettingsState {
  displayName: string;
  email: string;
  timezone: string;
  timeFormat: TimeFormatType;
  localConnected: boolean;
  googleConnected: boolean;
  googleEmail: string;
  aiMode: AiMode;
  activeProvider: ProviderId;
  activeModel: string;
  apiKey: string;
  autoSwitchOnTokenOut: boolean;
  fallbackModelName: string;
}

interface OptimalAiOption {
  id: string;
  provider: ProviderId;
  providerName: string;
  modelId: string;
  title: string;
  tag: string;
  reason: string;
  speedLabel: string;
  quotaLabel: string;
}

const STORAGE_KEY = "pelita-settings-v2";

const PROVIDER_CATALOG: Record<
  ProviderId,
  {
    name: string;
    placeholderKey: string;
    models: { id: string; name: string }[];
  }
> = {
  gemini: {
    name: "Google Gemini",
    placeholderKey: "AIzaSy...",
    models: [
      { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash (Recommended)" },
      { id: "gemini-2.5-flash-lite", name: "Gemini 2.5 Flash-Lite (High Quota)" },
      { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro" },
    ],
  },
  openai: {
    name: "OpenAI",
    placeholderKey: "sk-proj-...",
    models: [
      { id: "gpt-4o-mini", name: "GPT-4o Mini (Fast & Efficient)" },
      { id: "gpt-4o", name: "GPT-4o" },
    ],
  },
  anthropic: {
    name: "Anthropic Claude",
    placeholderKey: "sk-ant-...",
    models: [
      { id: "claude-3-5-haiku", name: "Claude 3.5 Haiku" },
      { id: "claude-3-7-sonnet", name: "Claude 3.7 Sonnet" },
    ],
  },
  groq: {
    name: "Groq Cloud",
    placeholderKey: "gsk_...",
    models: [
      { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B (Ultra Fast)" },
      { id: "llama-3.2-11b-vision-preview", name: "Llama 3.2 11B Vision" },
    ],
  },
  openrouter: {
    name: "OpenRouter",
    placeholderKey: "sk-or-v1-...",
    models: [
      { id: "deepseek/deepseek-chat:free", name: "DeepSeek V3 (Free Tier)" },
      { id: "google/gemini-2.5-flash-preview", name: "Gemini 2.5 Flash" },
    ],
  },
};

const OPTIMAL_FALLBACK_MODELS: OptimalAiOption[] = [
  {
    id: "opt-1",
    provider: "gemini",
    providerName: "Google Gemini",
    modelId: "gemini-2.5-flash-lite",
    title: "Gemini 2.5 Flash-Lite",
    tag: "Best Overall Fallback",
    reason:
      "Supports receipt photos & meal logs with the largest free daily token quota.",
    speedLabel: "Fast (0.3s)",
    quotaLabel: "Free Quota Available",
  },
  {
    id: "opt-2",
    provider: "groq",
    providerName: "Groq Cloud",
    modelId: "llama-3.3-70b-versatile",
    title: "Llama 3.3 70B Versatile",
    tag: "Fastest Response",
    reason:
      "Instant text responses for schedule agendas and finance categorization when main tokens run out.",
    speedLabel: "Ultra Fast (0.18s)",
    quotaLabel: "Free Tier Ready",
  },
  {
    id: "opt-3",
    provider: "openrouter",
    providerName: "OpenRouter",
    modelId: "deepseek/deepseek-chat:free",
    title: "DeepSeek V3 (Free Endpoint)",
    tag: "Zero-Cost Backup",
    reason:
      "Completely free community model so your assistant stays active even with 0 remaining credits.",
    speedLabel: "Normal (0.5s)",
    quotaLabel: "Unlimited Free Tier",
  },
];

const DEFAULT_STATE: UserSettingsState = {
  displayName: "Hamam",
  email: "hamam@pelita.local",
  timezone: "Asia/Jakarta",
  timeFormat: "24h",
  localConnected: true,
  googleConnected: true,
  googleEmail: "hamam.workspace@gmail.com",
  aiMode: "builtin",
  activeProvider: "gemini",
  activeModel: "gemini-2.5-flash",
  apiKey: "",
  autoSwitchOnTokenOut: true,
  fallbackModelName: "Gemini 2.5 Flash-Lite",
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettingsState>(DEFAULT_STATE);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Collapsible Change Password Panel
  const [showPasswordDrawer, setShowPasswordDrawer] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassText, setShowPassText] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  // AI & Token Optimizer States
  const [showApiKey, setShowApiKey] = useState(false);
  const [isScanningAi, setIsScanningAi] = useState(false);
  const [showOptimalList, setShowOptimalList] = useState(false);

  // Load settings from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<UserSettingsState>;
        setSettings((prev) => ({ ...prev, ...parsed }));
      }
    } catch (e) {
      console.error("Failed to read settings:", e);
    }
  }, []);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  }

  function saveToStorage(next: UserSettingsState, message?: string) {
    setSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
    if (message) showToast(message);
  }

  function handleSaveAll() {
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      saveToStorage(settings, "All settings saved successfully.");
    }, 300);
  }

  function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordStatus(null);

    if (!currentPassword) {
      setPasswordStatus({
        type: "error",
        text: "Please enter your current password.",
      });
      return;
    }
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
    }, 1500);
  }

  function handleFindOptimalAi() {
    setIsScanningAi(true);
    setShowOptimalList(true);
    setTimeout(() => {
      setIsScanningAi(false);
    }, 500);
  }

  function handleSelectOptimalModel(opt: OptimalAiOption) {
    const updated: UserSettingsState = {
      ...settings,
      aiMode: "custom",
      activeProvider: opt.provider,
      activeModel: opt.modelId,
      fallbackModelName: opt.title,
    };
    saveToStorage(
      updated,
      `Switched active AI to ${opt.title} (${opt.providerName}).`
    );
  }

  const avatarLetter = (settings.displayName.trim()[0] || "H").toUpperCase();

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-6 text-[var(--text-primary)]">
      {/* =====================================================================
          HEADER & SAVE BUTTON
         ===================================================================== */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[0.65rem] tracking-[0.18em] uppercase text-[var(--text-muted)] font-semibold mb-1">
            WORKSPACE PREFERENCES
          </p>
          <h1 className="text-[1.85rem] sm:text-[2rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
            Settings
          </h1>
          <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
            Manage your profile, sign-in methods, timezone, and AI assistant.
          </p>
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={handleSaveAll}
          className="flex items-center gap-2 bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xs active:translate-y-px transition cursor-pointer disabled:opacity-60"
        >
          {isSaving ? (
            <Loader mode="inline" size="xs" label="Saving..." />
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Save Changes</span>
            </>
          )}
        </button>
      </div>

      {/* Toast Notification */}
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
          SECTION 1: PROFILE & SIGN-IN ACCOUNTS (LOCAL + GOOGLE)
         ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-5 transition-colors">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center text-sm font-black shrink-0">
            {avatarLetter}
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Profile &amp; Sign-In Accounts
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Your identity and connected login methods (both Local and Google
              can be active together)
            </p>
          </div>
        </div>

        {/* Display Name & Email */}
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

        {/* Connected Accounts List: Local & Google */}
        <div className="pt-4 border-t border-[var(--border-surface)] flex flex-col gap-3">
          <p className="text-xs font-bold text-[var(--text-primary)]">
            Connected Login Methods
          </p>

          {/* 1. Local Account Row + Inline Change Password Drawer */}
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

            {/* Expandable Change Password Form (Only visible when clicked) */}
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
                      className="w-full h-9 bg-transparent border border-[var(--border-input)] rounded-lg px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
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
                      className="w-full h-9 bg-transparent border border-[var(--border-input)] rounded-lg px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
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
                      className="w-full h-9 bg-transparent border border-[var(--border-input)] rounded-lg px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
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
                      className="px-3.5 py-1.5 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold cursor-pointer"
                    >
                      Update Password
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
                    ? `Linked to ${settings.googleEmail} · Works alongside Local password`
                    : "Connect your Google account for 1-click sign-in"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !settings.googleConnected;
                saveToStorage(
                  { ...settings, googleConnected: next },
                  next
                    ? "Google account connected! You can now sign in with both Local and Google."
                    : "Google account disconnected."
                );
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                settings.googleConnected
                  ? "border-[var(--border-input)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  : "border-[var(--action-primary)] bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)]"
              }`}
            >
              {settings.googleConnected ? "Disconnect" : "Connect Google"}
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: TIMEZONE & REGIONAL
         ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-4 transition-colors">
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
                  setSettings((prev) => ({ ...prev, timezone: e.target.value }))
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
      </section>

      {/* =====================================================================
          SECTION 3: AI ASSISTANT & EXTERNAL LLM API CONNECTION
         ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-5 transition-colors">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-[var(--icon-important)]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                AI Assistant &amp; API Connection
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Use PELITA&apos;s default built-in AI or connect your own
                external LLM API key
              </p>
            </div>
          </div>
        </div>

        {/* 2 Simple Radio Choice Cards: Built-in Default AI vs Custom External API */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Choice 1: Default Website AI */}
          <button
            type="button"
            onClick={() =>
              saveToStorage(
                { ...settings, aiMode: "builtin" },
                "Switched to PELITA Default Website AI."
              )
            }
            className={`p-4 rounded-xl border text-left flex flex-col justify-between gap-2 transition cursor-pointer ${
              settings.aiMode === "builtin"
                ? "border-[var(--text-primary)] bg-[var(--bg-supporting)]/70 ring-1 ring-[var(--text-primary)]"
                : "border-[var(--border-surface)] bg-transparent hover:bg-[var(--bg-supporting)]/40"
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                PELITA Built-in AI
              </span>
              <span className="px-2 py-0.5 rounded-full text-[0.6rem] font-bold bg-[var(--action-primary)] text-[var(--action-primary-text)]">
                Default
              </span>
            </div>
            <p className="text-[0.72rem] text-[var(--text-secondary)] leading-relaxed">
              Ready out of the box. Uses the website&apos;s default AI engine
              with zero setup.
            </p>
          </button>

          {/* Choice 2: Connect External LLM API */}
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, aiMode: "custom" }))
            }
            className={`p-4 rounded-xl border text-left flex flex-col justify-between gap-2 transition cursor-pointer ${
              settings.aiMode === "custom"
                ? "border-[var(--text-primary)] bg-[var(--bg-supporting)]/70 ring-1 ring-[var(--text-primary)]"
                : "border-[var(--border-surface)] bg-transparent hover:bg-[var(--bg-supporting)]/40"
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Custom External LLM API
              </span>
              <Cpu className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            </div>
            <p className="text-[0.72rem] text-[var(--text-secondary)] leading-relaxed">
              Connect your own API key from Gemini, OpenAI, Claude, Groq, or
              OpenRouter.
            </p>
          </button>
        </div>

        {/* Progressive Form: Only shown when "Custom External LLM API" is selected */}
        {settings.aiMode === "custom" && (
          <div className="p-4 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/40 flex flex-col gap-4 animate-in fade-in duration-150">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Select Provider */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  AI Provider
                </label>
                <div className="relative">
                  <select
                    value={settings.activeProvider}
                    onChange={(e) => {
                      const nextProv = e.target.value as ProviderId;
                      setSettings((prev) => ({
                        ...prev,
                        activeProvider: nextProv,
                        activeModel: PROVIDER_CATALOG[nextProv].models[0].id,
                      }));
                    }}
                    className="w-full h-10 appearance-none bg-[var(--surface)] border border-[var(--border-input)] rounded-xl pl-3.5 pr-8 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] cursor-pointer"
                  >
                    {Object.entries(PROVIDER_CATALOG).map(([id, info]) => (
                      <option key={id} value={id}>
                        {info.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Select Model */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  AI Model
                </label>
                <div className="relative">
                  <select
                    value={settings.activeModel}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        activeModel: e.target.value,
                      }))
                    }
                    className="w-full h-10 appearance-none bg-[var(--surface)] border border-[var(--border-input)] rounded-xl pl-3.5 pr-8 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] cursor-pointer"
                  >
                    {PROVIDER_CATALOG[settings.activeProvider].models.map(
                      (m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      )
                    )}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* API Key Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                API Key ({PROVIDER_CATALOG[settings.activeProvider].name})
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <Key className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                  <input
                    type={showApiKey ? "text" : "password"}
                    value={settings.apiKey}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        apiKey: e.target.value,
                      }))
                    }
                    placeholder={`Paste your ${
                      PROVIDER_CATALOG[settings.activeProvider].name
                    } key (${
                      PROVIDER_CATALOG[settings.activeProvider].placeholderKey
                    })`}
                    className="w-full h-10 bg-[var(--surface)] border border-[var(--border-input)] rounded-xl pl-9 pr-9 text-xs font-mono text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-3 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showApiKey ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    saveToStorage(
                      settings,
                      `Connected to ${
                        PROVIDER_CATALOG[settings.activeProvider].name
                      } (${settings.activeModel}).`
                    )
                  }
                  className="h-10 px-4 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold shrink-0 transition cursor-pointer"
                >
                  Connect AI
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            SMART FALLBACK: CARI AI OPTIMAL SAAT TOKEN HABIS
           =================================================================== */}
        <div className="pt-4 border-t border-[var(--border-surface)] flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--icon-important)]" />
                <h3 className="text-xs font-bold text-[var(--text-primary)]">
                  Out of Tokens? Find Optimal Backup AI
                </h3>
              </div>
              <p className="text-[0.72rem] text-[var(--text-secondary)] mt-0.5">
                Automatically switch or scan for the best free/available AI
                model when your token quota runs out.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {/* Toggle Auto-Switch */}
              <button
                type="button"
                onClick={() => {
                  const next = !settings.autoSwitchOnTokenOut;
                  saveToStorage(
                    { ...settings, autoSwitchOnTokenOut: next },
                    next
                      ? "Auto-switch on token exhaustion enabled."
                      : "Auto-switch on token exhaustion disabled."
                  );
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  settings.autoSwitchOnTokenOut
                    ? "bg-[var(--bg-supporting)] border-[var(--border-input)] text-[var(--text-primary)]"
                    : "bg-transparent border-[var(--border-surface)] text-[var(--text-muted)]"
                }`}
              >
                Auto-Switch: {settings.autoSwitchOnTokenOut ? "ON" : "OFF"}
              </button>

              {/* Scan Button */}
              <button
                type="button"
                disabled={isScanningAi}
                onClick={handleFindOptimalAi}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
              >
                {isScanningAi ? (
                  <Loader mode="inline" size="xs" label="Scanning..." />
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Find Optimal AI</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* List of Optimal AI Models (Shown when user clicks "Find Optimal AI") */}
          {showOptimalList && !isScanningAi && (
            <div className="grid grid-cols-1 gap-2.5 pt-1 animate-in fade-in duration-150">
              {OPTIMAL_FALLBACK_MODELS.map((opt) => {
                const isCurrent =
                  settings.aiMode === "custom" &&
                  settings.activeModel === opt.modelId;

                return (
                  <div
                    key={opt.id}
                    className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[var(--border-input)] transition"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          {opt.title}
                        </span>
                        <span className="text-[0.68rem] text-[var(--text-muted)]">
                          by {opt.providerName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border-surface)] text-[0.6rem] font-bold text-[var(--text-primary)]">
                          {opt.tag}
                        </span>
                      </div>
                      <p className="text-[0.72rem] text-[var(--text-secondary)] mt-1">
                        {opt.reason}
                      </p>
                      <div className="flex items-center gap-3 mt-1.5 text-[0.65rem] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                          <Zap className="w-3 h-3" />
                          {opt.speedLabel}
                        </span>
                        <span>·</span>
                        <span>{opt.quotaLabel}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectOptimalModel(opt)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer shrink-0 ${
                        isCurrent
                          ? "border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)]"
                          : "border-[var(--action-primary)] bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)]"
                      }`}
                    >
                      {isCurrent ? "Currently Active" : "Use This AI"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
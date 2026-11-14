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
  Sparkles,
  ChevronDown,
  ChevronUp,
  Lock,
  Plus,
  Pencil,
  Trash2,
  Cpu,
} from "lucide-react";
import { Loader } from "@/components/ui/loader";

export type TimeFormatType = "24h" | "12h";
export type AiMode = "builtin" | "custom";
export type ProviderId =
  | "gemini"
  | "openai"
  | "anthropic"
  | "groq"
  | "openrouter";

export interface ExternalApiKeyItem {
  id: string;
  apiKey: string;
  provider: ProviderId | null;
  providerName: string;
  status: "editing" | "connecting" | "connected";
  availableModels: { id: string; name: string }[];
  selectedModel: string;
  error?: string | null;
}

export interface UserSettingsState {
  displayName: string;
  email: string;
  timezone: string;
  timeFormat: TimeFormatType;
  localConnected: boolean;
  googleConnected: boolean;
  googleEmail: string;
  aiMode: AiMode;
  activeKeyId: string | null;
  externalKeys: ExternalApiKeyItem[];
  activeProvider: ProviderId;
  activeModel: string;
  apiKey: string;
  autoSwitchOptimalAi: boolean;
  autoSwitchOnTokenOut?: boolean;
  fallbackModelName: string;
}

export const SETTINGS_STORAGE_KEY = "pelita-settings-v2";
export const SETTINGS_SYNC_EVENT = "pelita-settings-updated";

/**
 * Deteksi otomatis AI Provider berdasarkan awalan API Key
 * (Fleksibel agar API Key Gemini selalu terdeteksi dan tombol Connect langsung aktif)
 */
export function detectProviderClient(
  rawKey: string
): { provider: ProviderId; providerName: string } | null {
  const key = rawKey.replace(/\s+/g, "").replace(/^["']|["']$/g, "");
  if (key.length < 8) return null;

  const lower = key.toLowerCase();
  if (lower.startsWith("aiza")) {
    return { provider: "gemini", providerName: "Google Gemini" };
  }
  if (lower.startsWith("sk-ant")) {
    return { provider: "anthropic", providerName: "Anthropic Claude" };
  }
  if (lower.startsWith("sk-or")) {
    return { provider: "openrouter", providerName: "OpenRouter" };
  }
  if (lower.startsWith("gsk_")) {
    return { provider: "groq", providerName: "Groq Cloud" };
  }
  if (lower.startsWith("sk-")) {
    return { provider: "openai", providerName: "OpenAI" };
  }
  return { provider: "gemini", providerName: "Google Gemini" };
}

const DEFAULT_STATE: UserSettingsState = {
  displayName: "Hamam",
  email: "hamam@pelita.local",
  timezone: "Asia/Jakarta",
  timeFormat: "24h",
  localConnected: true,
  googleConnected: false,
  googleEmail: "",
  aiMode: "builtin",
  activeKeyId: null,
  externalKeys: [],
  activeProvider: "gemini",
  activeModel: "gemini-2.5-flash",
  apiKey: "",
  autoSwitchOptimalAi: true,
  fallbackModelName: "PELITA Built-in AI",
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettingsState>(DEFAULT_STATE);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Collapsible Change Password Panel (Khusus Akun Local)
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

  // State visibilitas teks API Key per item ID
  const [visibleKeyIds, setVisibleKeyIds] = useState<Record<string, boolean>>(
    {}
  );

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
    async function loadSettings() {
      try {
        const savedLocal = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (savedLocal) {
          const parsed = JSON.parse(savedLocal) as Partial<UserSettingsState>;
          setSettings((prev) => ({
            ...prev,
            ...parsed,
            externalKeys: Array.isArray(parsed.externalKeys)
              ? parsed.externalKeys
              : prev.externalKeys,
          }));
        }

        const res = await fetch("/api/settings", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data.settings) {
            setSettings((prev) => ({
              ...prev,
              ...data.settings,
              externalKeys: Array.isArray(data.settings.externalKeys)
                ? data.settings.externalKeys
                : [],
            }));
            broadcastSettingsToWorkspace(data.settings);
          }
        }
      } catch (e) {
        console.error("Failed to load settings:", e);
      }
    }
    loadSettings();
  }, [broadcastSettingsToWorkspace]);

  async function persistSettingsToBackend(
    next: UserSettingsState,
    message?: string
  ) {
    const activeExternal =
      next.externalKeys.find(
        (k) => k.id === next.activeKeyId && k.status === "connected"
      ) || next.externalKeys.find((k) => k.status === "connected");

    const normalized: UserSettingsState = {
      ...next,
      activeProvider: activeExternal?.provider || next.activeProvider,
      activeModel: activeExternal?.selectedModel || next.activeModel,
      apiKey: activeExternal?.apiKey || "",
    };

    setSettings(normalized);
    broadcastSettingsToWorkspace(normalized);

    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalized),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setSettings(data.settings);
          broadcastSettingsToWorkspace(data.settings);
        }
      }
    } catch (e) {
      console.error("Failed to persist settings to DB:", e);
    }

    if (message) showToast(message);
  }

  async function handleSaveAll() {
    setIsSaving(true);
    await persistSettingsToBackend(
      settings,
      "Workspace settings & AI configuration saved."
    );
    setIsSaving(false);
  }

  async function handleToggleGoogleLink() {
    const nextConnect = !settings.googleConnected;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: settings.email,
          toggleGoogle: nextConnect,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setSettings(data.settings);
          broadcastSettingsToWorkspace(data.settings);
        }
      }
      showToast(
        nextConnect
          ? `Google account (${settings.email}) linked! You can now sign in via both Local password and Google.`
          : "Google OAuth unlinked. Your Local password login remains active."
      );
    } catch (err) {
      console.error("Failed to toggle Google link:", err);
    }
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
        text:
          data.message ||
          "Local account password updated! Google connection remains intact.",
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

  // =========================================================================
  // HANDLER MULTI-API KEY EXTERNAL & AUTO-DETECT PROVIDER + MODELS
  // =========================================================================
  function handleAddExternalKeySlot() {
    const newSlot: ExternalApiKeyItem = {
      id: `key-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      apiKey: "",
      provider: null,
      providerName: "",
      status: "editing",
      availableModels: [],
      selectedModel: "",
      error: null,
    };

    setSettings((prev) => ({
      ...prev,
      externalKeys: [...prev.externalKeys, newSlot],
    }));
  }

  function handleKeyInputChange(id: string, value: string) {
    const detected = detectProviderClient(value);
    setSettings((prev) => ({
      ...prev,
      externalKeys: prev.externalKeys.map((item) =>
        item.id === id
          ? {
              ...item,
              apiKey: value,
              provider: detected ? detected.provider : null,
              providerName: detected ? detected.providerName : "",
              error: null,
            }
          : item
      ),
    }));
  }

  async function handleConnectApiKey(id: string) {
    const target = settings.externalKeys.find((k) => k.id === id);
    if (!target || target.apiKey.trim().length < 8) return;

    setSettings((prev) => ({
      ...prev,
      externalKeys: prev.externalKeys.map((item) =>
        item.id === id ? { ...item, status: "connecting", error: null } : item
      ),
    }));

    try {
      const res = await fetch("/api/ai/verify-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: target.apiKey }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSettings((prev) => ({
          ...prev,
          externalKeys: prev.externalKeys.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: "editing",
                  error: data.error || "Invalid API key.",
                }
              : item
          ),
        }));
        return;
      }

      const fetchedModels: { id: string; name: string }[] = Array.isArray(
        data.models
      )
        ? data.models
        : [];
      const chosenModel =
        target.selectedModel &&
        fetchedModels.some((m) => m.id === target.selectedModel)
          ? target.selectedModel
          : data.defaultModel || fetchedModels[0]?.id || "";

      const cleanKey = target.apiKey.replace(/\s+/g, "");

      const updatedKeys = settings.externalKeys.map((item) =>
        item.id === id
          ? {
              ...item,
              apiKey: cleanKey,
              provider: data.provider as ProviderId,
              providerName: String(data.providerName),
              status: "connected" as const,
              availableModels: fetchedModels,
              selectedModel: chosenModel,
              error: null,
            }
          : item
      );

      const nextState: UserSettingsState = {
        ...settings,
        aiMode: "custom",
        activeKeyId: id,
        externalKeys: updatedKeys,
        activeProvider: data.provider,
        activeModel: chosenModel,
        apiKey: cleanKey,
      };

      await persistSettingsToBackend(
        nextState,
        `Connected to ${data.providerName} (${fetchedModels.length} models available).`
      );
    } catch {
      setSettings((prev) => ({
        ...prev,
        externalKeys: prev.externalKeys.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "editing",
                error: "Network error while verifying API key.",
              }
            : item
        ),
      }));
    }
  }

  function handleUnlockKeyForEdit(id: string) {
    setSettings((prev) => ({
      ...prev,
      externalKeys: prev.externalKeys.map((item) =>
        item.id === id ? { ...item, status: "editing", error: null } : item
      ),
    }));
  }

  async function handleRemoveExternalKey(id: string) {
    const remaining = settings.externalKeys.filter((item) => item.id !== id);
    const nextConnected = remaining.find((k) => k.status === "connected");

    const nextState: UserSettingsState = {
      ...settings,
      externalKeys: remaining,
      aiMode:
        settings.activeKeyId === id
          ? nextConnected
            ? "custom"
            : "builtin"
          : settings.aiMode,
      activeKeyId:
        settings.activeKeyId === id
          ? nextConnected?.id || null
          : settings.activeKeyId,
    };

    await persistSettingsToBackend(nextState, "API key removed.");
  }

  async function handleSelectModelForKey(id: string, modelId: string) {
    const updatedKeys = settings.externalKeys.map((item) =>
      item.id === id ? { ...item, selectedModel: modelId } : item
    );

    const nextState: UserSettingsState = {
      ...settings,
      aiMode: "custom",
      activeKeyId: id,
      externalKeys: updatedKeys,
    };

    await persistSettingsToBackend(
      nextState,
      `Active model updated to ${modelId}.`
    );
  }

  async function handleSelectActiveAiSource(
    mode: "builtin" | "custom",
    keyId?: string
  ) {
    const nextState: UserSettingsState = {
      ...settings,
      aiMode: mode,
      activeKeyId: mode === "builtin" ? null : keyId || settings.activeKeyId,
    };

    await persistSettingsToBackend(
      nextState,
      mode === "builtin"
        ? "Switched active AI to PELITA Built-in AI (Default)."
        : "Switched active AI to selected External API Key."
    );
  }

  const connectedExternalKeys = useMemo(
    () => settings.externalKeys.filter((k) => k.status === "connected"),
    [settings.externalKeys]
  );

  const activeAiSummaryLabel = useMemo(() => {
    if (settings.aiMode === "builtin") {
      return "PELITA Built-in AI (Default)";
    }
    const activeExt =
      connectedExternalKeys.find((k) => k.id === settings.activeKeyId) ||
      connectedExternalKeys[0];
    if (activeExt) {
      return `${activeExt.providerName} · ${activeExt.selectedModel}`;
    }
    return "PELITA Built-in AI (Default)";
  }, [settings.aiMode, settings.activeKeyId, connectedExternalKeys]);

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
            Manage your profile, dual sign-in identity, timezone, and AI
            assistant engine.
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
          SECTION 1: PROFILE & UNIFIED SIGN-IN IDENTITY (LOCAL + GOOGLE)
         ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-5 transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-3">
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

          {settings.localConnected && settings.googleConnected && (
            <span className="px-2.5 py-1 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.62rem] font-bold uppercase tracking-wider">
              Dual Login Active (Local + Google)
            </span>
          )}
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
                      className="px-3.5 py-1.5 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold cursor-pointer disabled:opacity-60"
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
                    ? `Linked to ${settings.email} · Works alongside Local password`
                    : "Connect your Google account for 1-click sign-in"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleGoogleLink}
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
          SECTION 3: AI ASSISTANT & MULTI-API KEY ENGINE
         ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col gap-5 transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-[var(--icon-important)]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                AI Assistant &amp; Multi-API Key Engine
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Uses PELITA Built-in AI by default. Add one or more external API
                keys with automatic provider &amp; model detection.
              </p>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.68rem] font-semibold text-[var(--text-primary)]">
            Active Engine: <strong>{activeAiSummaryLabel}</strong>
          </span>
        </div>

        {/* 1. DEFAULT CARD: PELITA BUILT-IN AI */}
        <div
          onClick={() => handleSelectActiveAiSource("builtin")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleSelectActiveAiSource("builtin");
            }
          }}
          className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 transition cursor-pointer select-none ${
            settings.aiMode === "builtin"
              ? "border-[var(--text-primary)] bg-[var(--bg-supporting)]/75 ring-1 ring-[var(--text-primary)] shadow-2xs"
              : "border-[var(--border-surface)] bg-[var(--bg-supporting)]/30 hover:bg-[var(--bg-supporting)]/60"
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  PELITA Built-in AI
                </span>
                <span className="px-2 py-0.5 rounded-full text-[0.6rem] font-bold bg-[var(--action-primary)] text-[var(--action-primary-text)]">
                  Default
                </span>
                <span className="px-2 py-0.5 rounded-md border border-[var(--border-surface)] bg-[var(--surface)] text-[0.6rem] font-medium text-[var(--text-muted)]">
                  Local Ollama Ready
                </span>
              </div>
              <p className="text-[0.72rem] text-[var(--text-secondary)] mt-1">
                Selected automatically by default. Works out of the box without
                requiring an external API key.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                settings.aiMode === "builtin"
                  ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                  : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)]"
              }`}
            >
              {settings.aiMode === "builtin" ? "Active Default" : "Use Default"}
            </span>
          </div>
        </div>

        {/* 2. DAFTAR EXTERNAL API KEYS & TOMBOL ADD API KEY */}
        <div className="flex flex-col gap-3 pt-2 border-t border-[var(--border-surface)]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-[var(--text-primary)]">
                External LLM API Keys ({settings.externalKeys.length})
              </h3>
              <p className="text-[0.7rem] text-[var(--text-muted)]">
                Paste your API key — the system automatically detects the
                provider and loads available models
              </p>
            </div>
          </div>

          {settings.externalKeys.length > 0 && (
            <div className="flex flex-col gap-3">
              {settings.externalKeys.map((item, index) => {
                const liveDetected = detectProviderClient(item.apiKey);
                const canClickConnect = item.apiKey.trim().length >= 8;
                const isConnected = item.status === "connected";
                const isConnecting = item.status === "connecting";
                const isLocked = isConnected || isConnecting;
                const isKeyVisible = Boolean(visibleKeyIds[item.id]);
                const isActiveExternal =
                  settings.aiMode === "custom" &&
                  settings.activeKeyId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 flex flex-col gap-3.5 transition ${
                      isActiveExternal
                        ? "border-[var(--text-primary)] bg-[var(--bg-supporting)]/70 ring-1 ring-[var(--text-primary)]"
                        : "border-[var(--border-surface)] bg-[var(--bg-supporting)]/35"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                          <Cpu className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                          <span>API Key #{index + 1}</span>
                        </span>

                        {liveDetected ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-surface)] text-[0.65rem] font-bold text-[var(--text-primary)]">
                            <Check className="w-2.5 h-2.5" />
                            Auto-Detected:{" "}
                            {item.providerName || liveDetected.providerName}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full border border-[var(--border-surface)] text-[0.62rem] font-medium text-[var(--text-muted)]">
                            Waiting for valid API key...
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {isConnected && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectActiveAiSource("custom", item.id)
                            }
                            className={`px-2.5 py-1 rounded-lg text-[0.68rem] font-semibold border transition cursor-pointer ${
                              isActiveExternal
                                ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {isActiveExternal
                              ? "Active in Chat"
                              : "Use This Key"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveExternalKey(item.id)}
                          title="Remove API key"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative flex-1 flex items-center">
                        <Key className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                        <input
                          type={isKeyVisible ? "text" : "password"}
                          value={item.apiKey}
                          readOnly={isLocked}
                          disabled={isLocked}
                          onChange={(e) =>
                            handleKeyInputChange(item.id, e.target.value)
                          }
                          placeholder="Paste API key (AIzaSy..., sk-proj-..., sk-ant-..., gsk_..., sk-or-...)"
                          className={`w-full h-10 rounded-xl border pl-9 pr-9 text-xs font-mono outline-none transition [&::-ms-reveal]:hidden [&::-webkit-credentials-auto-fill-button]:hidden ${
                            isLocked
                              ? "bg-[var(--bg-supporting)] border-[var(--border-surface)] text-[var(--text-secondary)] cursor-not-allowed select-none"
                              : "bg-[var(--surface)] border-[var(--border-input)] text-[var(--text-primary)] focus:border-[var(--text-primary)]"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleKeyIds((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          className="absolute right-3 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          title={isKeyVisible ? "Hide key" : "Show key"}
                        >
                          {isKeyVisible ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isConnected ? (
                          <>
                            <button
                              type="button"
                              disabled
                              className="h-10 px-4 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 opacity-80 cursor-not-allowed"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                              <span>Connected</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleUnlockKeyForEdit(item.id)}
                              className="h-10 px-3.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={!canClickConnect || isConnecting}
                            onClick={() => handleConnectApiKey(item.id)}
                            className="h-10 px-4 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {isConnecting ? (
                              <Loader
                                mode="inline"
                                size="xs"
                                label="Connecting..."
                              />
                            ) : (
                              "Connect"
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {item.error && (
                      <p className="text-[0.7rem] text-[var(--text-primary)] font-medium flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.error}</span>
                      </p>
                    )}

                    {isConnected && item.availableModels.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-in fade-in duration-150">
                        <div>
                          <span className="text-xs font-semibold text-[var(--text-primary)] block">
                            Available Models on This API Key (
                            {item.availableModels.length})
                          </span>
                          <span className="text-[0.68rem] text-[var(--text-muted)]">
                            Automatically fetched from {item.providerName}
                          </span>
                        </div>

                        <div className="relative min-w-[240px]">
                          <select
                            aria-label="Select AI Model"
                            value={item.selectedModel}
                            onChange={(e) =>
                              handleSelectModelForKey(item.id, e.target.value)
                            }
                            className="w-full h-9 appearance-none bg-[var(--surface)] border border-[var(--border-input)] rounded-xl pl-3.5 pr-8 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] cursor-pointer"
                          >
                            {item.availableModels.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleAddExternalKeySlot}
            className="w-full py-2.5 px-4 rounded-xl border border-dashed border-[var(--border-input)] bg-[var(--bg-supporting)]/40 hover:bg-[var(--bg-supporting)] hover:border-[var(--text-primary)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {settings.externalKeys.length === 0
                ? "Add External API Key"
                : "Add Another API Key"}
            </span>
          </button>
        </div>

        {/* 3. AUTO-SWITCH OPTIMAL AI */}
        <div className="pt-4 border-t border-[var(--border-surface)]">
          <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 max-w-xl">
              <div className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4 text-[var(--icon-important)]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">
                    Auto-Switch Optimal AI Model
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-surface)] text-[0.6rem] font-semibold text-[var(--text-secondary)]">
                    {1 + connectedExternalKeys.length} AI{" "}
                    {1 + connectedExternalKeys.length === 1
                      ? "Source"
                      : "Sources"}{" "}
                    Available
                  </span>
                </div>
                <p className="text-[0.72rem] text-[var(--text-secondary)] mt-1 leading-relaxed">
                  Automatically selects the most optimal AI model across PELITA
                  Built-in AI and your connected external API keys for each
                  response, and seamlessly switches if a key runs out of tokens.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.autoSwitchOptimalAi}
              onClick={() => {
                const next = !settings.autoSwitchOptimalAi;
                persistSettingsToBackend(
                  { ...settings, autoSwitchOptimalAi: next },
                  next
                    ? "Auto-Switch Optimal AI enabled across all available models."
                    : "Auto-Switch Optimal AI disabled."
                );
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer shrink-0 ${
                settings.autoSwitchOptimalAi
                  ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)] shadow-2xs"
                  : "bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border-input)] hover:text-[var(--text-primary)]"
              }`}
            >
              {settings.autoSwitchOptimalAi
                ? "Auto-Switch: ON"
                : "Auto-Switch: OFF"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
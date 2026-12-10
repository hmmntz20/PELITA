// src/components/app-sidebar.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  Calendar,
  Wallet,
  Apple,
  Settings,
  ShieldCheck,
  LogOut,
  X,
} from "lucide-react";
import { Loader } from "@/components/ui/loader";
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_SYNC_EVENT,
  UserSettingsState,
} from "@/app/(app)/settings/page";

interface NavItem {
  href: string;
  label: string;
  badge?: number;
  icon: React.ComponentType<{ className?: string }>;
}

function getTodayIsoString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [scheduleBadgeCount, setScheduleBadgeCount] = useState<number>(0);

  // State Identitas User Dinamis di Bawah Sidebar
  const [userDisplayName, setUserDisplayName] = useState<string>("Hamam");
  const [userEmail, setUserEmail] = useState<string>("Personal workspace");
  const [userAvatarUrl, setUserAvatarUrl] = useState<string>("");
  const [avatarLoadError, setAvatarLoadError] = useState<boolean>(false);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [userAvatarUrl]);

  const fetchScheduleBadgeCount = useCallback(async () => {
    try {
      const res = await fetch("/api/schedule", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data.agendas)) return;

      const todayIso = getTodayIsoString();
      const count = data.agendas.filter(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (ag: any) => !ag.isCompleted && String(ag.date) <= todayIso
      ).length;

      setScheduleBadgeCount(count);
    } catch {
      // Abaikan jika gagal memuat
    }
  }, []);

  const syncUserIdentity = useCallback(async () => {
    try {
      const rawLocal = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (rawLocal) {
        const parsed = JSON.parse(rawLocal) as Partial<UserSettingsState>;
        if (parsed.displayName) setUserDisplayName(parsed.displayName);
        if (parsed.email) setUserEmail(parsed.email);
        if (typeof parsed.avatarUrl === "string")
          setUserAvatarUrl(parsed.avatarUrl);
      }

      const res = await fetch("/api/settings", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setUserDisplayName(data.settings.displayName || "Hamam");
          setUserEmail(data.settings.email || "Personal workspace");
          setUserAvatarUrl(data.settings.avatarUrl || "");
        }
      }
    } catch {
      // Fallback aman
    }
  }, []);

  useEffect(() => {
    fetchScheduleBadgeCount();
    syncUserIdentity();
  }, [pathname, fetchScheduleBadgeCount, syncUserIdentity]);

  useEffect(() => {
    const handleSettingsSync = (e: Event) => {
      const custom = e as CustomEvent<UserSettingsState>;
      if (custom.detail) {
        if (custom.detail.displayName)
          setUserDisplayName(custom.detail.displayName);
        if (custom.detail.email) setUserEmail(custom.detail.email);
        if (typeof custom.detail.avatarUrl === "string") {
          setUserAvatarUrl(custom.detail.avatarUrl);
        }
      } else {
        syncUserIdentity();
      }
    };

    const handleScheduleSync = () => {
      fetchScheduleBadgeCount();
    };

    window.addEventListener(SETTINGS_SYNC_EVENT, handleSettingsSync);
    window.addEventListener("pelita-schedule-updated", handleScheduleSync);
    window.addEventListener("focus", handleScheduleSync);

    return () => {
      window.removeEventListener(SETTINGS_SYNC_EVENT, handleSettingsSync);
      window.removeEventListener("pelita-schedule-updated", handleScheduleSync);
      window.removeEventListener("focus", handleScheduleSync);
    };
  }, [fetchScheduleBadgeCount, syncUserIdentity]);

  useEffect(() => {
    if (!showLogoutModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoggingOut) {
        setShowLogoutModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showLogoutModal, isLoggingOut]);

  async function handleConfirmLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("Sign out error:", err);
    } finally {
      router.push("/sign-in");
      router.refresh();
    }
  }

  const navItems: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
    {
      href: "/schedule",
      label: "Schedule",
      badge: scheduleBadgeCount,
      icon: Calendar,
    },
    { href: "/finance", label: "Finance", icon: Wallet },
    { href: "/nutrition", label: "Nutrition", icon: Apple },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  const userInitial = (userDisplayName.trim()[0] || "H").toUpperCase();
  const showGoogleAvatar = Boolean(userAvatarUrl && !avatarLoadError);

  return (
    <>
      <aside className="w-[250px] shrink-0 flex flex-col border-r border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] h-full select-none transition-colors duration-200">
        {/* Brand Logo */}
        <div className="px-[18px] pt-5 pb-3">
          <Link href="/dashboard" className="flex items-center gap-2.5 group">
            <div className="w-[35px] h-[35px] bg-[var(--action-primary)] rounded-[10px] flex items-center justify-center gap-[2.5px] shrink-0 shadow-2xs transition-colors">
              <span className="w-[3px] h-[13px] bg-[var(--action-primary-text)] rounded-full inline-block" />
              <span className="w-[3px] h-[19px] bg-[var(--action-primary-text)] rounded-full inline-block" />
              <span className="w-[3px] h-[11px] bg-[var(--action-primary-text)] rounded-full inline-block" />
            </div>
            <div className="flex items-start">
              <span className="text-[1.35rem] font-black tracking-wider text-[var(--text-primary)] leading-none">
                PELITA
              </span>
              <span className="w-2 h-2 rounded-full border-[1.5px] border-[var(--text-muted)] inline-block ml-0.5 -mt-1" />
            </div>
          </Link>
        </div>

        {/* Tailscale Connected badge */}
        <div className="mx-[18px] mt-1 mb-2 px-3.5 py-1.5 rounded-full bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-between transition-colors">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--text-primary)] shrink-0" />
            <span className="text-[0.75rem] text-[var(--text-primary)] font-medium">
              Tailscale: Connected
            </span>
          </div>
          <ShieldCheck className="w-4 h-4 text-[var(--text-muted)]" />
        </div>

        {/* Workspace Section Header */}
        <div className="px-[18px] mt-4 mb-2">
          <p className="text-[0.68rem] tracking-[0.2em] uppercase text-[var(--text-muted)] font-semibold">
            WORKSPACE
          </p>
        </div>

        {/* Navigation Items */}
        <nav className="flex flex-col gap-[7px] px-[18px] flex-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            const IconComponent = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-3.5 h-[47px] rounded-xl transition-all ${
                  isActive
                    ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] font-bold shadow-2xs"
                    : "text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-supporting)] hover:text-[var(--text-primary)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <IconComponent
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive
                        ? "text-[var(--action-primary-text)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  />
                  <span className="text-[0.875rem]">{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    title="Today's active & overdue agendas"
                    className={`text-xs px-2 py-0.5 rounded-md border font-medium tabular-nums ${
                      isActive
                        ? "border-[var(--action-primary-text)]/20 bg-[var(--action-primary-text)]/15 text-[var(--action-primary-text)]"
                        : "border-[var(--border-input)] text-[var(--text-muted)] bg-[var(--surface)]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Dynamic User Profile Card */}
        <div className="px-[18px] pb-[18px] pt-3 border-t border-[var(--border-surface)]">
          <div className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] p-2.5 flex items-center justify-between transition-colors">
            <Link
              href="/settings"
              className="flex items-center gap-2.5 min-w-0 flex-1 group"
              title="Open account settings"
            >
              {showGoogleAvatar ? (
                <img
                  src={userAvatarUrl}
                  alt={userDisplayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="w-7 h-7 rounded-full object-cover border border-[var(--border-surface)] shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0 text-xs font-bold">
                  {userInitial}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[0.78rem] font-bold text-[var(--text-primary)] truncate leading-tight group-hover:underline">
                  {userDisplayName}
                </p>
                <p className="text-[0.62rem] text-[var(--text-muted)] truncate">
                  {userEmail}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* LOGOUT CONFIRMATION MODAL POPUP */}
      {showLogoutModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150 select-none"
          onClick={() => {
            if (!isLoggingOut) setShowLogoutModal(false);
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
                onClick={() => setShowLogoutModal(false)}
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
                Your current session will be ended. You will need to sign in
                again to access your workspace.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => setShowLogoutModal(false)}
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
      )}
    </>
  );
}
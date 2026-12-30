// src/components/app-sidebar.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Calendar,
  Wallet,
  Apple,
  Settings,
  LogOut,
  Bot,
} from "lucide-react";
import { LogoutConfirmModal } from "@/components/logout-confirm-modal";
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_SYNC_EVENT,
  UserSettingsState,
} from "@/lib/settings-client";

interface NavItem {
  href: string;
  label: string;
  badge?: number;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

interface AppSidebarProps {
  aiChatOpen?: boolean;
  onOpenAiChat?: () => void;
}

function getTodayIsoString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AppSidebar({ aiChatOpen = false, onOpenAiChat }: AppSidebarProps) {
  const pathname = usePathname();

  const [showLogoutModal, setShowLogoutModal] = useState(false);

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

  const isRouteActive = (href: string) =>
    pathname === href || (href !== "/dashboard" && pathname.startsWith(href));

  function renderAvatar(sizeClass: string, textClass = "text-xs") {
    return showGoogleAvatar ? (
      <img
        src={userAvatarUrl}
        alt={userDisplayName}
        referrerPolicy="no-referrer"
        onError={() => setAvatarLoadError(true)}
        className={`${sizeClass} rounded-full object-cover border border-[var(--border-surface)] shrink-0`}
      />
    ) : (
      <div
        className={`${sizeClass} ${textClass} rounded-full bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0 font-bold`}
      >
        {userInitial}
      </div>
    );
  }

  function renderRailTooltip(label: string) {
    return (
      <span
        role="tooltip"
        className="xl:hidden pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.72rem] font-semibold px-2.5 py-1.5 shadow-lg opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-all duration-150"
      >
        {label}
      </span>
    );
  }

  return (
    <>
      {/* =====================================================================
          DESKTOP (≥1280px): FULL SIDEBAR · TABLET (768–1279px): ICON RAIL
         ===================================================================== */}
      <aside className="hidden md:flex relative z-40 w-[76px] xl:w-[250px] shrink-0 flex-col border-r border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] h-full select-none transition-[width,background-color] duration-300 ease-out">
        {/* Brand Logo */}
        <div className="pt-5 pb-3 px-0 xl:px-[18px] flex justify-center xl:justify-start">
          <Link
            href="/dashboard"
            aria-label="PELITA Dashboard"
            className="group relative flex items-center gap-2.5"
          >
            <div className="w-[35px] h-[35px] bg-[var(--action-primary)] rounded-[10px] flex items-center justify-center gap-[2.5px] shrink-0 shadow-2xs transition-transform group-hover:scale-105">
              <span className="w-[3px] h-[13px] bg-[var(--action-primary-text)] rounded-full inline-block" />
              <span className="w-[3px] h-[19px] bg-[var(--action-primary-text)] rounded-full inline-block" />
              <span className="w-[3px] h-[11px] bg-[var(--action-primary-text)] rounded-full inline-block" />
            </div>
            <span className="hidden xl:inline text-[1.35rem] font-black tracking-wider text-[var(--text-primary)] leading-none">
              PELITA
            </span>
          </Link>
        </div>

        {/* Divider below brand header (consistent in full & minimized states) */}
        <div
          aria-hidden="true"
          className="mx-auto xl:mx-[18px] my-3 h-px w-8 xl:w-auto bg-[var(--border-surface)]"
        />

        {/* Navigation Items */}
        <nav className="flex flex-col gap-[7px] px-3.5 xl:px-[18px] flex-1 overflow-visible xl:overflow-y-auto">
          {navItems.map((item) => {
            const isActive = isRouteActive(item.href);
            const IconComponent = item.icon;
            const hasBadge = item.badge !== undefined;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex items-center justify-center xl:justify-between h-[47px] w-[47px] xl:w-auto mx-auto xl:mx-0 xl:px-3.5 rounded-xl transition-all outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/25 ${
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
                        : "text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                    }`}
                  />
                  <span className="hidden xl:inline text-[0.875rem]">
                    {item.label}
                  </span>
                </div>

                {hasBadge && (
                  <span
                    title="Today's active & overdue agendas"
                    className={`hidden xl:inline-block text-xs px-2 py-0.5 rounded-md border font-medium tabular-nums ${
                      isActive
                        ? "border-[var(--action-primary-text)]/20 bg-[var(--action-primary-text)]/15 text-[var(--action-primary-text)]"
                        : "border-[var(--border-input)] text-[var(--text-muted)] bg-[var(--surface)]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}

                {hasBadge && (item.badge ?? 0) > 0 && (
                  <span className="xl:hidden absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[0.56rem] font-bold flex items-center justify-center ring-2 ring-[var(--surface)] tabular-nums">
                    {(item.badge ?? 0) > 99 ? "99+" : item.badge}
                  </span>
                )}

                {renderRailTooltip(
                  hasBadge && (item.badge ?? 0) > 0
                    ? `${item.label} · ${item.badge}`
                    : item.label
                )}
              </Link>
            );
          })}
        </nav>

        {/* Dynamic User Profile Card */}
        <div className="px-3.5 xl:px-[18px] pb-[18px] pt-3 border-t border-[var(--border-surface)]">
          {/* Rail variant */}
          <div className="xl:hidden flex flex-col items-center gap-2">
            <Link
              href="/settings"
              aria-label="Open account settings"
              className="group relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/25"
            >
              {renderAvatar("w-9 h-9")}
              {renderRailTooltip(userDisplayName)}
            </Link>
            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              aria-label="Sign out"
              className="group relative w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {renderRailTooltip("Sign out")}
            </button>
          </div>

          {/* Full variant */}
          <div className="hidden xl:flex rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] p-2.5 items-center justify-between transition-colors">
            <Link
              href="/settings"
              className="flex items-center gap-2.5 min-w-0 flex-1 group"
              title="Open account settings"
            >
              {renderAvatar("w-7 h-7")}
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

      {/* =====================================================================
          MOBILE (<768px): UNIFIED FLOATING CAPSULE NAVBAR + INTEGRATED AI
         ===================================================================== */}
      {!aiChatOpen && (
        <nav
          aria-label="Primary navigation"
          className="md:hidden fixed inset-x-6 sm:inset-x-8 bottom-[calc(env(safe-area-inset-bottom)+16px)] z-40 flex items-center justify-between p-1.5 rounded-full bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border-surface)] shadow-[0_14px_36px_-12px_rgba(0,0,0,0.45)] select-none"
        >
          {navItems.map((item) => {
            const isActive = isRouteActive(item.href);
            const IconComponent = item.icon;
            const badge = item.badge ?? 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                className={`w-11 h-11 rounded-full flex items-center justify-center relative shrink-0 transition-all ${
                  isActive
                    ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
                }`}
              >
                <IconComponent
                  className="w-[19px] h-[19px]"
                  strokeWidth={isActive ? 2.2 : 1.9}
                />
                {badge > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[0.52rem] font-bold flex items-center justify-center ring-2 ring-[var(--surface)] tabular-nums">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </Link>
            );
          })}

          <span
            aria-hidden="true"
            className="w-px h-6 bg-[var(--border-surface)] shrink-0"
          />

          <button
            type="button"
            onClick={() => onOpenAiChat?.()}
            aria-label="Open PELITA AI"
            aria-expanded={aiChatOpen}
            className={`w-11 h-11 rounded-full flex items-center justify-center relative shrink-0 transition-all cursor-pointer ${
              aiChatOpen
                ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
            }`}
          >
            <Bot className="w-[19px] h-[19px]" strokeWidth={2} />
            <span
              aria-hidden="true"
              className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]"
            />
          </button>
        </nav>
      )}

      <LogoutConfirmModal
        open={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
      />
    </>
  );
}
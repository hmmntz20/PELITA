// src/components/top-nav.tsx
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Bell,
  PanelRight,
  X,
  Calendar,
  Wallet,
  Apple,
  CheckCheck,
  AlertCircle,
  Clock,
  ArrowUpRight,
  Settings,
  LogOut,
} from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LogoutConfirmModal } from "@/components/logout-confirm-modal";
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_SYNC_EVENT,
  type UserSettingsState,
} from "@/lib/settings-client";

interface TopNavProps {
  section: string;
  page: string;
  chatOpen: boolean;
  onToggleChat: () => void;
}

interface NotificationItem {
  id: string;
  domain: "schedule" | "finance" | "nutrition";
  title: string;
  message: string;
  time: string;
  href: string;
  unread: boolean;
}

interface SearchSuggestion {
  id: string;
  title: string;
  subtitle: string;
  domain: "Schedule" | "Finance" | "Nutrition";
  href: string;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-1",
    domain: "schedule",
    title: "Deadline Approaching",
    message: "IMPAL Report Submission is due today at 23:59 WIB.",
    time: "10m ago",
    href: "/schedule",
    unread: true,
  },
  {
    id: "notif-2",
    domain: "finance",
    title: "Weekly Budget Exceeded (100%)",
    message: "Weekly Mon–Sun spending reached Rp 400.000 / Rp 350.000.",
    time: "1h ago",
    href: "/finance",
    unread: true,
  },
  {
    id: "notif-3",
    domain: "finance",
    title: "Daily Budget Warning (80%)",
    message: "You have used Rp 40.000 of your Rp 50.000 daily limit.",
    time: "2h ago",
    href: "/finance",
    unread: false,
  },
  {
    id: "notif-4",
    domain: "nutrition",
    title: "Sodium Limit Nearing (90%)",
    message: "Daily sodium intake is at 1,800 / 2,000 mg.",
    time: "3h ago",
    href: "/nutrition",
    unread: false,
  },
];

const SEARCH_ITEMS: SearchSuggestion[] = [
  {
    id: "s-1",
    title: "Team Project Sync",
    subtitle: "Today at 13:00 WIB · Event",
    domain: "Schedule",
    href: "/schedule",
  },
  {
    id: "s-2",
    title: "IMPAL Report Submission",
    subtitle: "Today at 23:59 WIB · Urgent Deadline",
    domain: "Schedule",
    href: "/schedule",
  },
  {
    id: "s-3",
    title: "Cash Wallet & Bank BCA",
    subtitle: "Total balance Rp 1.250.000",
    domain: "Finance",
    href: "/finance",
  },
  {
    id: "s-4",
    title: "Nasi Goreng (Lunch)",
    subtitle: "450 kcal · Rp 20.000",
    domain: "Nutrition",
    href: "/nutrition",
  },
];

export function TopNav({
  section,
  page,
  chatOpen,
  onToggleChat,
}: TopNavProps) {
  const router = useRouter();
  const pathname = usePathname();

  // Search States (Desktop/Tablet)
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Notification States
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    INITIAL_NOTIFICATIONS
  );
  const notifContainerRef = useRef<HTMLDivElement>(null);

  // Mobile Profile Popover & Identity States
  const [profileOpen, setProfileOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [userDisplayName, setUserDisplayName] = useState<string>("Hamam");
  const [userEmail, setUserEmail] = useState<string>("Personal workspace");
  const [userAvatarUrl, setUserAvatarUrl] = useState<string>("");
  const [avatarLoadError, setAvatarLoadError] = useState<boolean>(false);
  const profileContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [userAvatarUrl]);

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
    syncUserIdentity();
    setProfileOpen(false);
    setNotifOpen(false);
  }, [pathname, syncUserIdentity]);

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

    window.addEventListener(SETTINGS_SYNC_EVENT, handleSettingsSync);
    return () => {
      window.removeEventListener(SETTINGS_SYNC_EVENT, handleSettingsSync);
    };
  }, [syncUserIdentity]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const filteredSearch = SEARCH_ITEMS.filter(
    (item) =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.domain.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Shortcut Cmd+K / Ctrl+K untuk fokus ke Search Input & Escape untuk menutup popup
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
        setNotifOpen(false);
      } else if (e.key === "Escape") {
        setSearchFocused(false);
        setNotifOpen(false);
        setProfileOpen(false);
        searchInputRef.current?.blur();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Tutup popup Search dan Notifikasi saat klik di luar area
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function markAllAsRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  }

  const userInitial = (userDisplayName.trim()[0] || "H").toUpperCase();
  const showGoogleAvatar = Boolean(userAvatarUrl && !avatarLoadError);

  function handleNotificationClick(notif: NotificationItem) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
    );
    setNotifOpen(false);
    router.push(notif.href);
  }

  function getDomainIcon(domain: NotificationItem["domain"]) {
    if (domain === "schedule") {
      return <Clock className="w-3.5 h-3.5 text-[var(--icon-important)]" />;
    }
    if (domain === "finance") {
      return <AlertCircle className="w-3.5 h-3.5 text-[var(--icon-important)]" />;
    }
    return <Apple className="w-3.5 h-3.5 text-[var(--icon-important)]" />;
  }

  return (
    <>
    <header className="h-[60px] md:h-[68px] border-b border-[var(--border-surface)] flex items-center justify-between gap-3 px-4 md:px-6 shrink-0 bg-[var(--surface)] text-[var(--text-primary)] select-none relative z-30 transition-colors duration-200">
      {/* Mobile Left Branding (< md) */}
      <Link
        href="/dashboard"
        aria-label="PELITA Dashboard"
        className="md:hidden flex items-center gap-2 shrink-0 group"
      >
        <div className="w-8 h-8 bg-[var(--action-primary)] rounded-[9px] flex items-center justify-center gap-[2px] shrink-0 shadow-2xs transition-transform group-active:scale-95">
          <span className="w-[2.5px] h-[11px] bg-[var(--action-primary-text)] rounded-full inline-block" />
          <span className="w-[2.5px] h-[16px] bg-[var(--action-primary-text)] rounded-full inline-block" />
          <span className="w-[2.5px] h-[9px] bg-[var(--action-primary-text)] rounded-full inline-block" />
        </div>
        <span className="text-lg font-black tracking-wider text-[var(--text-primary)] leading-none">
          PELITA
        </span>
      </Link>

      {/* Breadcrumbs (Tablet & Desktop) */}
      <div className="hidden md:flex items-center gap-2 text-[0.75rem] text-[var(--text-muted)] min-w-0">
        <span className="font-medium text-[var(--text-secondary)] shrink-0">
          {section}
        </span>
        <span className="text-[var(--border-input)] shrink-0">/</span>
        <span className="text-[var(--text-primary)] font-semibold truncate">
          {page}
        </span>
      </div>

      {/* Right Controls: 1. Search Input (md+) -> 2. Theme Toggle -> 3. Notification -> 4. Profile (mobile) / AI Panel (md+) */}
      <div className="flex items-center gap-2 md:gap-3 shrink-0">
        {/* 1. Interactive Search Input Box (Tablet & Desktop only) */}
        <div ref={searchContainerRef} className="relative hidden md:block">
          <div
            onClick={() => {
              searchInputRef.current?.focus();
              setSearchFocused(true);
            }}
            className={`flex items-center gap-2 text-[0.75rem] bg-[var(--bg-supporting)] border rounded-xl px-3 h-9 w-[200px] lg:w-[260px] transition-all cursor-text ${
              searchFocused
                ? "border-[var(--text-primary)] ring-2 ring-[var(--text-primary)]/10 bg-[var(--surface)]"
                : "border-[var(--border-input)] hover:border-[var(--text-muted)]"
            }`}
          >
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search anything..."
              aria-label="Search workspace"
              className="flex-1 min-w-0 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none text-[0.75rem]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            ) : (
              <kbd className="text-[0.6rem] bg-[var(--surface)] border border-[var(--border-surface)] px-1.5 py-0.5 rounded-md text-[var(--text-muted)] font-sans font-medium shrink-0">
                ⌘K
              </kbd>
            )}
          </div>

          {/* Search Dropdown Results */}
          {searchFocused && (
            <div className="absolute right-0 top-full mt-2 w-[310px] rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  {searchQuery.trim() ? "Search Results" : "Quick Jump"}
                </span>
                <span className="hidden sm:inline text-[0.62rem] text-[var(--text-muted)]">
                  ESC to close
                </span>
              </div>

              {filteredSearch.length > 0 ? (
                <div className="flex flex-col gap-0.5 mt-0.5">
                  {filteredSearch.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSearchFocused(false);
                        router.push(item.href);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-[var(--bg-supporting)] text-left transition cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-[var(--bg-supporting)] group-hover:bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                          {item.domain === "Schedule" && (
                            <Calendar className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                          )}
                          {item.domain === "Finance" && (
                            <Wallet className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                          )}
                          {item.domain === "Nutrition" && (
                            <Apple className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[0.76rem] font-semibold text-[var(--text-primary)] truncate">
                            {item.title}
                          </p>
                          <p className="text-[0.66rem] text-[var(--text-muted)] truncate">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] shrink-0" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="py-6 px-3 text-center">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    No matching records for &ldquo;{searchQuery}&rdquo;
                  </p>
                  <p className="text-[0.68rem] text-[var(--text-muted)] mt-0.5">
                    Try searching agendas, wallets, or meals.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Theme Toggle Button (Light / Dark) */}
        <ThemeToggle />

        {/* 3. Notifications Button & Popover */}
        <div ref={notifContainerRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setSearchFocused(false);
            }}
            title="Notifications"
            aria-label="Notifications"
            className={`relative h-9 w-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              notifOpen
                ? "border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[var(--text-primary)]"
                : "border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
            }`}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--action-primary)] ring-2 ring-[var(--surface)]" />
            )}
          </button>

          {/* Notification Popover Dropdown */}
          {notifOpen && (
            <div className="fixed left-3 right-3 top-[68px] sm:absolute sm:left-auto sm:right-0 sm:top-full mt-0 sm:mt-2 sm:w-[350px] rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Popover Header */}
              <div className="px-4 py-3 border-b border-[var(--border-surface)] flex items-center justify-between bg-[var(--bg-supporting)]/50">
                <div className="flex items-center gap-2">
                  <span className="text-[0.8rem] font-bold text-[var(--text-primary)]">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span className="text-[0.62rem] font-bold px-2 py-0.5 rounded-full bg-[var(--action-primary)] text-[var(--action-primary-text)]">
                      {unreadCount} new
                    </span>
                  )}
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="inline-flex items-center gap-1 text-[0.68rem] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all as read</span>
                  </button>
                )}
              </div>

              {/* Notification List */}
              <div className="max-h-[320px] overflow-y-auto divide-y divide-[var(--border-surface)] scrollbar-thin">
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleNotificationClick(notif)}
                    className={`w-full px-4 py-3 flex items-start gap-3 text-left transition cursor-pointer hover:bg-[var(--bg-supporting)] ${
                      notif.unread ? "bg-[var(--bg-supporting)]/40" : ""
                    }`}
                  >
                    <div className="w-8 h-8 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0 mt-0.5">
                      {getDomainIcon(notif.domain)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-[0.76rem] truncate ${
                            notif.unread
                              ? "font-bold text-[var(--text-primary)]"
                              : "font-semibold text-[var(--text-secondary)]"
                          }`}
                        >
                          {notif.title}
                        </p>
                        <span className="text-[0.62rem] text-[var(--text-muted)] shrink-0">
                          {notif.time}
                        </span>
                      </div>
                      <p className="text-[0.7rem] text-[var(--text-secondary)] leading-relaxed mt-0.5">
                        {notif.message}
                      </p>
                    </div>

                    {notif.unread && (
                      <span className="w-2 h-2 rounded-full bg-[var(--action-primary)] shrink-0 mt-2" />
                    )}
                  </button>
                ))}
              </div>

              {/* Popover Footer */}
              <div className="px-4 py-2.5 border-t border-[var(--border-surface)] bg-[var(--bg-supporting)]/30 text-center">
                <p className="text-[0.65rem] text-[var(--text-muted)]">
                  In-app reminders &amp; budget threshold alerts
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 4. Mobile Profile Avatar & Popover Menu */}
        <div ref={profileContainerRef} className="relative md:hidden">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-label="Account menu"
            aria-expanded={profileOpen}
            className="w-9 h-9 rounded-full border border-[var(--border-surface)] bg-[var(--surface)] flex items-center justify-center overflow-hidden active:scale-95 transition cursor-pointer"
          >
            {showGoogleAvatar ? (
              <img
                src={userAvatarUrl}
                alt={userDisplayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarLoadError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="w-full h-full bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center text-xs font-bold">
                {userInitial}
              </span>
            )}
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-full mt-2 w-[230px] rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] shadow-xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3.5 py-3 border-b border-[var(--border-surface)] bg-[var(--bg-supporting)]/50">
                <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {userDisplayName}
                </p>
                <p className="text-[0.68rem] text-[var(--text-muted)] truncate mt-0.5">
                  {userEmail}
                </p>
              </div>
              <div className="p-1.5 flex flex-col gap-0.5">
                <Link
                  href="/settings"
                  onClick={() => setProfileOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition"
                >
                  <Settings className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0" />
                  <span>Settings</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setShowLogoutModal(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition text-left cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 5. Toggle AI Chat Panel (Tablet & Desktop only) */}
        <button
          type="button"
          onClick={onToggleChat}
          title={chatOpen ? "Hide AI Assistant" : "Show AI Assistant"}
          aria-label={chatOpen ? "Hide AI Assistant" : "Show AI Assistant"}
          className={`hidden md:flex h-9 w-9 rounded-xl border items-center justify-center transition cursor-pointer ${
            chatOpen
              ? "border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[var(--text-primary)]"
              : "border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>

    <LogoutConfirmModal
      open={showLogoutModal}
      onClose={() => setShowLogoutModal(false)}
    />
    </>
  );
}
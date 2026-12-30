// src/app/(app)/layout.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Bot, ShieldCheck } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { TopNav } from "@/components/top-nav";
import { AiChatMessagesSkeleton } from "@/components/ai-chat-skeleton";

function AiChatPanelShell() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading PELITA AI"
      className="w-full h-full flex flex-col bg-[var(--surface)] text-[var(--text-primary)] select-none overflow-hidden"
    >
      <div className="h-[68px] shrink-0 flex items-center justify-between px-4 border-b border-[var(--border-surface)]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-[var(--icon-important)]" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-[var(--text-primary)] leading-tight">
              PELITA AI
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-[0.7rem] font-medium text-[var(--text-secondary)]">
                Online
              </span>
            </div>
          </div>
        </div>
        <div className="p-1.5 rounded-lg text-[var(--text-muted)] bg-[var(--bg-supporting)] border border-[var(--border-surface)] shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
        </div>
      </div>

      <div className="flex-1 min-h-0 min-w-0 overflow-hidden px-4 py-5 flex flex-col gap-5">
        <AiChatMessagesSkeleton />
      </div>

      <div className="px-4 pt-3 pb-2 shrink-0 border-t border-[var(--border-surface)]">
        <div className="flex items-center gap-2">
          <div className="flex-1 h-11 rounded-full border border-[var(--border-input)] bg-[var(--bg-supporting)] animate-pulse" />
          <div className="w-11 h-11 rounded-full bg-[var(--bg-supporting)] animate-pulse shrink-0" />
        </div>
      </div>
      <p className="text-center text-[0.58rem] text-[var(--text-muted)] pb-2.5 px-4 shrink-0">
        Private by design. Powered by your context.
      </p>
    </div>
  );
}

const AiChatPanel = dynamic(
  () => import("@/components/ai-chat-panel").then((mod) => mod.AiChatPanel),
  {
    ssr: false,
    loading: () => <AiChatPanelShell />,
  }
);

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const [desktopChatOpen, setDesktopChatOpen] = useState(true);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [chatWidth, setChatWidth] = useState(400);
  const [isResizing, setIsResizing] = useState(false);

  const openMobileChat = useCallback(() => setMobileChatOpen(true), []);
  const closeMobileChat = useCallback(() => setMobileChatOpen(false), []);

  // Close mobile/tablet overlay chat on navigation & handle ?chat=open PWA shortcut
  useEffect(() => {
    setMobileChatOpen(false);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("chat") === "open") {
      if (window.innerWidth < 1024) {
        setMobileChatOpen(true);
      } else {
        setDesktopChatOpen(true);
      }
      url.searchParams.delete("chat");
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, "", nextUrl);
    }
  }, [pathname]);

  // Derive section and page for TopNav breadcrumb
  let pageName = "Dashboard";
  if (pathname.includes("/schedule")) pageName = "Schedule";
  else if (pathname.includes("/finance")) pageName = "Finance";
  else if (pathname.includes("/nutrition")) pageName = "Nutrition";
  else if (pathname.includes("/settings")) pageName = "Settings";

  const handleToggleChat = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileChatOpen((prev) => !prev);
    } else {
      setDesktopChatOpen((prev) => !prev);
    }
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const calculatedWidth = window.innerWidth - e.clientX;
      // Clamp between 400px and min(750px, 50% viewport)
      const maxWidth = Math.max(400, Math.min(750, window.innerWidth * 0.5));
      const clamped = Math.max(400, Math.min(maxWidth, calculatedWidth));
      setChatWidth(clamped);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)] transition-colors duration-200">
      {/* Left Column: Sidebar (full ≥1280 · icon rail 768–1279 · floating bottom bar <768) */}
      <AppSidebar
        aiChatOpen={mobileChatOpen}
        onOpenAiChat={openMobileChat}
      />

      {/* Center Column: Main Content Area */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)] transition-colors duration-200">
        <TopNav
          section="Workspace"
          page={pageName}
          chatOpen={desktopChatOpen}
          onToggleChat={handleToggleChat}
        />
        <div className="flex-1 overflow-y-auto overscroll-contain scrollbar-thin pb-24 md:pb-0">
          {children}
        </div>
      </div>

      {/* Right Column: Desktop Docked AI Chat (pure CSS lg: breakpoint — reserved at SSR, zero CLS) */}
      {desktopChatOpen && (
        <div
          style={{ width: chatWidth }}
          className="hidden lg:flex shrink-0 h-full relative border-l border-[var(--border-surface)] bg-[var(--surface)]"
        >
          <AiChatPanel
            variant="docked"
            width={chatWidth}
            onResizeStart={handleResizeStart}
            isResizing={isResizing}
            onClose={() => setDesktopChatOpen(false)}
          />
        </div>
      )}

      {/* Mobile & Tablet (< lg) Fullscreen / Drawer Overlay AI Chat */}
      {mobileChatOpen && (
        <div className="lg:hidden">
          <div
            aria-hidden="true"
            onClick={closeMobileChat}
            className="hidden md:block fixed inset-0 z-[55] bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200"
          />
          <AiChatPanel
            variant="overlay"
            open={mobileChatOpen}
            width={chatWidth}
            onClose={closeMobileChat}
          />
        </div>
      )}
    </div>
  );
}

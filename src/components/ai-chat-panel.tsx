// src/components/ai-chat-panel.tsx
"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Bot,
  ShieldCheck,
  Apple,
  Wallet,
  Calendar,
  Check,
  Camera,
  Paperclip,
  Plus,
  Mic,
  SendHorizontal,
  UploadCloud,
  FileText,
  X,
  Image as ImageIcon,
  Settings,
  Sparkles,
} from "lucide-react";
import { Loader } from "@/components/ui/loader";
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_SYNC_EVENT,
  UserSettingsState,
} from "@/app/(app)/settings/page";

interface AiChatPanelProps {
  width: number;
  onResizeStart?: (e: React.MouseEvent) => void;
  isResizing?: boolean;
  onClose?: () => void;
}

interface AttachedFileItem {
  id: string;
  file: File;
  name: string;
  sizeFormatted: string;
  previewUrl?: string;
  isImage: boolean;
}

interface StructuredCardItem {
  domain: "nutrition" | "finance" | "schedule";
  title: string;
  badge: string;
  subtitle: string;
}

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  attachments?: string[];
  cards?: StructuredCardItem[];
  engineUsed?: string;
  fallbackTriggered?: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

// Dummy chat dikosongkan sepenuhnya
const INITIAL_MESSAGES: ChatMessageItem[] = [];

export function AiChatPanel({
  width,
  onResizeStart,
  isResizing,
}: AiChatPanelProps) {
  const [inputValue, setInputValue] = useState("");
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachments, setAttachments] = useState<AttachedFileItem[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>(INITIAL_MESSAGES);
  const [isAiThinking, setIsAiThinking] = useState(false);

  const [aiConfig, setAiConfig] = useState<{
    aiMode: "builtin" | "custom";
    activeProvider: string;
    activeModel: string;
    apiKey: string;
    autoSwitchOnTokenOut: boolean;
    fallbackModelName: string;
  }>({
    aiMode: "builtin",
    activeProvider: "gemini",
    activeModel: "gemini-2.5-flash",
    apiKey: "",
    autoSwitchOnTokenOut: true,
    fallbackModelName: "Gemini 2.5 Flash-Lite",
  });

  // Drag & Drop States
  const [isDraggingOverPanel, setIsDraggingOverPanel] = useState(false);
  const [isDraggingOverZone, setIsDraggingOverZone] = useState(false);
  const dragCounterRef = useRef(0);

  const attachMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const canSend =
    (inputValue.trim().length > 0 || attachments.length > 0) && !isAiThinking;

  // Sinkronisasi pengaturan AI dari localStorage & Event SettingsPage
  useEffect(() => {
    function readSettingsFromStorage() {
      try {
        const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<UserSettingsState>;
          setAiConfig((prev) => ({
            ...prev,
            aiMode: parsed.aiMode || "builtin",
            activeProvider: parsed.activeProvider || "gemini",
            activeModel: parsed.activeModel || "gemini-2.5-flash",
            apiKey: parsed.apiKey || "",
            autoSwitchOnTokenOut: parsed.autoSwitchOnTokenOut ?? true,
            fallbackModelName:
              parsed.fallbackModelName || "Gemini 2.5 Flash-Lite",
          }));
        }
      } catch (e) {
        console.error("Failed to sync AI settings:", e);
      }
    }

    readSettingsFromStorage();

    const handleCustomSync = (e: Event) => {
      const customEvent = e as CustomEvent<UserSettingsState>;
      if (customEvent.detail) {
        setAiConfig({
          aiMode: customEvent.detail.aiMode,
          activeProvider: customEvent.detail.activeProvider,
          activeModel: customEvent.detail.activeModel,
          apiKey: customEvent.detail.apiKey,
          autoSwitchOnTokenOut: customEvent.detail.autoSwitchOnTokenOut,
          fallbackModelName: customEvent.detail.fallbackModelName,
        });
      } else {
        readSettingsFromStorage();
      }
    };

    window.addEventListener(SETTINGS_SYNC_EVENT, handleCustomSync);
    window.addEventListener("storage", readSettingsFromStorage);
    return () => {
      window.removeEventListener(SETTINGS_SYNC_EVENT, handleCustomSync);
      window.removeEventListener("storage", readSettingsFromStorage);
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0 || isAiThinking) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isAiThinking]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node)
      ) {
        setShowAttachMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      attachments.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, [attachments]);

  function processIncomingFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const newItems: AttachedFileItem[] = Array.from(fileList).map((file) => {
      const isImage = file.type.startsWith("image/");
      return {
        id: `${file.name}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}`,
        file,
        name: file.name,
        sizeFormatted: formatFileSize(file.size),
        previewUrl: isImage ? URL.createObjectURL(file) : undefined,
        isImage,
      };
    });

    setAttachments((prev) => [...prev, ...newItems]);
    setShowAttachMenu(false);
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  function handlePanelDragEnter(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDraggingOverPanel(true);
    }
  }

  function handlePanelDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingOverPanel(false);
    }
  }

  function handlePanelDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
  }

  function handlePanelDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingOverPanel(false);
    setIsDraggingOverZone(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processIncomingFiles(e.dataTransfer.files);
      e.dataTransfer.clearData();
    }
  }

  async function handleSend() {
    if (!canSend) return;

    const textToSend = inputValue.trim();
    const attachedNames = attachments.map((a) => a.name);
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const userMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      role: "user",
      text:
        textToSend ||
        `Uploaded ${attachedNames.length} attachment(s): ${attachedNames.join(
          ", "
        )}`,
      time: timeStr,
      attachments: attachedNames,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    attachments.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setAttachments([]);
    setShowAttachMenu(false);
    setIsAiThinking(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: textToSend,
          hasAttachment: attachedNames.length > 0,
          attachmentName: attachedNames[0] || "",
          aiSettings: aiConfig,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-err-${Date.now()}`,
            role: "assistant",
            text:
              data.error ||
              "Unable to process request with current AI settings.",
            time: timeStr,
            engineUsed: "Error · Check Settings",
          },
        ]);
        return;
      }

      const aiMsg: ChatMessageItem = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        text: data.reply,
        time: data.timestamp || timeStr,
        cards: Array.isArray(data.cards) ? data.cards : [],
        engineUsed: data.engineUsed,
        fallbackTriggered: Boolean(data.fallbackTriggered),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-net-err-${Date.now()}`,
          role: "assistant",
          text: "Network error while communicating with PELITA AI.",
          time: timeStr,
        },
      ]);
    } finally {
      setIsAiThinking(false);
    }
  }

  const activeEngineTitle =
    aiConfig.aiMode === "builtin"
      ? "PELITA Built-in AI"
      : `${aiConfig.activeModel}`;

  return (
    <aside
      style={{ width: `${width}px` }}
      onDragEnter={handlePanelDragEnter}
      onDragLeave={handlePanelDragLeave}
      onDragOver={handlePanelDragOver}
      onDrop={handlePanelDrop}
      className="relative shrink-0 flex flex-col border-l border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] h-full select-none transition-colors duration-200"
    >
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf"
        onChange={(e) => {
          processIncomingFiles(e.target.files);
          e.target.value = "";
        }}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          processIncomingFiles(e.target.files);
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* Full-Panel Drag & Drop Overlay */}
      {isDraggingOverPanel && (
        <div className="absolute inset-2 z-50 rounded-2xl border-2 border-dashed border-[var(--text-primary)] bg-[var(--surface)]/95 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-150 pointer-events-none">
          <div className="w-14 h-14 rounded-2xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center mb-3 shadow-sm">
            <UploadCloud className="w-7 h-7 text-[var(--icon-important)] animate-bounce" />
          </div>
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Drop files to attach
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-[220px] leading-relaxed">
            Release your receipt image, meal photo, or document here for PELITA
            AI.
          </p>
        </div>
      )}

      {/* Draggable resize handle on the left edge */}
      <div
        onMouseDown={onResizeStart}
        className={`absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize z-30 group flex items-center justify-center transition-colors ${
          isResizing
            ? "bg-[var(--text-primary)]/15"
            : "hover:bg-[var(--text-primary)]/10"
        }`}
        title="Drag to resize panel (Min 400px)"
      >
        <div
          className={`w-[2px] h-8 rounded-full transition-colors ${
            isResizing
              ? "bg-[var(--text-primary)]"
              : "bg-transparent group-hover:bg-[var(--text-muted)]"
          }`}
        />
      </div>

      {/* Header aligned with TopNav height (68px) */}
      <div className="h-[68px] flex items-center justify-between px-4 border-b border-[var(--border-surface)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-[0.8rem] font-bold text-[var(--text-primary)] leading-tight">
                PELITA AI
              </p>
              <span className="px-1.5 py-0.2 rounded bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.58rem] font-semibold text-[var(--text-secondary)] truncate max-w-[140px]">
                {activeEngineTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-primary)] shrink-0" />
              <span className="text-[0.63rem] text-[var(--text-muted)] truncate">
                {aiConfig.autoSwitchOnTokenOut
                  ? `Online · Fallback: ${aiConfig.fallbackModelName}`
                  : "Online · Auto-Fallback OFF"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/settings"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--bg-supporting)] border border-[var(--border-surface)] transition"
            title="Configure AI Model & API Key in Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </Link>
          <div
            className="p-1.5 rounded-lg text-[var(--text-muted)] bg-[var(--bg-supporting)] border border-[var(--border-surface)]"
            title="Privacy Protected"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          </div>
        </div>
      </div>

      {/* Messages Scroll Area (Kosong secara default) */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        {messages.length === 0 && !isAiThinking ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center">
              <Bot className="w-5 h-5 text-[var(--text-muted)]" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                No messages yet
              </p>
              <p className="text-[0.7rem] text-[var(--text-secondary)] mt-1 max-w-[230px] leading-relaxed">
                Ask PELITA AI to log a meal, record a transaction, or schedule
                an agenda.
              </p>
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex flex-col items-end gap-1">
                  <div className="max-w-[90%] bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[var(--text-primary)] text-[0.78rem] rounded-2xl rounded-tr-xs px-3.5 py-2.5 leading-relaxed shadow-2xs">
                    {msg.text}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-1.5 pt-1.5 border-t border-[var(--border-surface)] flex flex-wrap gap-1">
                        {msg.attachments.map((att, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--surface)] text-[0.62rem] font-medium text-[var(--text-secondary)]"
                          >
                            <Paperclip className="w-2.5 h-2.5" />
                            {att}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-[0.58rem] text-[var(--text-muted)] pr-1">
                    {msg.time}
                  </span>
                </div>
              ) : (
                <div key={msg.id} className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0">
                        <span className="text-[0.6rem] font-bold">P</span>
                      </div>
                      <span className="text-[0.7rem] font-bold text-[var(--text-primary)] tracking-tight">
                        PELITA AI
                      </span>
                      {msg.engineUsed && (
                        <span className="text-[0.58rem] px-1.5 py-0.2 rounded bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[var(--text-muted)] font-mono">
                          {msg.engineUsed}
                        </span>
                      )}
                    </div>
                    <span className="text-[0.62rem] text-[var(--text-muted)]">
                      {msg.time}
                    </span>
                  </div>

                  {msg.fallbackTriggered && (
                    <div className="rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] px-2.5 py-1.5 text-[0.65rem] text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-[var(--icon-important)] shrink-0" />
                      <span>
                        Primary token limit reached — auto-switched to backup
                        AI.
                      </span>
                    </div>
                  )}

                  {msg.cards &&
                    msg.cards.map((card, idx) => (
                      <div
                        key={idx}
                        className="bg-[var(--bg-supporting)]/60 border border-[var(--border-surface)] rounded-xl p-3 flex flex-col gap-1.5 shadow-2xs"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-surface)] text-[0.62rem] font-medium text-[var(--text-secondary)]">
                            {card.domain === "nutrition" && (
                              <>
                                <Apple className="w-3 h-3 text-[var(--icon-important)]" />
                                <span>Nutrition</span>
                              </>
                            )}
                            {card.domain === "finance" && (
                              <>
                                <Wallet className="w-3 h-3 text-[var(--icon-important)]" />
                                <span>Finance</span>
                              </>
                            )}
                            {card.domain === "schedule" && (
                              <>
                                <Calendar className="w-3 h-3 text-[var(--icon-important)]" />
                                <span>Schedule</span>
                              </>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[0.82rem] font-bold text-[var(--text-primary)]">
                            {card.title}
                          </span>
                          <span className="text-[0.62rem] px-2 py-0.5 rounded-full border border-[var(--border-input)] text-[var(--text-secondary)] bg-[var(--surface)] font-medium shrink-0">
                            {card.badge}
                          </span>
                        </div>
                        <p className="text-[0.72rem] text-[var(--text-secondary)]">
                          {card.subtitle}
                        </p>
                      </div>
                    ))}

                  <div className="pt-1.5 border-t border-[var(--border-surface)] flex items-start gap-1.5 text-[0.72rem] text-[var(--text-primary)]">
                    <Check className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0 mt-0.5" />
                    <span className="font-medium leading-relaxed">
                      {msg.text}
                    </span>
                  </div>
                </div>
              )
            )}

            {isAiThinking && (
              <Loader
                mode="ai-chat"
                label={`PELITA AI (${activeEngineTitle}) is processing...`}
              />
            )}
          </>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Input Dock with Attach Dropzone Popover & Preview Tray */}
      <div ref={attachMenuRef} className="relative px-4 pb-3 pt-1.5">
        {showAttachMenu && (
          <div className="absolute bottom-full left-4 right-4 mb-2.5 rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-3.5 shadow-xl flex flex-col gap-3 z-30 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Attach Receipt or Meal Photo
                </p>
                <p className="text-[0.65rem] text-[var(--text-muted)]">
                  Drag &amp; drop or choose a source below
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAttachMenu(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                aria-label="Close attachment menu"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingOverZone(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingOverZone(false);
              }}
              onDrop={handlePanelDrop}
              className={`rounded-xl border-2 border-dashed p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                isDraggingOverZone
                  ? "border-[var(--text-primary)] bg-[var(--bg-supporting)] scale-[0.99]"
                  : "border-[var(--border-input)] bg-[var(--bg-supporting)]/50 hover:bg-[var(--bg-supporting)] hover:border-[var(--text-secondary)]"
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center mb-2 shadow-2xs">
                <UploadCloud className="w-4 h-4 text-[var(--icon-important)]" />
              </div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Click to upload{" "}
                <span className="font-normal text-[var(--text-secondary)]">
                  or drag and drop
                </span>
              </p>
              <p className="text-[0.62rem] text-[var(--text-muted)] mt-0.5">
                PNG, JPG, WEBP, or PDF receipts (Max 10 MB)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 hover:bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                <span>Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 hover:bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                <span>Browse Files</span>
              </button>
            </div>
          </div>
        )}

        {/* Attached Files Preview Tray */}
        {attachments.length > 0 && (
          <div className="mb-2 flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            {attachments.map((item) => (
              <div
                key={item.id}
                className="group relative flex items-center gap-2.5 pl-2 pr-7 py-1.5 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] shrink-0 max-w-[210px] shadow-2xs animate-in fade-in zoom-in-95 duration-150"
              >
                {item.isImage && item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="w-8 h-8 rounded-lg object-cover border border-[var(--border-surface)] shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-[var(--icon-important)]" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="text-[0.7rem] font-semibold text-[var(--text-primary)] truncate">
                    {item.name}
                  </p>
                  <p className="text-[0.6rem] text-[var(--text-muted)] flex items-center gap-1">
                    {item.isImage ? (
                      <ImageIcon className="w-2.5 h-2.5 inline" />
                    ) : null}
                    <span>{item.sizeFormatted}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => removeAttachment(item.id)}
                  aria-label={`Remove ${item.name}`}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[var(--surface)] border border-[var(--border-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Input Bar Row */}
        <div className="flex items-center gap-2">
          <div className="flex-1 relative flex items-center rounded-full border border-[var(--border-input)] bg-[var(--bg-supporting)] pl-1.5 pr-3 py-1 focus-within:border-[var(--text-primary)] transition shadow-2xs">
            <button
              type="button"
              onClick={() => setShowAttachMenu((prev) => !prev)}
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                showAttachMenu
                  ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] rotate-45"
                  : "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]"
              }`}
              title="Attach receipt or photo"
              aria-label="Attach receipt or photo"
            >
              <Plus className="w-4 h-4 transition-transform duration-150" />
            </button>
            <input
              type="text"
              value={inputValue}
              disabled={isAiThinking}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                attachments.length > 0
                  ? "Add a note for your attachment..."
                  : "Ask or tell PELITA..."
              }
              className="flex-1 bg-transparent px-2.5 text-[0.78rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none disabled:opacity-50"
            />
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={isAiThinking}
            className="w-9 h-9 rounded-full bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0 hover:bg-[var(--action-primary-hover)] active:scale-95 transition cursor-pointer disabled:opacity-60"
            title={canSend ? "Send message" : "Voice input"}
            aria-label={canSend ? "Send message" : "Voice input"}
          >
            {canSend ? (
              <SendHorizontal className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Footer */}
      <p className="text-center text-[0.58rem] text-[var(--text-muted)] pb-3 px-4">
        Private by design. Powered by your context.
      </p>
    </aside>
  );
}
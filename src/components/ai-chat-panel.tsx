// src/components/ai-chat-panel.tsx
"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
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
  Pause,
  Play,
  Trash2,
  SendHorizontal,
  UploadCloud,
  FileText,
  X,
  Image as ImageIcon,
  ChevronDown,
  HelpCircle,
  Clock,
  Droplets,
  Utensils,
  RefreshCw,
  Volume2,
  AlertCircle,
  Receipt,
  Lock,
  MessageSquarePlus,
} from "lucide-react";
import { Loader } from "@/components/ui/loader";
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_SYNC_EVENT,
  UserSettingsState,
  ExternalApiKeyItem,
} from "@/app/(app)/settings/page";

// Global event names for real-time auto-refresh across all pages
export const PELITA_REALTIME_EVENTS = {
  ALL: "pelita-data-updated",
  NUTRITION: "pelita-nutrition-updated",
  FINANCE: "pelita-finance-updated",
  SCHEDULE: "pelita-schedule-updated",
} as const;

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
  dataUrl?: string;
  isImage: boolean;
  isAudio: boolean;
}

export interface MealPurchasePromptData {
  mealTitle: string;
  itemsSummary?: string;
  estimatedPriceIdr: number;
  wallets: { id: string; name: string; kind: string; balanceIdr: number }[];
  resolvedState?: "done_yes" | "done_no" | null;
}

export interface ReceiptLineItem {
  name: string;
  qty: number;
  unitPriceIdr: number;
  subtotalIdr: number;
}

// =========================================================
// INTERACTIVE CLARIFICATION DATA TYPES
// (WATER, NUTRITION, FINANCE/RECEIPT, SCHEDULE)
// =========================================================
export interface WaterClarificationData {
  kind: "water_clarification";
  rawMessage: string;
  detectedDrinkName: string;
  mealCategory: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  resolved?: boolean;
  cancelled?: boolean;
}

export interface NutritionClarificationData {
  kind: "nutrition_clarification";
  rawMessage: string;
  detectedFoodName: string;
  mealCategory: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  needsPortion: boolean;
  initialPortion?: string;
  needsPoultryPart: boolean;
  poultryType?: "chicken" | "duck" | null;
  initialPoultryPart?: string;
  needsDrink: boolean;
  initialHasDrink?: boolean;
  initialDrinkGlasses?: number;
  initialDrinkSize?: "small" | "large";
  isFromPhoto?: boolean;
  isUnclearPhoto?: boolean;
  unclearReason?: string;
  photoDataUrl?: string | null;
  initialUserNote?: string;
  aiBaseNutrition?: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    sugarG: number;
    sodiumMg: number;
    waterMl: number;
    estimatedPriceIdr: number;
    itemsSummary?: string;
  } | null;
  resolved?: boolean;
  cancelled?: boolean;
}

export interface FinanceClarificationData {
  kind: "finance_clarification";
  rawMessage: string;
  detectedMerchant: string;
  detectedType: "Expense" | "Income";
  detectedCategory: string;
  detectedAmountIdr: number;
  receiptItems: ReceiptLineItem[];
  isUnclearReceipt: boolean;
  unclearReason?: string;
  receiptImageUrl?: string | null;
  wallets: { id: string; name: string; kind: string; balanceIdr: number }[];
  resolved?: boolean;
  cancelled?: boolean;
}

export interface ScheduleClarificationData {
  kind: "schedule_clarification";
  rawMessage: string;
  detectedTitle: string;
  detectedDescription?: string;
  needsDate: boolean;
  initialDateIso: string; // YYYY-MM-DD
  dateLabel?: string;
  needsTime: boolean;
  initialTimeHm?: string; // HH:mm
  initialPriority?: "not_important" | "important" | "very_important";
  isFromScreenshot?: boolean;
  isUnclearImage?: boolean;
  unclearReason?: string;
  resolved?: boolean;
  cancelled?: boolean;
}

export type AiClarificationPrompt =
  | WaterClarificationData
  | NutritionClarificationData
  | FinanceClarificationData
  | ScheduleClarificationData;

export interface StructuredCardItem {
  domain: "nutrition" | "finance" | "schedule";
  title: string;
  badge: string;
  subtitle: string;
  mealPurchasePrompt?: MealPurchasePromptData | null;
  clarificationPrompt?: AiClarificationPrompt | null;
}

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  attachments?: string[];
  attachmentPreviews?: string[];
  voiceAudioUrl?: string;
  voiceDurationSec?: number;
  cards?: StructuredCardItem[];
  engineUsed?: string;
  fallbackTriggered?: boolean;
  mealPurchasePrompt?: MealPurchasePromptData | null;
  clarificationPrompt?: AiClarificationPrompt | null;
}

interface PurchasePromptStepState {
  step: "ask" | "select_wallet" | "done_yes" | "done_no";
  selectedWalletId: string;
  priceInput: string;
  submitting: boolean;
}

interface WaterClarificationUIState {
  mode: "glasses" | "volume" | "custom";
  glassesCount: number;
  glassSize: "small" | "large";
  volumePresetMl: number;
  customMlText: string;
  submitting: boolean;
  done: boolean;
  cancelled: boolean;
}

interface NutritionClarificationUIState {
  foodNameInput: string;
  userNoteInput: string;
  portionChoice: string;
  customPortionText: string;
  partChoice: string;
  customPartText: string;
  drinkStatus: "yes" | "no";
  drinkGlasses: number;
  drinkGlassSize: "small" | "large";
  customDrinkName: string;
  submitting: boolean;
  done: boolean;
  cancelled: boolean;
}

interface FinanceClarificationUIState {
  merchantInput: string;
  typeChoice: "Expense" | "Income";
  categoryChoice: string;
  amountInput: string;
  selectedWalletId: string;
  submitting: boolean;
  done: boolean;
  cancelled: boolean;
}

interface ScheduleClarificationUIState {
  titleInput: string;
  dateIso: string;
  timeChoice: string;
  customTimeHm: string;
  priority: "not_important" | "important" | "very_important";
  submitting: boolean;
  done: boolean;
  cancelled: boolean;
}

const PROMPT_STATE_STORAGE_KEY = "pelita_meal_purchase_prompts_v1";
const CLARIFICATION_RESOLVED_STORAGE_KEY = "pelita_clarification_resolved_v2";
const LAZY_LOAD_BATCH_SIZE = 15;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatDurationMmSs(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function getCurrentTimeHm(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
}

function createGreetingMessage(): ChatMessageItem {
  return {
    id: `ai-greet-${Date.now()}`,
    role: "assistant",
    text: "Hello, what can I help with?",
    time: getCurrentTimeHm(),
  };
}

function formatCompactBadge(badge: string): string {
  if (!badge) return "";
  if (badge.length <= 22) return badge;
  const parenMatch = badge.match(/\(([^)]+)\)/);
  if (parenMatch && parenMatch[1].length <= 18) {
    return parenMatch[1];
  }
  return `${badge.slice(0, 18)}…`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(blob);
  });
}

// =========================================================
// IMAGE OPTIMIZER FOR AI VISION
// =========================================================
function optimizeImageDataUrlForAi(
  rawDataUrl: string,
  maxDim = 1280
): Promise<string> {
  return new Promise((resolve) => {
    if (
      typeof window === "undefined" ||
      !rawDataUrl.startsWith("data:image/")
    ) {
      resolve(rawDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width || 800;
        let h = img.naturalHeight || img.height || 600;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.88);
        resolve(compressed || rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

// =========================================================
// CLIENT-SIDE PIXEL UNIFORMITY CHECKER
// =========================================================
function checkImageBlankOrSolidColor(dataUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !dataUrl.startsWith("data:image/")) {
      resolve(false);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 24;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(false);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const pixels = ctx.getImageData(0, 0, size, size).data;
        let minLum = 255;
        let maxLum = 0;
        let sumR = 0,
          sumG = 0,
          sumB = 0;
        const total = size * size;

        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum < minLum) minLum = lum;
          if (lum > maxLum) maxLum = lum;
          sumR += r;
          sumG += g;
          sumB += b;
        }

        const avgR = sumR / total;
        const avgG = sumG / total;
        const avgB = sumB / total;
        let varianceSum = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          varianceSum +=
            Math.abs(pixels[i] - avgR) +
            Math.abs(pixels[i + 1] - avgG) +
            Math.abs(pixels[i + 2] - avgB);
        }
        const avgDiff = varianceSum / (total * 3);

        if (maxLum - minLum < 12 || avgDiff < 4.5) {
          resolve(true);
          return;
        }
        resolve(false);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
}

function loadSavedPromptDecisions(): Record<string, "done_yes" | "done_no"> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(PROMPT_STATE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePromptDecision(msgId: string, decision: "done_yes" | "done_no") {
  if (typeof window === "undefined") return;
  try {
    const current = loadSavedPromptDecisions();
    current[msgId] = decision;
    localStorage.setItem(PROMPT_STATE_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

function loadResolvedClarifications(): Record<string, "done" | "cancelled"> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(CLARIFICATION_RESOLVED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveResolvedClarification(
  msgId: string,
  status: "done" | "cancelled" = "done"
) {
  if (typeof window === "undefined") return;
  try {
    const current = loadResolvedClarifications();
    current[msgId] = status;
    localStorage.setItem(
      CLARIFICATION_RESOLVED_STORAGE_KEY,
      JSON.stringify(current)
    );
  } catch {
    // ignore
  }
}

function clearSavedStates() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(PROMPT_STATE_STORAGE_KEY);
    localStorage.removeItem(CLARIFICATION_RESOLVED_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function AiChatPanel({
  width,
  onResizeStart,
  isResizing,
}: AiChatPanelProps) {
  const router = useRouter();
  const [inputValue, setInputValue] = useState("");
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachments, setAttachments] = useState<AttachedFileItem[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [userEmail, setUserEmail] = useState<string>("");

  // =========================================================
  // WHATSAPP-STYLE LAZY LOADING STATE FOR CHAT MESSAGES
  // Renders the latest N messages and loads older batches on scroll-up
  // =========================================================
  const [visibleMessageCount, setVisibleMessageCount] = useState<number>(
    LAZY_LOAD_BATCH_SIZE
  );
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const shouldScrollToBottomRef = useRef(true);

  // =========================================================
  // FULL VOICE NOTE RECORDER STATE (RECORD -> PAUSE -> PLAY -> SEND)
  // =========================================================
  const [vnStatus, setVnStatus] = useState<"idle" | "recording" | "paused">(
    "idle"
  );
  const [vnDurationSec, setVnDurationSec] = useState(0);
  const [vnAudioUrl, setVnAudioUrl] = useState<string | null>(null);
  const [vnIsPlayingPreview, setVnIsPlayingPreview] = useState(false);
  const [vnTranscript, setVnTranscript] = useState("");
  const vnTranscriptRef = useRef<string>("");
  const [voiceStatusHint, setVoiceStatusHint] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecognitionRef = useRef<any>(null);
  const vnTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Live Camera Modal State
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<
    "environment" | "user"
  >("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Interactive Prompts State
  const [purchasePromptState, setPurchasePromptState] = useState<
    Record<string, PurchasePromptStepState>
  >({});

  const [waterClarifState, setWaterClarifState] = useState<
    Record<string, WaterClarificationUIState>
  >({});

  const [nutritionClarifState, setNutritionClarifState] = useState<
    Record<string, NutritionClarificationUIState>
  >({});

  const [financeClarifState, setFinanceClarifState] = useState<
    Record<string, FinanceClarificationUIState>
  >({});

  const [scheduleClarifState, setScheduleClarifState] = useState<
    Record<string, ScheduleClarificationUIState>
  >({});

  const [aiConfig, setAiConfig] = useState<{
    aiMode: "builtin" | "custom";
    activeKeyId: string | null;
    externalKeys: ExternalApiKeyItem[];
    activeProvider: string;
    activeModel: string;
    apiKey: string;
    autoSwitchOptimalAi: boolean;
    fallbackModelName: string;
  }>({
    aiMode: "builtin",
    activeKeyId: null,
    externalKeys: [],
    activeProvider: "gemini",
    activeModel: "gemini-2.5-flash",
    apiKey: "",
    autoSwitchOptimalAi: false,
    fallbackModelName: "PELITA Built-in AI",
  });

  const [isDraggingOverPanel, setIsDraggingOverPanel] = useState(false);
  const [isDraggingOverZone, setIsDraggingOverZone] = useState(false);
  const dragCounterRef = useRef(0);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const attachmentsRef = useRef<AttachedFileItem[]>([]);

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  useEffect(() => {
    return () => {
      attachmentsRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      stopCameraStream();
      cleanupVoiceNoteResources();
    };
  }, []);

  // =========================================================
  // CHECK IF ANY SESSION IS STILL ACTIVE (NOT SAVED & NOT CANCELLED)
  // Locks the bottom input dock until the user Saves or Cancels!
  // =========================================================
  const hasActivePendingSession = useMemo(() => {
    for (const msg of messages) {
      const clarif =
        msg.clarificationPrompt ||
        msg.cards?.find((c) => c.clarificationPrompt)?.clarificationPrompt ||
        null;
      if (clarif) {
        if (clarif.kind === "water_clarification") {
          const st = waterClarifState[msg.id];
          if (st && !st.done && !st.cancelled) return true;
        } else if (clarif.kind === "nutrition_clarification") {
          const st = nutritionClarifState[msg.id];
          if (st && !st.done && !st.cancelled) return true;
        } else if (clarif.kind === "finance_clarification") {
          const st = financeClarifState[msg.id];
          if (st && !st.done && !st.cancelled) return true;
        } else if (clarif.kind === "schedule_clarification") {
          const st = scheduleClarifState[msg.id];
          if (st && !st.done && !st.cancelled) return true;
        }
      }

      const promptData =
        msg.mealPurchasePrompt ||
        msg.cards?.find((c) => c.mealPurchasePrompt)?.mealPurchasePrompt ||
        null;
      if (promptData) {
        const pSt = purchasePromptState[msg.id];
        if (
          pSt &&
          (pSt.step === "ask" || pSt.step === "select_wallet")
        ) {
          return true;
        }
      }
    }
    return false;
  }, [
    messages,
    waterClarifState,
    nutritionClarifState,
    financeClarifState,
    scheduleClarifState,
    purchasePromptState,
  ]);

  const isInputLocked = isAiThinking || hasActivePendingSession;

  const canSend =
    (inputValue.trim().length > 0 || attachments.length > 0) && !isInputLocked;

  // Slice messages for WhatsApp-style lazy loading
  const visibleMessages = useMemo(() => {
    if (messages.length <= visibleMessageCount) return messages;
    return messages.slice(messages.length - visibleMessageCount);
  }, [messages, visibleMessageCount]);

  const hasOlderMessages = messages.length > visibleMessageCount;

  function handleMessagesScroll(e: React.UIEvent<HTMLDivElement>) {
    const container = e.currentTarget;
    if (
      container.scrollTop <= 36 &&
      hasOlderMessages &&
      !isLoadingOlderMessages
    ) {
      const previousScrollHeight = container.scrollHeight;
      setIsLoadingOlderMessages(true);
      shouldScrollToBottomRef.current = false;

      setTimeout(() => {
        setVisibleMessageCount((prev) =>
          Math.min(messages.length, prev + LAZY_LOAD_BATCH_SIZE)
        );
        setIsLoadingOlderMessages(false);
        requestAnimationFrame(() => {
          if (scrollContainerRef.current) {
            const newScrollHeight = scrollContainerRef.current.scrollHeight;
            scrollContainerRef.current.scrollTop =
              newScrollHeight - previousScrollHeight;
          }
        });
      }, 140);
    }
  }

  const broadcastRealtimeRefresh = useCallback(
    (domains?: string[]) => {
      try {
        const normalized = (
          domains && domains.length > 0
            ? domains
            : ["nutrition", "finance", "schedule"]
        ).map((d) => d.toLowerCase());

        window.dispatchEvent(
          new CustomEvent(PELITA_REALTIME_EVENTS.ALL, {
            detail: { domains: normalized },
          })
        );

        if (normalized.includes("nutrition")) {
          window.dispatchEvent(
            new CustomEvent(PELITA_REALTIME_EVENTS.NUTRITION)
          );
        }
        if (normalized.includes("finance")) {
          window.dispatchEvent(new CustomEvent(PELITA_REALTIME_EVENTS.FINANCE));
        }
        if (normalized.includes("schedule")) {
          window.dispatchEvent(
            new CustomEvent(PELITA_REALTIME_EVENTS.SCHEDULE)
          );
        }
        router.refresh();
      } catch (e) {
        console.error("Realtime broadcast error:", e);
      }
    },
    [router]
  );

  function initClarificationStateForMessage(
    msgId: string,
    clarif: AiClarificationPrompt,
    persistedStatus?: "done" | "cancelled"
  ) {
    const isDone = Boolean(clarif.resolved || persistedStatus === "done");
    const isCancelled = Boolean(
      clarif.cancelled || persistedStatus === "cancelled"
    );

    if (clarif.kind === "water_clarification") {
      setWaterClarifState((prev) => ({
        ...prev,
        [msgId]: prev[msgId] || {
          mode: "glasses",
          glassesCount: 1,
          glassSize: "large",
          volumePresetMl: 600,
          customMlText: "",
          submitting: false,
          done: isDone,
          cancelled: isCancelled,
        },
      }));
    } else if (clarif.kind === "nutrition_clarification") {
      setNutritionClarifState((prev) => ({
        ...prev,
        [msgId]: prev[msgId] || {
          foodNameInput:
            clarif.detectedFoodName &&
            clarif.detectedFoodName !== "Detected Dish"
              ? clarif.detectedFoodName
              : "",
          userNoteInput: clarif.initialUserNote || "",
          portionChoice: clarif.initialPortion || "1 Serving",
          customPortionText: "",
          partChoice: clarif.initialPoultryPart || "Breast",
          customPartText: "",
          drinkStatus: clarif.initialHasDrink === false ? "no" : "yes",
          drinkGlasses: clarif.initialDrinkGlasses || 1,
          drinkGlassSize: clarif.initialDrinkSize || "large",
          customDrinkName: "Mineral Water",
          submitting: false,
          done: isDone,
          cancelled: isCancelled,
        },
      }));
    } else if (clarif.kind === "finance_clarification") {
      setFinanceClarifState((prev) => ({
        ...prev,
        [msgId]: prev[msgId] || {
          merchantInput: clarif.detectedMerchant || "",
          typeChoice: clarif.detectedType || "Expense",
          categoryChoice: clarif.detectedCategory || "Shopping",
          amountInput:
            clarif.detectedAmountIdr > 0
              ? String(clarif.detectedAmountIdr)
              : "",
          selectedWalletId: clarif.wallets?.[0]?.id || "",
          submitting: false,
          done: isDone,
          cancelled: isCancelled,
        },
      }));
    } else if (clarif.kind === "schedule_clarification") {
      setScheduleClarifState((prev) => ({
        ...prev,
        [msgId]: prev[msgId] || {
          titleInput: clarif.detectedTitle || "Meeting Agenda",
          dateIso: clarif.initialDateIso,
          timeChoice: clarif.initialTimeHm || "09:00",
          customTimeHm: clarif.initialTimeHm || "09:00",
          priority: clarif.initialPriority || "important",
          submitting: false,
          done: isDone,
          cancelled: isCancelled,
        },
      }));
    }
  }

  const fetchChatHistory = useCallback(async (emailToLoad?: string) => {
    setIsLoadingHistory(true);
    try {
      const query = emailToLoad
        ? `?email=${encodeURIComponent(emailToLoad)}`
        : "";
      const res = await fetch(`/api/ai/history${query}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.email) {
          setUserEmail(data.email);
        }
        if (Array.isArray(data.history)) {
          const savedDecisions = loadSavedPromptDecisions();
          const resolvedClarifs = loadResolvedClarifications();
          const restoredPrompts: Record<string, PurchasePromptStepState> = {};

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const mapped: ChatMessageItem[] = data.history.map((h: any) => {
            const rawCards: StructuredCardItem[] = Array.isArray(h.cardsJson)
              ? h.cardsJson
              : [];

            // Restore persisted user images & audio from cardsJson so media NEVER disappears on refresh!
            const persistedImagePreviews = rawCards
              .filter(
                (c) =>
                  c.title === "__USER_MEDIA_IMAGE__" &&
                  typeof c.subtitle === "string" &&
                  c.subtitle.startsWith("data:image/")
              )
              .map((c) => c.subtitle);

            const persistedAudioCard = rawCards.find(
              (c) =>
                c.title === "__USER_MEDIA_AUDIO__" &&
                typeof c.subtitle === "string" &&
                c.subtitle.startsWith("data:")
            );

            const cards = rawCards.filter(
              (c) =>
                c.title !== "__USER_MEDIA_IMAGE__" &&
                c.title !== "__USER_MEDIA_AUDIO__"
            );

            const cardWithPrompt = cards.find((c) => c.mealPurchasePrompt);
            const promptInfo: MealPurchasePromptData | null =
              h.mealPurchasePrompt ||
              cardWithPrompt?.mealPurchasePrompt ||
              null;

            const cardWithClarif = cards.find((c) => c.clarificationPrompt);
            const clarifInfo: AiClarificationPrompt | null =
              h.clarificationPrompt ||
              cardWithClarif?.clarificationPrompt ||
              null;

            if (promptInfo) {
              const persistedStep =
                promptInfo.resolvedState || savedDecisions[h.id] || "ask";
              restoredPrompts[h.id] = {
                step: persistedStep,
                selectedWalletId: promptInfo.wallets?.[0]?.id || "",
                priceInput: String(promptInfo.estimatedPriceIdr || 25000),
                submitting: false,
              };
            }

            if (clarifInfo) {
              initClarificationStateForMessage(
                h.id,
                clarifInfo,
                resolvedClarifs[h.id]
              );
            }

            return {
              id: h.id,
              role: h.role,
              text: h.text,
              time: h.time,
              attachments: Array.isArray(h.attachments)
                ? h.attachments
                : undefined,
              attachmentPreviews:
                persistedImagePreviews.length > 0
                  ? persistedImagePreviews
                  : undefined,
              voiceAudioUrl: persistedAudioCard?.subtitle || undefined,
              cards,
              engineUsed: h.engineUsed,
              fallbackTriggered: Boolean(h.fallbackTriggered),
              mealPurchasePrompt: promptInfo,
              clarificationPrompt: clarifInfo,
            };
          });

          if (mapped.length === 0) {
            setMessages([createGreetingMessage()]);
          } else {
            shouldScrollToBottomRef.current = true;
            setMessages(mapped);
            setPurchasePromptState((prev) => ({
              ...restoredPrompts,
              ...prev,
            }));
          }
        } else {
          setMessages([createGreetingMessage()]);
        }
      } else {
        setMessages([createGreetingMessage()]);
      }
    } catch (e) {
      console.error("Failed to fetch chat history:", e);
      setMessages((prev) =>
        prev.length === 0 ? [createGreetingMessage()] : prev
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    let initialEmail = "";
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserSettingsState>;
        if (parsed.email) {
          initialEmail = parsed.email;
          setUserEmail(parsed.email);
        }
        setAiConfig({
          aiMode: parsed.aiMode || "builtin",
          activeKeyId: parsed.activeKeyId ?? null,
          externalKeys: Array.isArray(parsed.externalKeys)
            ? parsed.externalKeys
            : [],
          activeProvider: parsed.activeProvider || "gemini",
          activeModel: parsed.activeModel || "gemini-2.5-flash",
          apiKey: parsed.apiKey || "",
          autoSwitchOptimalAi: Boolean(parsed.autoSwitchOptimalAi ?? false),
          fallbackModelName:
            parsed.fallbackModelName || "PELITA Built-in AI",
        });
      }
    } catch (e) {
      console.error(e);
    }

    fetch("/api/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.settings) {
          const s = data.settings;
          setAiConfig((prev) => ({
            aiMode: s.aiMode || prev.aiMode || "builtin",
            activeKeyId: s.activeKeyId ?? prev.activeKeyId ?? null,
            externalKeys:
              Array.isArray(s.externalKeys) && s.externalKeys.length > 0
                ? s.externalKeys
                : prev.externalKeys,
            activeProvider: s.activeProvider || prev.activeProvider || "gemini",
            activeModel:
              s.activeModel || prev.activeModel || "gemini-2.5-flash",
            apiKey: s.apiKey || prev.apiKey || "",
            autoSwitchOptimalAi: Boolean(
              s.autoSwitchOptimalAi ?? prev.autoSwitchOptimalAi
            ),
            fallbackModelName:
              s.fallbackModelName ||
              prev.fallbackModelName ||
              "PELITA Built-in AI",
          }));
        }
      })
      .catch(() => null);

    fetchChatHistory(initialEmail);
  }, [fetchChatHistory]);

  useEffect(() => {
    const handleCustomSync = (e: Event) => {
      const customEvent = e as CustomEvent<UserSettingsState>;
      if (customEvent.detail) {
        const detail = customEvent.detail;
        setAiConfig({
          aiMode: detail.aiMode || "builtin",
          activeKeyId: detail.activeKeyId ?? null,
          externalKeys: Array.isArray(detail.externalKeys)
            ? detail.externalKeys
            : [],
          activeProvider: detail.activeProvider || "gemini",
          activeModel: detail.activeModel || "gemini-2.5-flash",
          apiKey: detail.apiKey || "",
          autoSwitchOptimalAi: Boolean(detail.autoSwitchOptimalAi),
          fallbackModelName:
            detail.fallbackModelName || "PELITA Built-in AI",
        });
        if (detail.email && detail.email !== userEmail) {
          setUserEmail(detail.email);
          fetchChatHistory(detail.email);
        }
      }
    };
    window.addEventListener(SETTINGS_SYNC_EVENT, handleCustomSync);
    return () => {
      window.removeEventListener(SETTINGS_SYNC_EVENT, handleCustomSync);
    };
  }, [userEmail, fetchChatHistory]);

  useEffect(() => {
    if (shouldScrollToBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    shouldScrollToBottomRef.current = true;
  }, [
    messages,
    isAiThinking,
    purchasePromptState,
    waterClarifState,
    nutritionClarifState,
    financeClarifState,
    scheduleClarifState,
  ]);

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

  // =========================================================
  // CANCEL ANY PENDING SESSION (WITHOUT SAVING TO DATABASE)
  // =========================================================
  async function handleCancelClarificationSession(
    msgId: string,
    kind:
      | "water_clarification"
      | "nutrition_clarification"
      | "finance_clarification"
      | "schedule_clarification"
  ) {
    saveResolvedClarification(msgId, "cancelled");

    if (kind === "water_clarification") {
      setWaterClarifState((prev) =>
        prev[msgId]
          ? { ...prev, [msgId]: { ...prev[msgId], cancelled: true, submitting: false } }
          : prev
      );
    } else if (kind === "nutrition_clarification") {
      setNutritionClarifState((prev) =>
        prev[msgId]
          ? { ...prev, [msgId]: { ...prev[msgId], cancelled: true, submitting: false } }
          : prev
      );
    } else if (kind === "finance_clarification") {
      setFinanceClarifState((prev) =>
        prev[msgId]
          ? { ...prev, [msgId]: { ...prev[msgId], cancelled: true, submitting: false } }
          : prev
      );
    } else if (kind === "schedule_clarification") {
      setScheduleClarifState((prev) =>
        prev[msgId]
          ? { ...prev, [msgId]: { ...prev[msgId], cancelled: true, submitting: false } }
          : prev
      );
    }

    const domainLabel =
      kind === "water_clarification"
        ? "Water intake"
        : kind === "nutrition_clarification"
        ? "Nutrition"
        : kind === "finance_clarification"
        ? "Finance"
        : "Schedule";

    try {
      await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel_clarification",
          userEmail: userEmail || "hamam@pelita.local",
          domainLabel,
        }),
      });
    } catch {
      // ignore network error on cancel notification
    }
  }

  // =========================================================
  // LIVE CAMERA STREAM HANDLER
  // =========================================================
  function stopCameraStream() {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }

  async function startCameraStream(facing: "environment" | "user") {
    if (isInputLocked) return;
    stopCameraStream();
    setCameraError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      cameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing } },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setShowCameraModal(true);
      setShowAttachMenu(false);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => null);
        }
      }, 60);
    } catch {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
        mediaStreamRef.current = fallbackStream;
        setShowCameraModal(true);
        setShowAttachMenu(false);
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = fallbackStream;
            videoRef.current.play().catch(() => null);
          }
        }, 60);
      } catch {
        setShowCameraModal(true);
        setShowAttachMenu(false);
        setCameraError(
          "Camera access was denied or no camera device was found."
        );
      }
    }
  }

  function handleCloseCameraModal() {
    stopCameraStream();
    setShowCameraModal(false);
    setCameraError(null);
  }

  async function handleSwitchCameraFacing() {
    const nextFacing =
      cameraFacingMode === "environment" ? "user" : "environment";
    setCameraFacingMode(nextFacing);
    await startCameraStream(nextFacing);
  }

  async function handleCapturePhotoFromVideo() {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const fileName = `camera-photo-${getCurrentTimeHm().replace(
          ":",
          ""
        )}.jpg`;
        const photoFile = new File([blob], fileName, { type: "image/jpeg" });
        await processIncomingFiles([photoFile]);
        handleCloseCameraModal();
      },
      "image/jpeg",
      0.9
    );
  }

  // =========================================================
  // COMPLETE VOICE NOTE SYSTEM (RECORD -> PAUSE -> PLAY -> SEND)
  // =========================================================
  function cleanupVoiceNoteResources() {
    if (vnTimerRef.current) {
      clearInterval(vnTimerRef.current);
      vnTimerRef.current = null;
    }
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {
        // ignore
      }
      speechRecognitionRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
  }

  function startSpeechRecognitionHelper() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRecognitionAPI =
      typeof window !== "undefined"
        ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).SpeechRecognition ||
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRecognitionAPI) return;

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = "id-ID";
      recognition.continuous = true;
      recognition.interimResults = true;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        let fullTranscript = "";
        for (let i = 0; i < event.results.length; i++) {
          fullTranscript += `${event.results[i][0].transcript} `;
        }
        const cleaned = fullTranscript.trim();
        if (cleaned) {
          vnTranscriptRef.current = cleaned;
          setVnTranscript(cleaned);
        }
      };

      recognition.onerror = () => null;
      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      // Backend Gemini Audio will transcribe the audio blob if SpeechRecognition is unavailable
    }
  }

  async function handleStartVoiceNote() {
    if (isInputLocked) return;
    setVoiceStatusHint(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setVoiceStatusHint("Microphone is not supported in this browser.");
      setTimeout(() => setVoiceStatusHint(null), 3500);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          setVnAudioUrl((prevUrl) => {
            if (prevUrl) URL.revokeObjectURL(prevUrl);
            return URL.createObjectURL(blob);
          });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);

      vnTranscriptRef.current = "";
      setVnTranscript("");
      setVnDurationSec(0);
      setVnIsPlayingPreview(false);
      setVnStatus("recording");

      startSpeechRecognitionHelper();

      if (vnTimerRef.current) clearInterval(vnTimerRef.current);
      vnTimerRef.current = setInterval(() => {
        setVnDurationSec((prev) => prev + 1);
      }, 1000);
    } catch {
      setVoiceStatusHint(
        "Microphone access denied. Please allow microphone permissions."
      );
      setTimeout(() => setVoiceStatusHint(null), 3500);
    }
  }

  function handlePauseVoiceNote() {
    if (vnStatus !== "recording") return;

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === "recording"
    ) {
      try {
        mediaRecorderRef.current.requestData();
        mediaRecorderRef.current.pause();
      } catch {
        // ignore
      }
    }
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (vnTimerRef.current) {
      clearInterval(vnTimerRef.current);
      vnTimerRef.current = null;
    }

    if (audioChunksRef.current.length > 0) {
      const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
      setVnAudioUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return URL.createObjectURL(blob);
      });
    }

    setVnStatus("paused");
  }

  function handleResumeVoiceNote() {
    if (vnStatus !== "paused") return;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setVnIsPlayingPreview(false);
    }

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === "paused"
    ) {
      try {
        mediaRecorderRef.current.resume();
      } catch {
        // ignore
      }
    }
    startSpeechRecognitionHelper();

    if (vnTimerRef.current) clearInterval(vnTimerRef.current);
    vnTimerRef.current = setInterval(() => {
      setVnDurationSec((prev) => prev + 1);
    }, 1000);

    setVnStatus("recording");
  }

  function handleTogglePlayVoicePreview() {
    if (!vnAudioUrl) return;

    if (vnIsPlayingPreview && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setVnIsPlayingPreview(false);
      return;
    }

    const audio = new Audio(vnAudioUrl);
    previewAudioRef.current = audio;
    audio.onended = () => setVnIsPlayingPreview(false);
    audio.onerror = () => setVnIsPlayingPreview(false);
    setVnIsPlayingPreview(true);
    audio.play().catch(() => setVnIsPlayingPreview(false));
  }

  function handleCancelVoiceNote() {
    cleanupVoiceNoteResources();
    if (vnAudioUrl) URL.revokeObjectURL(vnAudioUrl);
    setVnAudioUrl(null);
    vnTranscriptRef.current = "";
    setVnTranscript("");
    setVnDurationSec(0);
    setVnIsPlayingPreview(false);
    setVnStatus("idle");
  }

  async function handleSendVoiceNote() {
    const durationToKeep = Math.max(1, vnDurationSec);
    const spokenText = (
      vnTranscript.trim() ||
      vnTranscriptRef.current.trim() ||
      inputValue.trim()
    ).trim();

    let audioDataUrl: string | null = null;
    if (audioChunksRef.current.length > 0) {
      const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
      audioDataUrl = await readBlobAsDataUrl(blob);
    }

    cleanupVoiceNoteResources();
    setVnAudioUrl(null);
    vnTranscriptRef.current = "";
    setVnTranscript("");
    setVnDurationSec(0);
    setVnIsPlayingPreview(false);
    setVnStatus("idle");

    await handleSend(spokenText, {
      isFromVoiceNote: true,
      voiceAudioUrl: audioDataUrl || undefined,
      voiceAudioDataUrl: audioDataUrl,
      voiceDurationSec: durationToKeep,
    });
  }

  // =========================================================
  // PROCESS INCOMING FILES (SUPPORTS IMAGES, AUDIO .MP3/.WAV/.M4A, AND PDF!)
  // =========================================================
  async function processIncomingFiles(fileList: FileList | File[] | null) {
    if (isInputLocked) return;
    if (!fileList || fileList.length === 0) return;
    const filesArray = Array.from(fileList);
    const newItems: AttachedFileItem[] = await Promise.all(
      filesArray.map(async (file) => {
        const isImage =
          file.type.startsWith("image/") ||
          /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
        const isAudio =
          file.type.startsWith("audio/") ||
          /\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i.test(file.name);
        const isPdf = file.type === "application/pdf";

        let dataUrl =
          isImage || isAudio || isPdf
            ? await readFileAsDataUrl(file)
            : undefined;
        if (isImage && dataUrl) {
          dataUrl = await optimizeImageDataUrlForAi(dataUrl, 1280);
        }
        return {
          id: `${file.name}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 7)}`,
          file,
          name: file.name,
          sizeFormatted: formatFileSize(file.size),
          previewUrl: isImage ? dataUrl || URL.createObjectURL(file) : undefined,
          dataUrl,
          isImage,
          isAudio,
        };
      })
    );
    setAttachments((prev) => [...prev, ...newItems]);
    setShowAttachMenu(false);
  }

  async function handleInputPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    if (isInputLocked) return;
    const clipboardItems = e.clipboardData?.items;
    if (!clipboardItems || clipboardItems.length === 0) return;

    const pastedFiles: File[] = [];
    for (let i = 0; i < clipboardItems.length; i++) {
      const item = clipboardItems[i];
      if (
        item.kind === "file" &&
        (item.type.startsWith("image/") ||
          item.type.startsWith("audio/") ||
          item.type === "application/pdf")
      ) {
        const rawFile = item.getAsFile();
        if (rawFile) {
          const ext =
            rawFile.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
          const hasValidName =
            rawFile.name &&
            rawFile.name !== "image.png" &&
            rawFile.name !== "blob";
          const fileToAttach = hasValidName
            ? rawFile
            : new File(
                [rawFile],
                `pasted-file-${getCurrentTimeHm().replace(":", "")}.${ext}`,
                { type: rawFile.type }
              );
          pastedFiles.push(fileToAttach);
        }
      }
    }

    if (pastedFiles.length > 0) {
      e.preventDefault();
      await processIncomingFiles(pastedFiles);
    }
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }

  function handlePanelDragEnter(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (isInputLocked) return;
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
    if (isInputLocked) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processIncomingFiles(e.dataTransfer.files);
      e.dataTransfer.clearData();
    }
  }

  async function handleClearChatCommand() {
    setInputValue("");
    setShowAttachMenu(false);
    setIsAiThinking(true);
    try {
      const query = userEmail
        ? `?email=${encodeURIComponent(userEmail)}`
        : "";
      await fetch(`/api/ai/history${query}`, { method: "DELETE" });
      clearSavedStates();
      setMessages([createGreetingMessage()]);
      setVisibleMessageCount(LAZY_LOAD_BATCH_SIZE);
      setPurchasePromptState({});
      setWaterClarifState({});
      setNutritionClarifState({});
      setFinanceClarifState({});
      setScheduleClarifState({});
    } catch (e) {
      console.error("Failed to clear chat:", e);
    } finally {
      setIsAiThinking(false);
    }
  }

  function handleDeclineMealWalletExpense(msgId: string) {
    setPurchasePromptState((prev) => {
      const current = prev[msgId];
      if (!current) return prev;
      return {
        ...prev,
        [msgId]: { ...current, step: "done_no", submitting: false },
      };
    });
    savePromptDecision(msgId, "done_no");
  }

  async function handleConfirmMealWalletExpense(
    msgId: string,
    promptData: MealPurchasePromptData
  ) {
    const currentState = purchasePromptState[msgId];
    if (!currentState || currentState.submitting) return;
    setPurchasePromptState((prev) => ({
      ...prev,
      [msgId]: { ...currentState, submitting: true },
    }));

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm_meal_wallet_expense",
          userEmail: userEmail || "hamam@pelita.local",
          walletId: currentState.selectedWalletId,
          amountIdr:
            Number(currentState.priceInput) || promptData.estimatedPriceIdr,
          mealTitle: promptData.itemsSummary || promptData.mealTitle,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPurchasePromptState((prev) => ({
          ...prev,
          [msgId]: { ...currentState, step: "done_yes", submitting: false },
        }));
        savePromptDecision(msgId, "done_yes");
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-wallet-${Date.now()}`,
            role: "assistant",
            text: data.reply,
            time: data.timestamp || getCurrentTimeHm(),
            cards: data.cards || [],
          },
        ]);
        broadcastRealtimeRefresh(["Finance"]);
      } else {
        setPurchasePromptState((prev) => ({
          ...prev,
          [msgId]: { ...currentState, submitting: false },
        }));
      }
    } catch (e) {
      console.error("Failed to log meal wallet expense:", e);
      setPurchasePromptState((prev) => ({
        ...prev,
        [msgId]: { ...currentState, submitting: false },
      }));
    }
  }

  async function handleSubmitWaterClarification(
    msgId: string,
    clarif: WaterClarificationData
  ) {
    const ui = waterClarifState[msgId];
    if (!ui || ui.submitting || ui.done || ui.cancelled) return;

    let finalWaterMl = 250;
    let badgeLabel = "250 ml";
    if (ui.mode === "glasses") {
      const perGlass = ui.glassSize === "small" ? 200 : 350;
      finalWaterMl = ui.glassesCount * perGlass;
      badgeLabel = `${ui.glassesCount} ${
        ui.glassSize === "small" ? "Small" : "Large"
      } Glass (${finalWaterMl} ml)`;
    } else if (ui.mode === "volume") {
      finalWaterMl = ui.volumePresetMl;
      badgeLabel =
        finalWaterMl >= 1000 && finalWaterMl % 1000 === 0
          ? `${finalWaterMl / 1000} L`
          : `${finalWaterMl} ml`;
    } else {
      const parsed = parseInt(ui.customMlText.replace(/[^0-9]/g, ""), 10);
      finalWaterMl = !isNaN(parsed) && parsed > 0 ? parsed : 300;
      badgeLabel = `${finalWaterMl} ml`;
    }

    setWaterClarifState((prev) => ({
      ...prev,
      [msgId]: { ...ui, submitting: true },
    }));

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_water_clarification",
          userEmail: userEmail || "hamam@pelita.local",
          clarificationPayload: {
            detectedDrinkName: clarif.detectedDrinkName || "Mineral Water",
            mealCategory: clarif.mealCategory,
            waterMl: finalWaterMl,
            servingBadge: badgeLabel,
          },
          aiSettings: aiConfig,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setWaterClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false, done: true },
        }));
        saveResolvedClarification(msgId, "done");

        const aiFollowupId = data.messageId || `ai-water-done-${Date.now()}`;
        const cards: StructuredCardItem[] = Array.isArray(data.cards)
          ? data.cards
          : [];
        const promptInfo: MealPurchasePromptData | null =
          data.mealPurchasePrompt ||
          cards.find((c) => c.mealPurchasePrompt)?.mealPurchasePrompt ||
          null;

        if (promptInfo) {
          setPurchasePromptState((prev) => ({
            ...prev,
            [aiFollowupId]: {
              step: "ask",
              selectedWalletId: promptInfo.wallets?.[0]?.id || "",
              priceInput: String(promptInfo.estimatedPriceIdr || 5000),
              submitting: false,
            },
          }));
        }

        setMessages((prev) => [
          ...prev,
          {
            id: aiFollowupId,
            role: "assistant",
            text: data.reply,
            time: data.timestamp || getCurrentTimeHm(),
            cards,
            mealPurchasePrompt: promptInfo,
          },
        ]);

        broadcastRealtimeRefresh(["Nutrition"]);
      } else {
        setWaterClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false },
        }));
      }
    } catch (e) {
      console.error("Failed to submit water clarification:", e);
      setWaterClarifState((prev) => ({
        ...prev,
        [msgId]: { ...ui, submitting: false },
      }));
    }
  }

  async function handleSubmitNutritionClarification(
    msgId: string,
    clarif: NutritionClarificationData
  ) {
    const ui = nutritionClarifState[msgId];
    if (!ui || ui.submitting || ui.done || ui.cancelled) return;

    const finalFoodName =
      ui.foodNameInput.trim() || clarif.detectedFoodName || "Dish";

    const finalPortion =
      ui.portionChoice === "custom"
        ? ui.customPortionText.trim() || "1 Serving"
        : ui.portionChoice;

    const finalPart = clarif.needsPoultryPart
      ? ui.partChoice === "custom"
        ? ui.customPartText.trim() || "Breast"
        : ui.partChoice
      : null;

    setNutritionClarifState((prev) => ({
      ...prev,
      [msgId]: { ...ui, submitting: true },
    }));

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_nutrition_clarification",
          userEmail: userEmail || "hamam@pelita.local",
          clarificationPayload: {
            detectedFoodName: finalFoodName,
            mealCategory: clarif.mealCategory,
            portion: finalPortion,
            poultryPart: finalPart,
            hasDrink: ui.drinkStatus === "yes",
            drinkGlasses: ui.drinkStatus === "yes" ? ui.drinkGlasses : 0,
            drinkGlassSize: ui.drinkGlassSize,
            drinkName: ui.customDrinkName.trim() || "Mineral Water",
            userNote: ui.userNoteInput.trim(),
            photoDataUrl: clarif.photoDataUrl || null,
            aiBaseNutrition: clarif.aiBaseNutrition || null,
          },
          aiSettings: aiConfig,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setNutritionClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false, done: true },
        }));
        saveResolvedClarification(msgId, "done");

        const aiFollowupId = data.messageId || `ai-nut-done-${Date.now()}`;
        const cards: StructuredCardItem[] = Array.isArray(data.cards)
          ? data.cards
          : [];
        const promptInfo: MealPurchasePromptData | null =
          data.mealPurchasePrompt ||
          cards.find((c) => c.mealPurchasePrompt)?.mealPurchasePrompt ||
          null;

        if (promptInfo) {
          setPurchasePromptState((prev) => ({
            ...prev,
            [aiFollowupId]: {
              step: "ask",
              selectedWalletId: promptInfo.wallets?.[0]?.id || "",
              priceInput: String(promptInfo.estimatedPriceIdr || 25000),
              submitting: false,
            },
          }));
        }

        setMessages((prev) => [
          ...prev,
          {
            id: aiFollowupId,
            role: "assistant",
            text: data.reply,
            time: data.timestamp || getCurrentTimeHm(),
            cards,
            mealPurchasePrompt: promptInfo,
          },
        ]);

        broadcastRealtimeRefresh(["Nutrition"]);
      } else {
        setNutritionClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false },
        }));
      }
    } catch (e) {
      console.error("Failed to submit nutrition clarification:", e);
      setNutritionClarifState((prev) => ({
        ...prev,
        [msgId]: { ...ui, submitting: false },
      }));
    }
  }

  async function handleSubmitFinanceClarification(
    msgId: string,
    clarif: FinanceClarificationData
  ) {
    const ui = financeClarifState[msgId];
    if (!ui || ui.submitting || ui.done || ui.cancelled) return;

    const parsedAmount = parseInt(
      ui.amountInput.replace(/[^0-9]/g, ""),
      10
    );
    const finalAmountIdr =
      !isNaN(parsedAmount) && parsedAmount > 0
        ? parsedAmount
        : clarif.detectedAmountIdr > 0
        ? clarif.detectedAmountIdr
        : 20000;

    const finalMerchant =
      ui.merchantInput.trim() || clarif.detectedMerchant || "Receipt Expense";

    const itemsSummary =
      clarif.receiptItems && clarif.receiptItems.length > 0
        ? clarif.receiptItems
            .map(
              (it) =>
                `${it.qty > 1 ? `${it.qty}x ` : ""}${it.name} (Rp ${new Intl.NumberFormat(
                  "id-ID"
                ).format(it.subtotalIdr)})`
            )
            .join(" + ")
        : "Verified via PELITA AI";

    setFinanceClarifState((prev) => ({
      ...prev,
      [msgId]: { ...ui, submitting: true },
    }));

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_finance_clarification",
          userEmail: userEmail || "hamam@pelita.local",
          clarificationPayload: {
            merchant: finalMerchant,
            type: ui.typeChoice,
            category: ui.categoryChoice,
            amountIdr: finalAmountIdr,
            walletId: ui.selectedWalletId,
            receiptImageUrl: clarif.receiptImageUrl || null,
            receiptItems: clarif.receiptItems || [],
            itemsSummary,
          },
          aiSettings: aiConfig,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setFinanceClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false, done: true },
        }));
        saveResolvedClarification(msgId, "done");

        setMessages((prev) => [
          ...prev,
          {
            id: data.messageId || `ai-fin-done-${Date.now()}`,
            role: "assistant",
            text: data.reply,
            time: data.timestamp || getCurrentTimeHm(),
            cards: Array.isArray(data.cards) ? data.cards : [],
          },
        ]);

        broadcastRealtimeRefresh(["Finance"]);
      } else {
        setFinanceClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false },
        }));
      }
    } catch (e) {
      console.error("Failed to submit finance clarification:", e);
      setFinanceClarifState((prev) => ({
        ...prev,
        [msgId]: { ...ui, submitting: false },
      }));
    }
  }

  async function handleSubmitScheduleClarification(
    msgId: string,
    clarif: ScheduleClarificationData
  ) {
    const ui = scheduleClarifState[msgId];
    if (!ui || ui.submitting || ui.done || ui.cancelled) return;

    const finalTitle =
      ui.titleInput.trim() || clarif.detectedTitle || "Scheduled Agenda";
    const finalTimeHm =
      ui.timeChoice === "custom"
        ? ui.customTimeHm || "09:00"
        : ui.timeChoice || "09:00";

    setScheduleClarifState((prev) => ({
      ...prev,
      [msgId]: { ...ui, submitting: true },
    }));

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_schedule_clarification",
          userEmail: userEmail || "hamam@pelita.local",
          clarificationPayload: {
            title: finalTitle,
            description: clarif.detectedDescription || "",
            dateIso: ui.dateIso || clarif.initialDateIso,
            deadlineTimeHm: finalTimeHm,
            priority: ui.priority,
          },
          aiSettings: aiConfig,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setScheduleClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false, done: true },
        }));
        saveResolvedClarification(msgId, "done");

        setMessages((prev) => [
          ...prev,
          {
            id: data.messageId || `ai-sch-done-${Date.now()}`,
            role: "assistant",
            text: data.reply,
            time: data.timestamp || getCurrentTimeHm(),
            cards: Array.isArray(data.cards) ? data.cards : [],
          },
        ]);

        broadcastRealtimeRefresh(["Schedule"]);
      } else {
        setScheduleClarifState((prev) => ({
          ...prev,
          [msgId]: { ...ui, submitting: false },
        }));
      }
    } catch (e) {
      console.error("Failed to submit schedule clarification:", e);
      setScheduleClarifState((prev) => ({
        ...prev,
        [msgId]: { ...ui, submitting: false },
      }));
    }
  }

  async function handleSend(
    overrideText?: string,
    voiceMeta?: {
      isFromVoiceNote?: boolean;
      voiceAudioUrl?: string;
      voiceAudioDataUrl?: string | null;
      voiceDurationSec?: number;
    }
  ) {
    const textToSend = (
      overrideText !== undefined ? overrideText : inputValue
    ).trim();
    if (
      (textToSend.length === 0 &&
        attachments.length === 0 &&
        !voiceMeta?.isFromVoiceNote) ||
      isInputLocked
    ) {
      return;
    }

    if (
      (textToSend.toLowerCase() === "/clear" ||
        textToSend.toLowerCase() === "/reset") &&
      attachments.length === 0
    ) {
      await handleClearChatCommand();
      return;
    }

    const attachedNames = attachments.map((a) => a.name);
    const attachedImagePreviews = attachments
      .filter((a) => a.isImage && a.dataUrl)
      .map((a) => a.dataUrl as string);
    const primaryImageAttachmentDataUrl =
      attachments.find((a) => a.isImage && a.dataUrl)?.dataUrl || null;
    const attachedAudioDataUrl =
      attachments.find((a) => a.isAudio && a.dataUrl)?.dataUrl || null;
    const finalAudioDataUrl =
      voiceMeta?.voiceAudioDataUrl || attachedAudioDataUrl || null;

    const timeStr = getCurrentTimeHm();

    const isBlankOrSolidImage = primaryImageAttachmentDataUrl
      ? await checkImageBlankOrSolidColor(primaryImageAttachmentDataUrl)
      : false;

    const userMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      role: "user",
      text: textToSend,
      time: timeStr,
      attachments: attachedNames,
      attachmentPreviews: attachedImagePreviews,
      voiceAudioUrl: voiceMeta?.voiceAudioUrl || attachedAudioDataUrl || undefined,
      voiceDurationSec: voiceMeta?.voiceDurationSec,
    };

    shouldScrollToBottomRef.current = true;
    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    setAttachments([]);
    setShowAttachMenu(false);
    setIsAiThinking(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: userEmail || "hamam@pelita.local",
          message: textToSend,
          hasAttachment: Boolean(primaryImageAttachmentDataUrl),
          attachmentName: attachedNames[0] || "",
          attachmentNames: attachedNames,
          attachmentDataUrl: primaryImageAttachmentDataUrl,
          isBlankOrSolidImage,
          audioDataUrl: finalAudioDataUrl,
          isVoiceNote: Boolean(
            voiceMeta?.isFromVoiceNote || attachedAudioDataUrl
          ),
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
          },
        ]);
        return;
      }

      const aiMsgId = data.messageId || `ai-${Date.now()}`;
      const cards: StructuredCardItem[] = Array.isArray(data.cards)
        ? data.cards
        : [];
      const promptInfo: MealPurchasePromptData | null =
        data.mealPurchasePrompt ||
        cards.find((c) => c.mealPurchasePrompt)?.mealPurchasePrompt ||
        null;

      const clarifInfo: AiClarificationPrompt | null =
        data.clarificationPrompt ||
        cards.find((c) => c.clarificationPrompt)?.clarificationPrompt ||
        null;

      if (promptInfo) {
        setPurchasePromptState((prev) => ({
          ...prev,
          [aiMsgId]: {
            step: "ask",
            selectedWalletId: promptInfo.wallets?.[0]?.id || "",
            priceInput: String(promptInfo.estimatedPriceIdr || 5000),
            submitting: false,
          },
        }));
      }

      if (clarifInfo) {
        initClarificationStateForMessage(aiMsgId, clarifInfo);
      }

      const aiMsg: ChatMessageItem = {
        id: aiMsgId,
        role: "assistant",
        text: data.reply,
        time: data.timestamp || timeStr,
        cards,
        mealPurchasePrompt: promptInfo,
        clarificationPrompt: clarifInfo,
      };

      shouldScrollToBottomRef.current = true;
      setMessages((prev) => [...prev, aiMsg]);

      const affectedDomains =
        Array.isArray(data.savedDomains) && data.savedDomains.length > 0
          ? data.savedDomains
          : [];

      if (affectedDomains.length > 0) {
        broadcastRealtimeRefresh(affectedDomains);
      }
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

  return (
    <aside
      style={{ width: `${width}px` }}
      onDragEnter={handlePanelDragEnter}
      onDragLeave={handlePanelDragLeave}
      onDragOver={handlePanelDragOver}
      onDrop={handlePanelDrop}
      className="relative shrink-0 flex flex-col border-l border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] select-none overflow-hidden"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,audio/*,.mp3,.wav,.m4a,.ogg,.webm,.pdf"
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

      {/* Live Camera Viewfinder Modal */}
      {showCameraModal && (
        <div className="absolute inset-0 z-50 bg-black/90 backdrop-blur-xs flex flex-col justify-between p-4">
          <div className="flex items-center justify-between text-white">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4" />
              <span className="text-xs font-bold">Take Photo</span>
            </div>
            <button
              type="button"
              onClick={handleCloseCameraModal}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 my-3 rounded-2xl overflow-hidden bg-black border border-white/15 flex items-center justify-center relative">
            {cameraError ? (
              <div className="p-6 text-center flex flex-col items-center gap-3">
                <p className="text-xs text-white/80">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => {
                    handleCloseCameraModal();
                    cameraInputRef.current?.click();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white text-black text-xs font-bold cursor-pointer"
                >
                  Use Device File Picker Instead
                </button>
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            )}
          </div>

          {!cameraError && (
            <div className="flex items-center justify-center gap-4 pb-2">
              <button
                type="button"
                onClick={handleSwitchCameraFacing}
                className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                title="Switch camera"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCapturePhotoFromVideo}
                className="w-14 h-14 rounded-full border-4 border-white bg-white/20 hover:bg-white/40 flex items-center justify-center cursor-pointer transition"
                title="Capture photo"
              >
                <div className="w-10 h-10 rounded-full bg-white" />
              </button>
              <div className="w-9" />
            </div>
          )}
        </div>
      )}

      {isDraggingOverPanel && (
        <div className="absolute inset-2 z-50 rounded-2xl border-2 border-dashed border-[var(--text-primary)] bg-[var(--surface)]/95 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center mb-3">
            <UploadCloud className="w-6 h-6 text-[var(--icon-important)] animate-bounce" />
          </div>
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Drop files to attach
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-[200px]">
            Food photo, receipt/bill, agenda screenshot, or audio (.mp3/.wav)
          </p>
        </div>
      )}

      <div
        onMouseDown={onResizeStart}
        className={`absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize z-30 group flex items-center justify-center ${
          isResizing
            ? "bg-[var(--text-primary)]/15"
            : "hover:bg-[var(--text-primary)]/10"
        }`}
        title="Drag to resize panel"
      >
        <div
          className={`w-[2px] h-8 rounded-full transition-colors ${
            isResizing
              ? "bg-[var(--text-primary)]"
              : "bg-transparent group-hover:bg-[var(--text-muted)]"
          }`}
        />
      </div>

      {/* Minimalist Clean Header */}
      <div className="h-[64px] shrink-0 flex items-center justify-between px-4 border-b border-[var(--border-surface)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[0.82rem] font-bold text-[var(--text-primary)] leading-tight truncate">
              PELITA AI
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-primary)] shrink-0" />
              <span className="text-[0.63rem] text-[var(--text-muted)] truncate">
                Online
              </span>
            </div>
          </div>
        </div>
        <div
          className="p-1.5 rounded-lg text-[var(--text-muted)] bg-[var(--bg-supporting)] border border-[var(--border-surface)] shrink-0"
          title="Privacy Protected"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
        </div>
      </div>

      {/* Messages Scroll Area (WhatsApp-style Lazy Loading) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleMessagesScroll}
        className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 py-5 flex flex-col gap-5 select-text"
      >
        {isLoadingHistory ? (
          <div className="py-12 flex items-center justify-center shrink-0">
            <Loader label="Loading chat..." mode="inline" />
          </div>
        ) : (
          <>
            {hasOlderMessages && (
              <div className="flex justify-center shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleMessageCount((prev) =>
                      Math.min(messages.length, prev + LAZY_LOAD_BATCH_SIZE)
                    )
                  }
                  className="px-3 py-1 rounded-full border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.62rem] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition"
                >
                  {isLoadingOlderMessages
                    ? "Loading older messages..."
                    : `Load older messages (${
                        messages.length - visibleMessageCount
                      } more)`}
                </button>
              </div>
            )}

            {visibleMessages.map((msg) => {
              const promptData =
                msg.mealPurchasePrompt ||
                msg.cards?.find((c) => c.mealPurchasePrompt)
                  ?.mealPurchasePrompt ||
                null;
              const pState = purchasePromptState[msg.id];

              const clarifData =
                msg.clarificationPrompt ||
                msg.cards?.find((c) => c.clarificationPrompt)
                  ?.clarificationPrompt ||
                null;
              const watUi = waterClarifState[msg.id];
              const nutUi = nutritionClarifState[msg.id];
              const finUi = financeClarifState[msg.id];
              const schUi = scheduleClarifState[msg.id];

              const visibleCards = (msg.cards || []).filter(
                (c) =>
                  !c.clarificationPrompt &&
                  c.title !== "__USER_MEDIA_IMAGE__" &&
                  c.title !== "__USER_MEDIA_AUDIO__"
              );

              const hasImages =
                msg.attachmentPreviews && msg.attachmentPreviews.length > 0;
              const nonImageAttachments = (msg.attachments || []).filter(
                (att) =>
                  (!hasImages || !att.match(/\.(png|jpe?g|webp|gif|bmp)$/i)) &&
                  (!msg.voiceAudioUrl ||
                    !att.match(/\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i))
              );

              return msg.role === "user" ? (
                <div
                  key={msg.id}
                  className="w-full min-w-0 shrink-0 flex flex-col items-end gap-1.5"
                >
                  {/* 1. Frameless Photo Card (Persists on Refresh) */}
                  {hasImages && (
                    <div className="max-w-[78%] flex flex-col items-end gap-1.5">
                      {msg.attachmentPreviews!.map((src, i) => (
                        <div
                          key={i}
                          className="relative rounded-2xl overflow-hidden border border-[var(--border-surface)] bg-[var(--bg-supporting)] shadow-sm"
                        >
                          <img
                            src={src}
                            alt="Attached photo"
                            loading="lazy"
                            decoding="async"
                            className="max-h-52 w-auto object-cover block"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 2. Playable Voice Note / Audio Bubble (Persists on Refresh) */}
                  {msg.voiceAudioUrl && (
                    <div className="max-w-[85%] rounded-2xl rounded-tr-xs border border-[var(--border-surface)] bg-[var(--bg-supporting)] px-3 py-2 flex items-center gap-2.5">
                      <Volume2 className="w-4 h-4 text-[var(--icon-important)] shrink-0" />
                      <audio
                        controls
                        preload="metadata"
                        src={msg.voiceAudioUrl}
                        className="h-7 w-44 max-w-full"
                      />
                    </div>
                  )}

                  {/* 3. Text Bubble */}
                  {(Boolean(
                    msg.text &&
                      !msg.text.startsWith("Sent attachment:") &&
                      !msg.text.startsWith("Mengirim lampiran:") &&
                      !msg.text.startsWith("Audio:") &&
                      msg.text !== "Voice Note"
                  ) ||
                    nonImageAttachments.length > 0) && (
                    <div className="max-w-[85%] min-w-0 bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[var(--text-primary)] rounded-2xl rounded-tr-xs px-3.5 py-2.5 text-xs font-medium leading-relaxed break-words overflow-hidden">
                      {msg.text &&
                        !msg.text.startsWith("Sent attachment:") &&
                        !msg.text.startsWith("Mengirim lampiran:") &&
                        !msg.text.startsWith("Audio:") &&
                        msg.text !== "Voice Note" && (
                          <span className="whitespace-pre-wrap break-words">
                            {msg.text}
                          </span>
                        )}
                      {nonImageAttachments.length > 0 && (
                        <div className="mt-1.5 pt-1.5 border-t border-[var(--border-surface)] flex flex-wrap gap-1">
                          {nonImageAttachments.map((att, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--surface)] text-[0.62rem] text-[var(--text-secondary)] truncate max-w-full"
                            >
                              <Paperclip className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{att}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <span className="text-[0.58rem] text-[var(--text-muted)] pr-1">
                    {msg.time}
                  </span>
                </div>
              ) : (
                <div
                  key={msg.id}
                  className="w-full min-w-0 shrink-0 rounded-2xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/35 p-3.5 flex flex-col gap-3 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-5 h-5 rounded-md bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0">
                        <span className="text-[0.6rem] font-bold">P</span>
                      </div>
                      <span className="text-[0.72rem] font-bold text-[var(--text-primary)] tracking-tight truncate">
                        PELITA AI
                      </span>
                    </div>
                    <span className="text-[0.6rem] text-[var(--text-muted)] shrink-0">
                      {msg.time}
                    </span>
                  </div>

                  {visibleCards.map((card, idx) => (
                    <div
                      key={idx}
                      className="w-full min-w-0 bg-[var(--surface)] border border-[var(--border-surface)] rounded-xl p-3 flex flex-col gap-1.5 overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.6rem] font-semibold text-[var(--text-secondary)] shrink-0">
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

                        {card.badge && (
                          <span className="text-[0.6rem] px-2 py-0.5 rounded-full border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[var(--text-secondary)] font-semibold truncate max-w-[135px]">
                            {formatCompactBadge(card.badge)}
                          </span>
                        )}
                      </div>

                      <p className="text-[0.8rem] font-bold text-[var(--text-primary)] leading-snug break-words">
                        {card.title}
                      </p>

                      {card.subtitle && (
                        <p className="text-[0.68rem] text-[var(--text-secondary)] leading-relaxed break-words">
                          {card.subtitle}
                        </p>
                      )}
                    </div>
                  ))}

                  <div className="flex items-start gap-2 text-xs text-[var(--text-primary)] min-w-0">
                    {clarifData &&
                    !(
                      watUi?.done ||
                      watUi?.cancelled ||
                      nutUi?.done ||
                      nutUi?.cancelled ||
                      finUi?.done ||
                      finUi?.cancelled ||
                      schUi?.done ||
                      schUi?.cancelled
                    ) ? (
                      <HelpCircle className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0 mt-0.5" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0 mt-0.5" />
                    )}
                    <span className="font-medium leading-relaxed whitespace-pre-wrap break-words min-w-0 flex-1">
                      {msg.text}
                    </span>
                  </div>

                  {/* =========================================================
                      INTERACTIVE CLARIFICATION CARD 0: WATER / DRINK AMOUNT
                     ========================================================= */}
                  {clarifData &&
                    clarifData.kind === "water_clarification" &&
                    watUi && (
                      <div className="w-full min-w-0 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] p-3 flex flex-col gap-2.5 overflow-hidden">
                        {watUi.done ? (
                          <p className="text-[0.68rem] text-[var(--text-secondary)] font-medium">
                            ✓ Water intake amount confirmed and saved.
                          </p>
                        ) : watUi.cancelled ? (
                          <p className="text-[0.68rem] text-[var(--text-muted)] font-medium">
                            ✕ Cancelled — water intake was not saved to
                            database.
                          </p>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Droplets className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0" />
                              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                How much {clarifData.detectedDrinkName}?
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-1">
                              {[
                                { id: "glasses", label: "By Glass" },
                                { id: "volume", label: "Bottle / Liter" },
                                { id: "custom", label: "Custom ml" },
                              ].map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() =>
                                    setWaterClarifState((prev) => ({
                                      ...prev,
                                      [msg.id]: {
                                        ...watUi,
                                        mode: m.id as
                                          | "glasses"
                                          | "volume"
                                          | "custom",
                                      },
                                    }))
                                  }
                                  className={`py-1 px-2 rounded-lg text-[0.65rem] font-semibold border cursor-pointer transition ${
                                    watUi.mode === m.id
                                      ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                      : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                  }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>

                            {watUi.mode === "glasses" && (
                              <div className="rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 p-2.5 flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                    How many glasses?
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {[1, 2, 3, 4].map((g) => (
                                      <button
                                        key={g}
                                        type="button"
                                        onClick={() =>
                                          setWaterClarifState((prev) => ({
                                            ...prev,
                                            [msg.id]: {
                                              ...watUi,
                                              glassesCount: g,
                                            },
                                          }))
                                        }
                                        className={`w-6 h-6 rounded text-[0.65rem] font-bold border cursor-pointer ${
                                          watUi.glassesCount === g
                                            ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                            : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                        }`}
                                      >
                                        {g}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWaterClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...watUi,
                                          glassSize: "small",
                                        },
                                      }))
                                    }
                                    className={`py-1 px-2 rounded text-[0.63rem] font-semibold border cursor-pointer ${
                                      watUi.glassSize === "small"
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                    }`}
                                  >
                                    Small Glass (200ml)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWaterClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...watUi,
                                          glassSize: "large",
                                        },
                                      }))
                                    }
                                    className={`py-1 px-2 rounded text-[0.63rem] font-semibold border cursor-pointer ${
                                      watUi.glassSize === "large"
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                    }`}
                                  >
                                    Large Glass (350ml)
                                  </button>
                                </div>
                              </div>
                            )}

                            {watUi.mode === "volume" && (
                              <div className="flex flex-wrap gap-1">
                                {[
                                  { ml: 250, label: "250 ml" },
                                  { ml: 500, label: "500 ml (1/2 L)" },
                                  { ml: 600, label: "600 ml (Bottle)" },
                                  { ml: 1000, label: "1 Liter" },
                                  { ml: 1500, label: "1.5 Liters" },
                                ].map((v) => (
                                  <button
                                    key={v.ml}
                                    type="button"
                                    onClick={() =>
                                      setWaterClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...watUi,
                                          volumePresetMl: v.ml,
                                        },
                                      }))
                                    }
                                    className={`px-2 py-1 rounded-lg text-[0.65rem] font-semibold border cursor-pointer ${
                                      watUi.volumePresetMl === v.ml
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                    }`}
                                  >
                                    {v.label}
                                  </button>
                                ))}
                              </div>
                            )}

                            {watUi.mode === "custom" && (
                              <input
                                type="number"
                                min={50}
                                step={50}
                                value={watUi.customMlText}
                                onChange={(e) =>
                                  setWaterClarifState((prev) => ({
                                    ...prev,
                                    [msg.id]: {
                                      ...watUi,
                                      customMlText: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Enter volume in ml (e.g., 450)"
                                className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs text-[var(--text-primary)] outline-none"
                              />
                            )}

                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={watUi.submitting}
                                onClick={() =>
                                  handleSubmitWaterClarification(
                                    msg.id,
                                    clarifData
                                  )
                                }
                                className="flex-1 py-1.5 px-3 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-xs font-bold cursor-pointer transition hover:opacity-90 disabled:opacity-50"
                              >
                                {watUi.submitting
                                  ? "Logging..."
                                  : "Save Water Intake"}
                              </button>
                              <button
                                type="button"
                                disabled={watUi.submitting}
                                onClick={() =>
                                  handleCancelClarificationSession(
                                    msg.id,
                                    "water_clarification"
                                  )
                                }
                                className="py-1.5 px-3 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                  {/* =========================================================
                      INTERACTIVE CLARIFICATION CARD 1: NUTRITION + NOTE ("WITHOUT RICE")
                     ========================================================= */}
                  {clarifData &&
                    clarifData.kind === "nutrition_clarification" &&
                    nutUi && (
                      <div className="w-full min-w-0 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] p-3 flex flex-col gap-2.5 overflow-hidden">
                        {nutUi.done ? (
                          <p className="text-[0.68rem] text-[var(--text-secondary)] font-medium">
                            ✓ Details for{" "}
                            <span className="font-semibold text-[var(--text-primary)]">
                              {nutUi.foodNameInput ||
                                clarifData.detectedFoodName}
                            </span>{" "}
                            saved to Nutrition.
                          </p>
                        ) : nutUi.cancelled ? (
                          <p className="text-[0.68rem] text-[var(--text-muted)] font-medium">
                            ✕ Cancelled — meal was not saved to database.
                          </p>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Utensils className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0" />
                              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {clarifData.isFromPhoto
                                  ? "Review Dish & Add Note"
                                  : `Meal Details: ${clarifData.detectedFoodName}`}
                              </span>
                            </div>

                            {/* Editable Dish Name (shown for photos or unclear images) */}
                            {(clarifData.isFromPhoto ||
                              clarifData.isUnclearPhoto) && (
                              <div className="flex flex-col gap-1">
                                <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                  Dish Name
                                </span>
                                <input
                                  type="text"
                                  value={nutUi.foodNameInput}
                                  onChange={(e) =>
                                    setNutritionClarifState((prev) => ({
                                      ...prev,
                                      [msg.id]: {
                                        ...nutUi,
                                        foodNameInput: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="e.g., Grilled Squid / Fried Rice"
                                  className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
                                />
                              </div>
                            )}

                            {/* User Note / Correction Field (e.g. "Without rice / tanpa nasi") */}
                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)] flex items-center gap-1">
                                <MessageSquarePlus className="w-3 h-3 text-[var(--icon-important)]" />
                                <span>
                                  Note / Correction (e.g., &quot;Without
                                  rice&quot;)
                                </span>
                              </span>
                              <input
                                type="text"
                                value={nutUi.userNoteInput}
                                onChange={(e) =>
                                  setNutritionClarifState((prev) => ({
                                    ...prev,
                                    [msg.id]: {
                                      ...nutUi,
                                      userNoteInput: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Add note: Without rice / tanpa nasi, less oil..."
                                className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs text-[var(--text-primary)] outline-none"
                              />
                              <div className="flex flex-wrap gap-1 mt-0.5">
                                {[
                                  "Without rice (Tanpa nasi)",
                                  "Extra rice",
                                  "No sugar",
                                ].map((quickNote) => {
                                  const isSelected = nutUi.userNoteInput
                                    .toLowerCase()
                                    .includes(quickNote.toLowerCase());
                                  return (
                                    <button
                                      key={quickNote}
                                      type="button"
                                      onClick={() =>
                                        setNutritionClarifState((prev) => ({
                                          ...prev,
                                          [msg.id]: {
                                            ...nutUi,
                                            userNoteInput: isSelected
                                              ? ""
                                              : quickNote,
                                          },
                                        }))
                                      }
                                      className={`px-2 py-0.5 rounded-md text-[0.6rem] font-semibold border cursor-pointer transition ${
                                        isSelected
                                          ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                          : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)] hover:text-[var(--text-primary)]"
                                      }`}
                                    >
                                      {quickNote}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.68rem] font-semibold text-[var(--text-secondary)]">
                                Portion / Weight
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {[
                                  "1 Serving",
                                  "1/2 Serving",
                                  "100g",
                                  "150g",
                                  "200g",
                                  "custom",
                                ].map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setNutritionClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...nutUi,
                                          portionChoice: opt,
                                        },
                                      }))
                                    }
                                    className={`px-2 py-1 rounded-lg text-[0.65rem] font-semibold border cursor-pointer transition ${
                                      nutUi.portionChoice === opt
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)] hover:text-[var(--text-primary)]"
                                    }`}
                                  >
                                    {opt === "custom" ? "Custom" : opt}
                                  </button>
                                ))}
                              </div>
                              {nutUi.portionChoice === "custom" && (
                                <input
                                  type="text"
                                  value={nutUi.customPortionText}
                                  onChange={(e) =>
                                    setNutritionClarifState((prev) => ({
                                      ...prev,
                                      [msg.id]: {
                                        ...nutUi,
                                        customPortionText: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Type portion/grams (e.g., 250g / 2 pieces)"
                                  className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs text-[var(--text-primary)] outline-none mt-0.5"
                                />
                              )}
                            </div>

                            {clarifData.needsPoultryPart && (
                              <div className="flex flex-col gap-1 pt-2 border-t border-[var(--border-surface)]">
                                <span className="text-[0.68rem] font-semibold text-[var(--text-secondary)]">
                                  {clarifData.poultryType === "duck"
                                    ? "Duck"
                                    : "Chicken"}{" "}
                                  Part
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  {[
                                    "Breast",
                                    "Thigh",
                                    "Drumstick",
                                    "Wing",
                                    "custom",
                                  ].map((part) => (
                                    <button
                                      key={part}
                                      type="button"
                                      onClick={() =>
                                        setNutritionClarifState((prev) => ({
                                          ...prev,
                                          [msg.id]: {
                                            ...nutUi,
                                            partChoice: part,
                                          },
                                        }))
                                      }
                                      className={`px-2 py-1 rounded-lg text-[0.65rem] font-semibold border cursor-pointer transition ${
                                        nutUi.partChoice === part
                                          ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                          : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)] hover:text-[var(--text-primary)]"
                                      }`}
                                    >
                                      {part === "custom" ? "Custom" : part}
                                    </button>
                                  ))}
                                </div>
                                {nutUi.partChoice === "custom" && (
                                  <input
                                    type="text"
                                    value={nutUi.customPartText}
                                    onChange={(e) =>
                                      setNutritionClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...nutUi,
                                          customPartText: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Type part (e.g., Skinless breast)..."
                                    className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs text-[var(--text-primary)] outline-none mt-0.5"
                                  />
                                )}
                              </div>
                            )}

                            <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--border-surface)]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[0.68rem] font-semibold text-[var(--text-secondary)] flex items-center gap-1">
                                  <Droplets className="w-3 h-3 text-[var(--icon-important)]" />
                                  <span>Include a drink?</span>
                                </span>
                                <div className="grid grid-cols-2 gap-1 w-36">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNutritionClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...nutUi,
                                          drinkStatus: "yes",
                                        },
                                      }))
                                    }
                                    className={`py-1 rounded-lg text-[0.65rem] font-semibold border cursor-pointer ${
                                      nutUi.drinkStatus === "yes"
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                    }`}
                                  >
                                    Yes
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNutritionClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...nutUi,
                                          drinkStatus: "no",
                                        },
                                      }))
                                    }
                                    className={`py-1 rounded-lg text-[0.65rem] font-semibold border cursor-pointer ${
                                      nutUi.drinkStatus === "no"
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                    }`}
                                  >
                                    No
                                  </button>
                                </div>
                              </div>

                              {nutUi.drinkStatus === "yes" && (
                                <div className="rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 p-2 flex flex-col gap-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[0.65rem] text-[var(--text-secondary)]">
                                      Glasses
                                    </span>
                                    <div className="flex items-center gap-1">
                                      {[1, 2, 3, 4].map((g) => (
                                        <button
                                          key={g}
                                          type="button"
                                          onClick={() =>
                                            setNutritionClarifState((prev) => ({
                                              ...prev,
                                              [msg.id]: {
                                                ...nutUi,
                                                drinkGlasses: g,
                                              },
                                            }))
                                          }
                                          className={`w-6 h-6 rounded text-[0.65rem] font-bold border cursor-pointer ${
                                            nutUi.drinkGlasses === g
                                              ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                              : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                          }`}
                                        >
                                          {g}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setNutritionClarifState((prev) => ({
                                          ...prev,
                                          [msg.id]: {
                                            ...nutUi,
                                            drinkGlassSize: "small",
                                          },
                                        }))
                                      }
                                      className={`py-1 px-2 rounded text-[0.63rem] font-semibold border cursor-pointer ${
                                        nutUi.drinkGlassSize === "small"
                                          ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                          : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                      }`}
                                    >
                                      Small Glass (200ml)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setNutritionClarifState((prev) => ({
                                          ...prev,
                                          [msg.id]: {
                                            ...nutUi,
                                            drinkGlassSize: "large",
                                          },
                                        }))
                                      }
                                      className={`py-1 px-2 rounded text-[0.63rem] font-semibold border cursor-pointer ${
                                        nutUi.drinkGlassSize === "large"
                                          ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                          : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                      }`}
                                    >
                                      Large Glass (350ml)
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={nutUi.submitting}
                                onClick={() =>
                                  handleSubmitNutritionClarification(
                                    msg.id,
                                    clarifData
                                  )
                                }
                                className="flex-1 py-1.5 px-3 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-xs font-bold cursor-pointer transition hover:opacity-90 disabled:opacity-50"
                              >
                                {nutUi.submitting
                                  ? "Saving..."
                                  : "Save to Nutrition"}
                              </button>
                              <button
                                type="button"
                                disabled={nutUi.submitting}
                                onClick={() =>
                                  handleCancelClarificationSession(
                                    msg.id,
                                    "nutrition_clarification"
                                  )
                                }
                                className="py-1.5 px-3 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                  {/* =========================================================
                      INTERACTIVE CLARIFICATION CARD 1.5: FINANCE / UNCLEAR RECEIPT
                     ========================================================= */}
                  {clarifData &&
                    clarifData.kind === "finance_clarification" &&
                    finUi && (
                      <div className="w-full min-w-0 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] p-3 flex flex-col gap-2.5 overflow-hidden">
                        {finUi.done ? (
                          <p className="text-[0.68rem] text-[var(--text-secondary)] font-medium">
                            ✓ Receipt / transaction for{" "}
                            <span className="font-semibold text-[var(--text-primary)]">
                              {finUi.merchantInput || "Expense"}
                            </span>{" "}
                            saved to Finance.
                          </p>
                        ) : finUi.cancelled ? (
                          <p className="text-[0.68rem] text-[var(--text-muted)] font-medium">
                            ✕ Cancelled — receipt was not saved to database.
                          </p>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Receipt className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0" />
                              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {clarifData.isUnclearReceipt
                                  ? "Verify Unclear Receipt / Bill"
                                  : "Complete Finance Details"}
                              </span>
                            </div>

                            {clarifData.isUnclearReceipt &&
                              clarifData.unclearReason && (
                                <div className="rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] p-2 flex items-start gap-1.5">
                                  <AlertCircle className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0 mt-0.5" />
                                  <p className="text-[0.64rem] text-[var(--text-secondary)] leading-snug">
                                    {clarifData.unclearReason}
                                  </p>
                                </div>
                              )}

                            {clarifData.receiptItems &&
                              clarifData.receiptItems.length > 0 && (
                                <div className="rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-2 flex flex-col gap-1">
                                  <span className="text-[0.62rem] font-bold text-[var(--text-secondary)]">
                                    Detected Items on Receipt:
                                  </span>
                                  {clarifData.receiptItems.map((it, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between text-[0.64rem] text-[var(--text-primary)] gap-2"
                                    >
                                      <span className="truncate">
                                        {it.qty}x {it.name}
                                      </span>
                                      <span className="font-semibold shrink-0">
                                        Rp{" "}
                                        {new Intl.NumberFormat("id-ID").format(
                                          it.subtotalIdr
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                Merchant / Bill Name
                              </span>
                              <input
                                type="text"
                                value={finUi.merchantInput}
                                onChange={(e) =>
                                  setFinanceClarifState((prev) => ({
                                    ...prev,
                                    [msg.id]: {
                                      ...finUi,
                                      merchantInput: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="e.g., Indomaret, Starbucks, PLN Bill"
                                className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                Total Amount (IDR)
                              </span>
                              <div className="relative flex items-center">
                                <span className="absolute left-2.5 text-xs font-bold text-[var(--text-muted)]">
                                  Rp
                                </span>
                                <input
                                  type="number"
                                  min={500}
                                  step={500}
                                  value={finUi.amountInput}
                                  onChange={(e) =>
                                    setFinanceClarifState((prev) => ({
                                      ...prev,
                                      [msg.id]: {
                                        ...finUi,
                                        amountInput: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Enter total amount (e.g., 45000)"
                                  className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] pl-8 pr-2.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
                                />
                              </div>
                            </div>

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                Category
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {[
                                  "Food & drinks",
                                  "Shopping",
                                  "Bills",
                                  "Transport",
                                  "Work / Freelance",
                                ].map((cat) => (
                                  <button
                                    key={cat}
                                    type="button"
                                    onClick={() =>
                                      setFinanceClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...finUi,
                                          categoryChoice: cat,
                                        },
                                      }))
                                    }
                                    className={`px-2 py-1 rounded-lg text-[0.63rem] font-semibold border cursor-pointer transition ${
                                      finUi.categoryChoice === cat
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                    }`}
                                  >
                                    {cat}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {clarifData.wallets &&
                              clarifData.wallets.length > 0 && (
                                <div className="flex flex-col gap-1">
                                  <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                    Wallet
                                  </span>
                                  <div className="relative min-w-0">
                                    <select
                                      value={finUi.selectedWalletId}
                                      onChange={(e) =>
                                        setFinanceClarifState((prev) => ({
                                          ...prev,
                                          [msg.id]: {
                                            ...finUi,
                                            selectedWalletId: e.target.value,
                                          },
                                        }))
                                      }
                                      className="w-full h-8 appearance-none rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] pl-2.5 pr-7 text-xs font-semibold text-[var(--text-primary)] outline-none truncate"
                                    >
                                      {clarifData.wallets.map((w) => (
                                        <option key={w.id} value={w.id}>
                                          {w.name} (Rp{" "}
                                          {new Intl.NumberFormat(
                                            "id-ID"
                                          ).format(w.balanceIdr)}
                                          )
                                        </option>
                                      ))}
                                    </select>
                                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  </div>
                                </div>
                              )}

                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={finUi.submitting}
                                onClick={() =>
                                  handleSubmitFinanceClarification(
                                    msg.id,
                                    clarifData
                                  )
                                }
                                className="flex-1 py-1.5 px-3 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-xs font-bold cursor-pointer transition hover:opacity-90 disabled:opacity-50"
                              >
                                {finUi.submitting
                                  ? "Saving..."
                                  : "Save Receipt to Finance"}
                              </button>
                              <button
                                type="button"
                                disabled={finUi.submitting}
                                onClick={() =>
                                  handleCancelClarificationSession(
                                    msg.id,
                                    "finance_clarification"
                                  )
                                }
                                className="py-1.5 px-3 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                  {/* =========================================================
                      INTERACTIVE CLARIFICATION CARD 2: SCHEDULE / AGENDA
                     ========================================================= */}
                  {clarifData &&
                    clarifData.kind === "schedule_clarification" &&
                    schUi && (
                      <div className="w-full min-w-0 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] p-3 flex flex-col gap-2.5 overflow-hidden">
                        {schUi.done ? (
                          <p className="text-[0.68rem] text-[var(--text-secondary)] font-medium">
                            ✓ Schedule{" "}
                            <span className="font-semibold text-[var(--text-primary)]">
                              {schUi.titleInput || clarifData.detectedTitle}
                            </span>{" "}
                            saved ({schUi.dateIso} ·{" "}
                            {schUi.timeChoice === "custom"
                              ? schUi.customTimeHm
                              : schUi.timeChoice}{" "}
                            WIB).
                          </p>
                        ) : schUi.cancelled ? (
                          <p className="text-[0.68rem] text-[var(--text-muted)] font-medium">
                            ✕ Cancelled — agenda was not saved to database.
                          </p>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Clock className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0" />
                              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {clarifData.isFromScreenshot
                                  ? "Confirm Agenda from Screenshot"
                                  : `Schedule: ${clarifData.detectedTitle}`}
                              </span>
                            </div>

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                Agenda Name
                              </span>
                              <input
                                type="text"
                                value={schUi.titleInput}
                                onChange={(e) =>
                                  setScheduleClarifState((prev) => ({
                                    ...prev,
                                    [msg.id]: {
                                      ...schUi,
                                      titleInput: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Agenda or meeting title"
                                className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                Date
                              </span>
                              <input
                                type="date"
                                value={schUi.dateIso}
                                onChange={(e) =>
                                  setScheduleClarifState((prev) => ({
                                    ...prev,
                                    [msg.id]: {
                                      ...schUi,
                                      dateIso: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-[0.7rem] font-semibold text-[var(--text-primary)] outline-none"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                Time (WIB)
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {Array.from(
                                  new Set([
                                    ...(clarifData.initialTimeHm
                                      ? [clarifData.initialTimeHm]
                                      : []),
                                    "07:00",
                                    "09:00",
                                    "13:00",
                                    "15:30",
                                    "19:00",
                                    "20:00",
                                    "custom",
                                  ])
                                ).map((tm) => (
                                  <button
                                    key={tm}
                                    type="button"
                                    onClick={() =>
                                      setScheduleClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...schUi,
                                          timeChoice: tm,
                                        },
                                      }))
                                    }
                                    className={`px-2 py-1 rounded-lg text-[0.65rem] font-semibold border cursor-pointer transition ${
                                      schUi.timeChoice === tm
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)] hover:text-[var(--text-primary)]"
                                    }`}
                                  >
                                    {tm === "custom" ? "Custom" : tm}
                                  </button>
                                ))}
                              </div>
                              {schUi.timeChoice === "custom" && (
                                <input
                                  type="time"
                                  value={schUi.customTimeHm}
                                  onChange={(e) =>
                                    setScheduleClarifState((prev) => ({
                                      ...prev,
                                      [msg.id]: {
                                        ...schUi,
                                        customTimeHm: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] px-2.5 text-xs font-semibold text-[var(--text-primary)] outline-none mt-0.5"
                                />
                              )}
                            </div>

                            <div className="flex flex-col gap-1">
                              <span className="text-[0.65rem] font-semibold text-[var(--text-secondary)]">
                                How Important Is This Agenda?
                              </span>
                              <div className="grid grid-cols-3 gap-1">
                                {[
                                  {
                                    id: "not_important",
                                    label: "Not Important",
                                  },
                                  { id: "important", label: "Important" },
                                  {
                                    id: "very_important",
                                    label: "Very Important",
                                  },
                                ].map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() =>
                                      setScheduleClarifState((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...schUi,
                                          priority: p.id as
                                            | "not_important"
                                            | "important"
                                            | "very_important",
                                        },
                                      }))
                                    }
                                    className={`py-1 px-1.5 rounded-lg text-[0.62rem] font-semibold border cursor-pointer truncate ${
                                      schUi.priority === p.id
                                        ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                                        : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                                    }`}
                                  >
                                    {p.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={schUi.submitting}
                                onClick={() =>
                                  handleSubmitScheduleClarification(
                                    msg.id,
                                    clarifData
                                  )
                                }
                                className="flex-1 py-1.5 px-3 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-xs font-bold cursor-pointer transition hover:opacity-90 disabled:opacity-50"
                              >
                                {schUi.submitting
                                  ? "Saving..."
                                  : "Save to Schedule"}
                              </button>
                              <button
                                type="button"
                                disabled={schUi.submitting}
                                onClick={() =>
                                  handleCancelClarificationSession(
                                    msg.id,
                                    "schedule_clarification"
                                  )
                                }
                                className="py-1.5 px-3 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                  {/* =========================================================
                      MEAL / DRINK PURCHASE VALIDATION
                     ========================================================= */}
                  {promptData && pState && (
                    <div className="w-full min-w-0 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] p-3 flex flex-col gap-2 overflow-hidden">
                      {pState.step === "ask" && (
                        <>
                          <p className="text-[0.72rem] font-bold text-[var(--text-primary)]">
                            Paid with personal money?
                          </p>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPurchasePromptState((prev) => ({
                                  ...prev,
                                  [msg.id]: {
                                    ...pState,
                                    step: "select_wallet",
                                  },
                                }))
                              }
                              className="py-1.5 px-2.5 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.7rem] font-bold cursor-pointer transition hover:opacity-90"
                            >
                              Yes, Deduct Wallet
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeclineMealWalletExpense(msg.id)
                              }
                              className="py-1.5 px-2.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] text-[0.7rem] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition"
                            >
                              No / Free
                            </button>
                          </div>
                        </>
                      )}

                      {pState.step === "select_wallet" && (
                        <div className="flex flex-col gap-2 min-w-0">
                          <p className="text-[0.7rem] font-bold text-[var(--text-primary)] truncate">
                            Select Wallet &amp; Amount
                          </p>
                          {promptData.wallets &&
                          promptData.wallets.length > 0 ? (
                            <div className="relative min-w-0">
                              <select
                                value={pState.selectedWalletId}
                                onChange={(e) =>
                                  setPurchasePromptState((prev) => ({
                                    ...prev,
                                    [msg.id]: {
                                      ...pState,
                                      selectedWalletId: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full h-8 appearance-none rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] pl-2.5 pr-7 text-xs font-semibold text-[var(--text-primary)] outline-none truncate"
                              >
                                {promptData.wallets.map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.name} (Rp{" "}
                                    {new Intl.NumberFormat("id-ID").format(
                                      w.balanceIdr
                                    )}
                                    )
                                  </option>
                                ))}
                              </select>
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                          ) : (
                            <p className="text-[0.68rem] text-[var(--text-secondary)]">
                              Cash Wallet will be created automatically.
                            </p>
                          )}

                          <div className="relative flex items-center">
                            <span className="absolute left-2.5 text-xs font-bold text-[var(--text-muted)]">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={500}
                              step={500}
                              value={pState.priceInput}
                              onChange={(e) =>
                                setPurchasePromptState((prev) => ({
                                  ...prev,
                                  [msg.id]: {
                                    ...pState,
                                    priceInput: e.target.value,
                                  },
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleConfirmMealWalletExpense(
                                    msg.id,
                                    promptData
                                  );
                                }
                              }}
                              className="w-full h-8 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] pl-8 pr-2.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
                            />
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={pState.submitting}
                              onClick={() =>
                                handleConfirmMealWalletExpense(
                                  msg.id,
                                  promptData
                                )
                              }
                              className="flex-1 py-1.5 px-2.5 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.7rem] font-bold cursor-pointer transition disabled:opacity-50"
                            >
                              {pState.submitting ? "Saving..." : "Save Expense"}
                            </button>
                            <button
                              type="button"
                              disabled={pState.submitting}
                              onClick={() =>
                                handleDeclineMealWalletExpense(msg.id)
                              }
                              className="py-1.5 px-2.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-supporting)] text-[0.7rem] font-semibold text-[var(--text-secondary)] cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {pState.step === "done_no" && (
                        <p className="text-[0.68rem] text-[var(--text-secondary)]">
                          ✓ Logged in Nutrition only (no wallet deduction).
                        </p>
                      )}

                      {pState.step === "done_yes" && (
                        <p className="text-[0.68rem] text-[var(--text-primary)] font-semibold">
                          ✓ Wallet balance updated.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {isAiThinking && (
              <div className="shrink-0">
                <Loader mode="ai-chat" label="PELITA AI is thinking..." />
              </div>
            )}
          </>
        )}
        <div ref={messagesEndRef} className="shrink-0" />
      </div>

      {/* Bottom Input Dock */}
      <div
        ref={attachMenuRef}
        className="relative shrink-0 px-4 pb-3 pt-2 border-t border-[var(--border-surface)]"
      >
        {hasActivePendingSession && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center gap-2 text-[0.66rem] font-semibold text-[var(--text-secondary)]">
            <Lock className="w-3 h-3 text-[var(--icon-important)] shrink-0" />
            <span className="truncate">
              Please Save or Cancel the active session above to continue.
            </span>
          </div>
        )}

        {voiceStatusHint && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.68rem] text-[var(--text-secondary)]">
            {voiceStatusHint}
          </div>
        )}

        {showAttachMenu && !isInputLocked && (
          <div className="absolute bottom-full left-4 right-4 mb-2.5 rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-3.5 shadow-xl flex flex-col gap-3 z-40">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Attach Photo, Receipt, Agenda, or Audio
              </p>
              <button
                type="button"
                onClick={() => setShowAttachMenu(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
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
              className={`rounded-xl border-2 border-dashed p-3.5 flex flex-col items-center justify-center text-center cursor-pointer transition ${
                isDraggingOverZone
                  ? "border-[var(--text-primary)] bg-[var(--bg-supporting)]"
                  : "border-[var(--border-input)] bg-[var(--bg-supporting)]/50 hover:bg-[var(--bg-supporting)]"
              }`}
            >
              <UploadCloud className="w-4 h-4 text-[var(--icon-important)] mb-1.5" />
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Click or drop file
              </p>
              <p className="text-[0.6rem] text-[var(--text-muted)] mt-0.5">
                PNG, JPG, WEBP, MP3, WAV, M4A, PDF
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => startCameraStream(cameraFacingMode)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-primary)] hover:opacity-90 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                <span>Camera</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-xs font-semibold text-[var(--text-primary)] hover:opacity-90 cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                <span>Files</span>
              </button>
            </div>
          </div>
        )}

        {attachments.length > 0 && (
          <div className="mb-2 flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            {attachments.map((item) => (
              <div
                key={item.id}
                className="group relative flex items-center gap-2 pl-2 pr-7 py-1.5 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)] shrink-0 max-w-[190px]"
              >
                {item.isImage && item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="w-7 h-7 rounded-lg object-cover border border-[var(--border-surface)] shrink-0"
                  />
                ) : item.isAudio ? (
                  <div className="w-7 h-7 rounded-lg bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                    <Volume2 className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                  </div>
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                    <FileText className="w-3.5 h-3.5 text-[var(--icon-important)]" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[0.68rem] font-semibold text-[var(--text-primary)] truncate">
                    {item.name}
                  </p>
                  <p className="text-[0.58rem] text-[var(--text-muted)] flex items-center gap-1">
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
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[var(--surface)] border border-[var(--border-surface)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* =========================================================
            VOICE NOTE RECORDER BAR (PAUSE, PLAY PREVIEW, RESUME, CANCEL, SEND)
           ========================================================= */}
        {vnStatus !== "idle" ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-[var(--border-input)] bg-[var(--bg-supporting)] p-2.5">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                {vnStatus === "recording" ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                )}
                <span className="text-xs font-bold text-[var(--text-primary)] shrink-0">
                  {vnStatus === "recording" ? "Recording..." : "Paused"}
                </span>
                <span className="text-xs font-mono text-[var(--text-secondary)] shrink-0">
                  {formatDurationMmSs(vnDurationSec)}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCancelVoiceNote}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] cursor-pointer"
                  title="Discard Voice Note"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>

                {vnStatus === "recording" ? (
                  <button
                    type="button"
                    onClick={handlePauseVoiceNote}
                    className="px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                    title="Pause recording to listen"
                  >
                    <Pause className="w-3 h-3" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleTogglePlayVoicePreview}
                      disabled={!vnAudioUrl}
                      className="px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      title="Listen to recording"
                    >
                      {vnIsPlayingPreview ? (
                        <>
                          <Pause className="w-3 h-3" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleResumeVoiceNote}
                      className="px-2.5 py-1 rounded-lg border border-[var(--border-surface)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                      title="Resume recording"
                    >
                      <Mic className="w-3 h-3" />
                      <span>Resume</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleSendVoiceNote}
                  className="px-3 py-1 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
                  title="Send Voice Note"
                >
                  <SendHorizontal className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </div>
            </div>

            <input
              type="text"
              value={vnTranscript}
              onChange={(e) => {
                vnTranscriptRef.current = e.target.value;
                setVnTranscript(e.target.value);
              }}
              placeholder="Spoken words appear here (or type voice note caption)..."
              className="w-full h-7 rounded-lg border border-[var(--border-surface)] bg-[var(--surface)] px-2.5 text-[0.72rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`flex-1 min-w-0 relative flex items-center rounded-full border border-[var(--border-input)] bg-[var(--bg-supporting)] px-1.5 py-1 ${
                isInputLocked ? "opacity-55" : ""
              }`}
            >
              <button
                type="button"
                disabled={isInputLocked}
                onClick={() => setShowAttachMenu((prev) => !prev)}
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer disabled:cursor-not-allowed ${
                  showAttachMenu
                    ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] rotate-45"
                    : "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]"
                }`}
                title="Attach photo, receipt, agenda, or audio"
                aria-label="Attach photo, receipt, agenda, or audio"
              >
                <Plus className="w-4 h-4 transition-transform duration-150" />
              </button>

              <input
                type="text"
                value={inputValue}
                disabled={isInputLocked}
                onChange={(e) => setInputValue(e.target.value)}
                onPaste={handleInputPaste}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  hasActivePendingSession
                    ? "Save or Cancel the active card above..."
                    : attachments.length > 0
                    ? "Add a note (e.g., 'Without rice / tanpa nasi')..."
                    : "Ask PELITA or paste image (Ctrl+V)..."
                }
                className="flex-1 min-w-0 bg-transparent px-2.5 text-[0.78rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none disabled:cursor-not-allowed"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (canSend) {
                  handleSend();
                } else {
                  handleStartVoiceNote();
                }
              }}
              disabled={isInputLocked}
              className="w-9 h-9 rounded-full bg-[var(--action-primary)] text-[var(--action-primary-text)] flex items-center justify-center shrink-0 cursor-pointer transition hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
              title={canSend ? "Send message" : "Record Voice Note"}
              aria-label={canSend ? "Send message" : "Record Voice Note"}
            >
              {canSend ? (
                <SendHorizontal className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
          </div>
        )}
      </div>
      <p className="text-center text-[0.58rem] text-[var(--text-muted)] pb-2.5 px-4 shrink-0">
        Private by design. Powered by your context.
      </p>
    </aside>
  );
}
// src/app/api/ai/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
import * as prismaModule from "@/lib/prisma";
import { ensureFinanceTables, getAllFinanceData } from "@/lib/finance-store";
import { ensureScheduleTable } from "@/lib/schedule-store";
import { ensureNutritionTables } from "@/lib/nutrition-store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma: any =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (prismaModule as any).prisma || (prismaModule as any).default;

export interface AiStructuredCard {
  domain: "nutrition" | "finance" | "schedule";
  title: string;
  badge: string;
  subtitle: string;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentTimeHm(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function formatDateLabel(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// Helper ekstraksi nominal Rupiah dari kalimat chat (contoh: "Rp20.000", "25rb", "50k", "150000")
function extractRupiahAmount(text: string): number | null {
  const lower = text.toLowerCase();

  const rpMatch = lower.match(/rp\.?\s*([0-9]+(?:[.,][0-9]{3})*)/i);
  if (rpMatch) {
    const cleaned = rpMatch[1].replace(/[.,]/g, "");
    const val = parseInt(cleaned, 10);
    if (!isNaN(val) && val > 0) return val;
  }

  const kMatch = lower.match(/\b([0-9]+)\s*(rb|ribu|k)\b/i);
  if (kMatch) {
    const val = parseInt(kMatch[1], 10) * 1000;
    if (!isNaN(val) && val > 0) return val;
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    await Promise.all([
      ensureFinanceTables(),
      ensureScheduleTable(),
      ensureNutritionTables(),
    ]);

    const body = await req.json();
    const message = String(body.message || "").trim();
    const hasAttachment = Boolean(body.hasAttachment);
    const attachmentName = String(body.attachmentName || "");

    // Potongan pembacaan aiSettings pada src/app/api/ai/chat/route.ts (Baris 63-98)
    const aiSettings = body.aiSettings || {};
    const aiMode = aiSettings.aiMode === "custom" ? "custom" : "builtin";
    const autoSwitchOptimal = Boolean(
      aiSettings.autoSwitchOptimalAi ?? aiSettings.autoSwitchOnTokenOut ?? true
    );
    const externalKeys = Array.isArray(aiSettings.externalKeys)
      ? aiSettings.externalKeys.filter(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (k: any) => k.status === "connected" && k.apiKey
        )
      : [];

    let engineUsedLabel = "PELITA Built-in AI";
    let fallbackTriggered = false;

    if (aiMode === "custom") {
      const preferredKey =
        externalKeys.find(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (k: any) => k.id === aiSettings.activeKeyId
        ) || externalKeys[0];

      if (preferredKey && !String(preferredKey.apiKey).includes("expired")) {
        engineUsedLabel = `${preferredKey.providerName} · ${preferredKey.selectedModel}`;
      } else if (autoSwitchOptimal) {
        // Cari key eksternal lain yang masih aktif, atau fallback ke PELITA Built-in AI
        const backupKey = externalKeys.find(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (k: any) =>
            k.id !== preferredKey?.id && !String(k.apiKey).includes("expired")
        );
        fallbackTriggered = true;
        engineUsedLabel = backupKey
          ? `Optimal Switch · ${backupKey.providerName} (${backupKey.selectedModel})`
          : "Optimal Switch · PELITA Built-in AI";
      } else {
        return NextResponse.json(
          {
            error:
              "Selected external API key is unavailable or out of tokens, and Auto-Switch Optimal AI is OFF.",
          },
          { status: 400 }
        );
      }
    } else if (autoSwitchOptimal && externalKeys.length > 0) {
      // Jika Built-in AI aktif dan Auto-Switch Optimal menyala, sistem siap memilih model paling optimal
      engineUsedLabel = "PELITA Built-in AI (Optimal Auto)";
    }

    const lower = message.toLowerCase();
    const todayIso = getTodayIso();
    const nowTimeHm = getCurrentTimeHm();
    const cards: AiStructuredCard[] = [];
    const savedDomains: string[] = [];

    // =========================================================================
    // 1. DETEKSI & SIMPAN OTOMATIS KE NUTRITION (MAKANAN / MINUMAN / FOTO)
    // =========================================================================
    const foodKeywords = [
      "nasi",
      "ayam",
      "chicken",
      "makan",
      "lunch",
      "breakfast",
      "dinner",
      "snack",
      "oat",
      "egg",
      "telur",
      "kopi",
      "coffee",
      "sate",
      "bakso",
      "mie",
      "rice",
      "salad",
      "protein",
      "kcal",
      "kalori",
    ];
    const isFoodIntent =
      foodKeywords.some((kw) => lower.includes(kw)) ||
      (hasAttachment && lower.includes("meal"));

    if (isFoodIntent) {
      let mealTime: "Breakfast" | "Lunch" | "Dinner" | "Snack" = "Lunch";
      if (lower.includes("breakfast") || lower.includes("pagi") || lower.includes("sarapan")) {
        mealTime = "Breakfast";
      } else if (lower.includes("dinner") || lower.includes("malam")) {
        mealTime = "Dinner";
      } else if (lower.includes("snack") || lower.includes("cemilan") || lower.includes("kopi")) {
        mealTime = "Snack";
      }

      let mealTitle = "Logged Meal via AI";
      let calories = 450;
      let proteinG = 24;
      let carbsG = 52;
      let fatG = 14;

      if (lower.includes("nasi goreng")) {
        mealTitle = "Nasi Goreng";
        calories = 450;
        proteinG = 18;
        carbsG = 58;
        fatG = 16;
      } else if (lower.includes("ayam") || lower.includes("chicken")) {
        mealTitle = "Grilled Chicken & Rice";
        calories = 520;
        proteinG = 42;
        carbsG = 54;
        fatG = 12;
      } else if (lower.includes("oat") || lower.includes("telur") || lower.includes("egg")) {
        mealTitle = "Oatmeal & Boiled Eggs";
        calories = 390;
        proteinG = 26;
        carbsG = 44;
        fatG = 11;
      } else if (message.length > 0) {
        mealTitle =
          message.replace(/rp\.?\s*[0-9.,]+/gi, "").trim().slice(0, 42) ||
          "Custom Meal";
      }

      const id = `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const logCode = `#AI-${Math.floor(100 + Math.random() * 900)}`;

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_nutrition_logs (
          id, log_code, date_iso, time_wib, meal_time, meal_title, items_summary,
          protein_g, fat_g, calories, fiber_g, sugar_g, sodium_mg, carbs_g,
          water_ml, photo_url, photo_caption
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13, $14,
          $15, $16, $17
        );`,
        id,
        logCode,
        todayIso,
        `${nowTimeHm} WIB`,
        mealTime,
        mealTitle,
        `${mealTitle} (${mealTime})`,
        proteinG,
        fatG,
        calories,
        5,
        8,
        480,
        carbsG,
        250,
        "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
        `Logged via ${engineUsedLabel}`
      );

      cards.push({
        domain: "nutrition",
        title: mealTitle,
        badge: "Estimate",
        subtitle: `${mealTime} · ${calories} kcal · ${proteinG}g Protein`,
      });
      savedDomains.push("Nutrition");
    }

    // =========================================================================
    // 2. DETEKSI & SIMPAN OTOMATIS KE FINANCE (JIKA ADA NOMINAL RUPIAH / STRUK)
    // =========================================================================
    const amountIdr =
      extractRupiahAmount(message) || (hasAttachment && !isFoodIntent ? 35000 : null);

    if (amountIdr && amountIdr > 0) {
      const financeData = await getAllFinanceData();
      let targetWallet = financeData.wallets[0];

      // Cari apakah user menyebut nama wallet tertentu di chat (misal "Cash", "BRI", dll.)
      for (const w of financeData.wallets) {
        if (
          lower.includes(w.name.toLowerCase()) ||
          lower.includes(w.kind.toLowerCase())
        ) {
          targetWallet = w;
          break;
        }
      }

      // Jika user belum punya wallet sama sekali, buatkan Cash Wallet otomatis agar chat tidak gagal
      if (!targetWallet) {
        const defaultWalletId = `w-${Date.now()}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO pelita_finance_wallets (id, kind, name, account_detail, balance_idr, icon_key)
           VALUES ($1, 'Cash', 'Cash Wallet', 'Auto-created by PELITA AI', 500000, 'Banknote');`,
          defaultWalletId
        );
        targetWallet = {
          id: defaultWalletId,
          kind: "Cash",
          name: "Cash Wallet",
          accountDetail: "Auto-created by PELITA AI",
          balanceIdr: 500000,
          iconKey: "Banknote",
          createdAt: new Date().toISOString(),
        };
      }

      const isIncome =
        lower.includes("income") ||
        lower.includes("gaji") ||
        lower.includes("salary") ||
        lower.includes("pemasukan") ||
        lower.includes("dividen");
      const txType = isIncome ? "Income" : "Expense";
      const category = isFoodIntent
        ? "Food & drinks"
        : isIncome
        ? "Work / Freelance"
        : "Shopping";
      const merchantTitle = isFoodIntent
        ? cards[0]?.title || "Meal Expense"
        : attachmentName
        ? `Receipt: ${attachmentName}`
        : message.slice(0, 36) || "AI Recorded Transaction";

      const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const txCode = `#TX-${Math.floor(100 + Math.random() * 900)}`;

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_finance_transactions (
          id, tx_code, date_iso, date_label, time_wib, type, merchant, subtext,
          category, wallet_id, wallet_kind, wallet_name, amount_idr,
          receipt_image_url, receipt_items
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NULL, '[]'::jsonb);`,
        txId,
        txCode,
        todayIso,
        formatDateLabel(todayIso),
        `${nowTimeHm} WIB`,
        txType,
        merchantTitle,
        `Logged via ${engineUsedLabel}`,
        category,
        targetWallet.id,
        targetWallet.kind,
        targetWallet.name,
        amountIdr
      );

      const nextBalance =
        txType === "Income"
          ? targetWallet.balanceIdr + amountIdr
          : Math.max(0, targetWallet.balanceIdr - amountIdr);

      await prisma.$executeRawUnsafe(
        `UPDATE pelita_finance_wallets SET balance_idr = $1 WHERE id = $2;`,
        nextBalance,
        targetWallet.id
      );

      cards.push({
        domain: "finance",
        title: `Rp ${new Intl.NumberFormat("id-ID").format(amountIdr)}`,
        badge: txType,
        subtitle: `${targetWallet.name} · ${category}`,
      });
      savedDomains.push("Finance");
    }

    // =========================================================================
    // 3. DETEKSI & SIMPAN OTOMATIS KE SCHEDULE (JIKA ADA KATA AGENDA / JAM)
    // =========================================================================
    const scheduleKeywords = [
      "jadwal",
      "schedule",
      "agenda",
      "meeting",
      "rapat",
      "deadline",
      "tugas",
      "remind",
      "ingatkan",
      "besok",
    ];
    const timeMatch = message.match(/\b([01]?[0-9]|2[0-3])[:.]([0-5][0-9])\b/);
    const isScheduleIntent =
      scheduleKeywords.some((kw) => lower.includes(kw)) ||
      (Boolean(timeMatch) && !isFoodIntent && !amountIdr);

    if (isScheduleIntent) {
      const extractedTime = timeMatch
        ? `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}`
        : "13:00";
      const priority =
        lower.includes("urgent") ||
        lower.includes("penting banget") ||
        lower.includes("deadline")
          ? "very_important"
          : "important";

      const cleanTitle =
        message
          .replace(/\b([01]?[0-9]|2[0-3])[:.]([0-5][0-9])\b/g, "")
          .replace(/jadwal|schedule|agenda|ingatkan|remind/gi, "")
          .trim()
          .slice(0, 48) || "New Scheduled Agenda";

      const agId = `ag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      await prisma.$executeRawUnsafe(
        `INSERT INTO pelita_schedule_agendas (
          id, title, description, date_iso, time_wib, priority, is_completed
        ) VALUES ($1, $2, $3, $4, $5, $6, FALSE);`,
        agId,
        cleanTitle,
        `Created via ${engineUsedLabel}`,
        todayIso,
        extractedTime,
        priority
      );

      cards.push({
        domain: "schedule",
        title: cleanTitle,
        badge: `${extractedTime} WIB`,
        subtitle: `${formatDateLabel(todayIso)} · ${
          priority === "very_important" ? "Very Important" : "Important"
        }`,
      });
      savedDomains.push("Schedule");
    }

    // Buat kalimat balasan yang natural
    const replyText =
      savedDomains.length > 0
        ? `Noted — saved to ${savedDomains.join(" and ")}.`
        : `Processed by ${engineUsedLabel}. You can tell me what you ate (e.g., "I had nasi goreng for lunch, Rp 25.000") or schedule an agenda (e.g., "Meeting team at 14:00") and I will log it automatically.`;

    return NextResponse.json(
      {
        reply: replyText,
        cards,
        engineUsed: engineUsedLabel,
        fallbackTriggered,
        timestamp: nowTimeHm,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/ai/chat] Error:", error);
    return NextResponse.json(
      { error: "Failed to process AI chat message." },
      { status: 500 }
    );
  }
}
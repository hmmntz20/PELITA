// src/app/(app)/schedule/page.tsx
"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
  Plus,
  Calendar as CalendarIcon,
  ListFilter,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Bell,
  Repeat,
  Tag,
  CheckCircle2,
  X,
  CalendarDays,
} from "lucide-react";

type PriorityLevel = "not_important" | "important" | "very_important";
type AgendaStatus = "Scheduled" | "In Progress" | "Completed";
type PeriodFilter = "today" | "week" | "month" | "all";

interface ScheduleAgenda {
  id: string;
  title: string;
  description: string;
  /** Format YYYY-MM-DD */
  date: string;
  startTime: string;
  endTime?: string;
  priority: PriorityLevel;
  category: string;
  status: AgendaStatus;
  reminder: string;
  recurrence?: string;
}

// Identitas warna HANYA pada dot (menggunakan warna dominan gelap)
const PRIORITY_CONFIG: Record<
  PriorityLevel,
  {
    label: string;
    dotClass: string;
  }
> = {
  not_important: {
    label: "Not Important",
    dotClass: "bg-sky-800 dark:bg-sky-400",
  },
  important: {
    label: "Important",
    dotClass: "bg-amber-700 dark:bg-amber-500",
  },
  very_important: {
    label: "Very Important",
    dotClass: "bg-rose-800 dark:bg-rose-500",
  },
};

// Tanggal acuan saat ini: 31 Oktober 2026
const TODAY_ANCHOR_STR = "2026-10-31";
const TODAY_YEAR = 2026;
const TODAY_MONTH = 9; // 0-indexed (9 = October)
const TODAY_DAY = 31;

const SAMPLE_AGENDAS: ScheduleAgenda[] = [
  {
    id: "ag-1",
    title: "Morning Mobility & Stretching",
    description:
      "Light 20-minute stretching routine before starting daily tasks.",
    date: "2026-10-12",
    startTime: "07:30",
    endTime: "07:50",
    priority: "not_important",
    category: "Health",
    status: "Completed",
    reminder: "30 mins before",
  },
  {
    id: "ag-2",
    title: "Team Project Sync",
    description:
      "Weekly alignment on PELITA Sprint 3 deliverables and database schema.",
    date: "2026-10-14",
    startTime: "13:00",
    endTime: "14:00",
    priority: "important",
    category: "Work",
    status: "Completed",
    reminder: "1 hour before",
    recurrence: "Weekly on Wednesdays",
  },
  {
    id: "ag-3",
    title: "Night Hackathon Session",
    description:
      "Cross-midnight coding sprint for OCR receipt parser & Zod validation.",
    date: "2026-10-16",
    startTime: "22:00",
    endTime: "01:30 (+1d)",
    priority: "very_important",
    category: "Engineering",
    status: "Completed",
    reminder: "1 hour before",
  },
  {
    id: "ag-4",
    title: "Personal Finance & Wallet Audit",
    description:
      "Reconcile Cash Wallet and Bank BCA balances for October.",
    date: "2026-10-24",
    startTime: "19:30",
    endTime: "20:15",
    priority: "important",
    category: "Finance",
    status: "Completed",
    reminder: "1 hour before",
  },
  // === 2 AGENDA BERBEDA PADA TANGGAL 31 OKTOBER 2026 ===
  {
    id: "ag-5",
    title: "Sprint 3 Architecture & UI Review",
    description:
      "Review Schedule, Finance, and Nutrition monochrome light/dark theme implementation.",
    date: "2026-10-31",
    startTime: "13:30",
    endTime: "15:00",
    priority: "important",
    category: "Engineering",
    status: "In Progress",
    reminder: "1 hour before (Default)",
    recurrence: "Weekly on Saturdays",
  },
  {
    id: "ag-6",
    title: "IMPAL Final Report Submission",
    description:
      "Submit complete DPPL, SKPL, and DUPL documentation package before midnight deadline.",
    date: "2026-10-31",
    startTime: "23:59",
    priority: "very_important",
    category: "Academic",
    status: "Scheduled",
    reminder: "2 hours before",
  },
  // === AGENDA UNTUK PERIODE 1 MINGGU & 1 BULAN KE DEPAN (NOVEMBER 2026) ===
  {
    id: "ag-7",
    title: "Grocery Restock & Meal Prep",
    description:
      "Buy chicken breast, brown rice, and vegetables for weekly nutrition target.",
    date: "2026-11-02",
    startTime: "09:00",
    endTime: "10:30",
    priority: "not_important",
    category: "Nutrition",
    status: "Scheduled",
    reminder: "1 hour before",
    recurrence: "Weekly on Mondays",
  },
  {
    id: "ag-8",
    title: "Routine Dental & Health Checkup",
    description:
      "6-month dental cleaning and general consultation at Klinik Medika.",
    date: "2026-11-05",
    startTime: "16:00",
    endTime: "17:00",
    priority: "important",
    category: "Health",
    status: "Scheduled",
    reminder: "1 hour before",
  },
  {
    id: "ag-9",
    title: "Home Server Tailscale & Docker Maintenance",
    description:
      "Update Ubuntu 24.04 packages, verify pg-boss worker queue, and check PostgreSQL volume.",
    date: "2026-11-14",
    startTime: "20:00",
    endTime: "21:30",
    priority: "very_important",
    category: "System",
    status: "Scheduled",
    reminder: "1 hour before",
    recurrence: "Monthly on the 14th",
  },
  {
    id: "ag-10",
    title: "Monthly Book Club & Coffee",
    description:
      "Casual discussion on software craftsmanship and personal productivity.",
    date: "2026-11-22",
    startTime: "15:00",
    endTime: "16:30",
    priority: "not_important",
    category: "Personal",
    status: "Scheduled",
    reminder: "30 mins before",
  },
];

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function SchedulePage() {
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");

  // State Kalender Dinamis (Default: Oktober 2026)
  const [currentYear, setCurrentYear] = useState<number>(TODAY_YEAR);
  const [currentMonth, setCurrentMonth] = useState<number>(TODAY_MONTH);

  // State Quick Month & Year Picker Popover
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(TODAY_YEAR);
  const pickerRef = useRef<HTMLDivElement>(null);

  // State Filter Prioritas & Periode Waktu (List View)
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | "all">(
    "all"
  );
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("week");

  // State Modal Popup Detail Tanggal (Hanya terbuka bila tanggal memiliki dot agenda)
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  // Tutup popover pemilih bulan/tahun saat klik di luar
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(e.target as Node)
      ) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Tutup modal detail agenda saat menekan Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedDateKey(null);
        setPickerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Filter agenda berdasarkan Priority
  const baseFilteredAgendas = useMemo(() => {
    return SAMPLE_AGENDAS.filter((item) => {
      return priorityFilter === "all" || item.priority === priorityFilter;
    });
  }, [priorityFilter]);

  // Peta agenda per tanggal (YYYY-MM-DD)
  const agendasByDateMap = useMemo(() => {
    const map: Record<string, ScheduleAgenda[]> = {};
    for (const ag of baseFilteredAgendas) {
      if (!map[ag.date]) map[ag.date] = [];
      map[ag.date].push(ag);
    }
    return map;
  }, [baseFilteredAgendas]);

  // Filter dan pengelompokan agenda untuk List View berdasarkan periode waktu
  const groupedListAgendas = useMemo(() => {
    const anchor = new Date(`${TODAY_ANCHOR_STR}T00:00:00`);
    const next7 = new Date(anchor);
    next7.setDate(anchor.getDate() + 7);
    const next30 = new Date(anchor);
    next30.setDate(anchor.getDate() + 30);

    const filtered = baseFilteredAgendas
      .filter((item) => {
        const itemDate = new Date(`${item.date}T00:00:00`);
        if (periodFilter === "today") {
          return item.date === TODAY_ANCHOR_STR;
        }
        if (periodFilter === "week") {
          return itemDate >= anchor && itemDate <= next7;
        }
        if (periodFilter === "month") {
          return itemDate >= anchor && itemDate <= next30;
        }
        return true;
      })
      .sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      );

    const groups: Array<{ dateKey: string; items: ScheduleAgenda[] }> = [];
    for (const item of filtered) {
      const lastGroup = groups[groups.length - 1];
      if (!lastGroup || lastGroup.dateKey !== item.date) {
        groups.push({ dateKey: item.date, items: [item] });
      } else {
        lastGroup.items.push(item);
      }
    }
    return groups;
  }, [baseFilteredAgendas, periodFilter]);

  // Perhitungan Grid Kalender Bulanan (Senin = Kolom 0, Minggu = Kolom 6)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
    const totalDaysInMonth = new Date(
      currentYear,
      currentMonth + 1,
      0
    ).getDate();

    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const totalCells = Math.ceil((startOffset + totalDaysInMonth) / 7) * 7;

    const cells: Array<{
      dayNumber: number | null;
      dateKey: string | null;
      agendas: ScheduleAgenda[];
      isToday: boolean;
    }> = [];

    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startOffset + 1;
      if (dayNum < 1 || dayNum > totalDaysInMonth) {
        cells.push({
          dayNumber: null,
          dateKey: null,
          agendas: [],
          isToday: false,
        });
      } else {
        const key = formatDateKey(currentYear, currentMonth, dayNum);
        cells.push({
          dayNumber: dayNum,
          dateKey: key,
          agendas: agendasByDateMap[key] || [],
          isToday: key === TODAY_ANCHOR_STR,
        });
      }
    }
    return cells;
  }, [currentYear, currentMonth, agendasByDateMap]);

  function handlePrevMonth() {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  }

  // Label di kiri atas kalender: secara default menampilkan "31 October 2026"
  const isViewingCurrentMonth =
    currentYear === TODAY_YEAR && currentMonth === TODAY_MONTH;
  const headerDateLabel = isViewingCurrentMonth
    ? `${TODAY_DAY} ${MONTH_NAMES[TODAY_MONTH]} ${TODAY_YEAR}`
    : `${MONTH_NAMES[currentMonth]} ${currentYear}`;

  const selectedDateAgendas = selectedDateKey
    ? agendasByDateMap[selectedDateKey] || []
    : [];

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-6 text-[var(--text-primary)]">
      {/* =====================================================================
          1. PAGE HEADER & PRIMARY CTA
         ===================================================================== */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[0.65rem] tracking-[0.18em] uppercase text-[var(--text-muted)] font-semibold mb-1">
            MAKE TIME FOR WHAT MATTERS
          </p>
          <h1 className="text-[1.85rem] sm:text-[2rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
            Schedule &amp; Agendas
          </h1>
          <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
            Your plans, priorities, and a little breathing room.
          </p>
        </div>

        <button
          type="button"
          className="flex items-center gap-2 bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xs active:translate-y-px transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Agenda</span>
        </button>
      </div>

      {/* =====================================================================
          2. CONTROLS ROW: VIEW SWITCHER & PRIORITY FILTER ONLY
         ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* View Mode Switcher */}
        <div className="inline-flex items-center bg-[var(--surface)] border border-[var(--border-surface)] rounded-xl p-1 text-xs font-medium text-[var(--text-secondary)] shadow-2xs">
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
              viewMode === "calendar"
                ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] font-semibold shadow-2xs"
                : "hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Calendar View</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
              viewMode === "list"
                ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] font-semibold shadow-2xs"
                : "hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]"
            }`}
          >
            <ListFilter className="w-3.5 h-3.5" />
            <span>List View</span>
          </button>
        </div>

        {/* Priority Filter Dropdown (Status dropdown removed) */}
        <div className="relative">
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as PriorityLevel | "all")
            }
            className="appearance-none bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] pl-3.5 pr-8 py-2 rounded-xl text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] transition cursor-pointer shadow-2xs"
          >
            <option value="all">All priorities</option>
            <option value="not_important">Not Important</option>
            <option value="important">Important</option>
            <option value="very_important">Very Important</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* =====================================================================
          3. MAIN SCHEDULE CONTAINER
         ===================================================================== */}
      <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 sm:p-6 shadow-2xs transition-colors duration-200">
        {viewMode === "calendar" ? (
          <>
            {/* Calendar Header: Unified Date/Quick Selector on Left, Prev/Next Only on Right */}
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-surface)]">
              {/* Left: Unified "31 October 2026" Quick Year & Month Selector */}
              <div ref={pickerRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setPickerYear(currentYear);
                    setPickerOpen((prev) => !prev);
                  }}
                  className="group inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] transition cursor-pointer"
                  title="Click to select month and year"
                >
                  <CalendarIcon className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition" />
                  <span className="text-sm sm:text-base font-bold text-[var(--text-primary)] tracking-tight">
                    {headerDateLabel}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-150 ${
                      pickerOpen ? "rotate-180 text-[var(--text-primary)]" : ""
                    }`}
                  />
                </button>

                {/* Popover Quick Month & Year Selector */}
                {pickerOpen && (
                  <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-3.5 shadow-xl z-40 animate-in fade-in zoom-in-95 duration-150 select-none">
                    {/* Year Switcher inside Popover */}
                    <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[var(--border-surface)]">
                      <button
                        type="button"
                        onClick={() => setPickerYear((y) => y - 1)}
                        className="p-1 rounded-lg hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                        {pickerYear}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickerYear((y) => y + 1)}
                        className="p-1 rounded-lg hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* 12 Months Grid */}
                    <div className="grid grid-cols-3 gap-1.5">
                      {MONTH_SHORT.map((mName, idx) => {
                        const isSelected =
                          pickerYear === currentYear && idx === currentMonth;
                        return (
                          <button
                            key={mName}
                            type="button"
                            onClick={() => {
                              setCurrentYear(pickerYear);
                              setCurrentMonth(idx);
                              setPickerOpen(false);
                            }}
                            className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                              isSelected
                                ? "bg-[var(--action-primary)] text-[var(--action-primary-text)]"
                                : "text-[var(--text-secondary)] hover:bg-[var(--bg-supporting)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {mName}
                          </button>
                        );
                      })}
                    </div>

                    {/* Reset to Current Date (31 October 2026) */}
                    {!isViewingCurrentMonth && (
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentYear(TODAY_YEAR);
                          setCurrentMonth(TODAY_MONTH);
                          setPickerOpen(false);
                        }}
                        className="mt-3 w-full py-1.5 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.7rem] font-semibold text-[var(--text-primary)] hover:border-[var(--border-input)] transition cursor-pointer"
                      >
                        Reset to 31 October 2026
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Only Left & Right Switch Buttons */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="h-9 w-9 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer"
                  title="Previous Month"
                  aria-label="Previous Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="h-9 w-9 rounded-xl border border-[var(--border-surface)] bg-[var(--surface)] hover:bg-[var(--bg-supporting)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer"
                  title="Next Month"
                  aria-label="Next Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 text-center py-2.5 text-[0.7rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-surface)]">
              <div>Mon</div>
              <div>Tue</div>
              <div>Wed</div>
              <div>Thu</div>
              <div>Fri</div>
              <div>Sat</div>
              <div>Sun</div>
            </div>

            {/* Calendar Grid (Dots Only for Agendas) */}
            <div className="grid grid-cols-7 border-l border-t border-[var(--border-surface)] rounded-b-xl overflow-hidden">
              {calendarCells.map((cell, index) => {
                if (cell.dayNumber === null || !cell.dateKey) {
                  return (
                    <div
                      key={`empty-${index}`}
                      className="h-24 border-r border-b border-[var(--border-surface)] bg-[var(--bg-supporting)]/30"
                    />
                  );
                }

                const hasAgendas = cell.agendas.length > 0;

                return (
                  <div
                    key={cell.dateKey}
                    onClick={() => {
                      if (hasAgendas && cell.dateKey) {
                        setSelectedDateKey(cell.dateKey);
                      }
                    }}
                    role={hasAgendas ? "button" : undefined}
                    tabIndex={hasAgendas ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (
                        hasAgendas &&
                        cell.dateKey &&
                        (e.key === "Enter" || e.key === " ")
                      ) {
                        e.preventDefault();
                        setSelectedDateKey(cell.dateKey);
                      }
                    }}
                    className={`h-24 p-2.5 border-r border-b border-[var(--border-surface)] flex flex-col justify-between transition-colors select-none ${
                      hasAgendas
                        ? "cursor-pointer hover:bg-[var(--bg-supporting)]/80 group"
                        : "cursor-default"
                    } ${
                      cell.isToday
                        ? "bg-[var(--bg-supporting)]/50"
                        : "bg-[var(--surface)]"
                    }`}
                  >
                    {/* Top: Date Number Only (No item count text) */}
                    <div className="flex items-start justify-between">
                      <span
                        className={`w-6 h-6 rounded-full text-xs flex items-center justify-center font-semibold transition-transform ${
                          cell.isToday
                            ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] font-bold shadow-2xs"
                            : hasAgendas
                            ? "text-[var(--text-primary)] group-hover:scale-105 font-bold"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                    </div>

                    {/* Bottom: Only Priority Dots (No text descriptions) */}
                    {hasAgendas && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {cell.agendas.map((ag) => (
                          <span
                            key={ag.id}
                            className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform group-hover:scale-110 ${
                              PRIORITY_CONFIG[ag.priority].dotClass
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* ===================================================================
             CLEAN MONOCHROME LIST VIEW (GROUPED BY DATE, COLOR ONLY ON DOT)
             =================================================================== */
          <div className="flex flex-col gap-5">
            {/* Period Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-surface)]">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[var(--text-muted)]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Period Filter
                </span>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 bg-[var(--bg-supporting)] border border-[var(--border-surface)] rounded-xl p-1">
                {(
                  [
                    { key: "today", label: "Today" },
                    { key: "week", label: "Next 7 Days" },
                    { key: "month", label: "Next 30 Days" },
                    { key: "all", label: "All Dates" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPeriodFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      periodFilter === tab.key
                        ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-2xs border border-[var(--border-surface)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grouped Agenda List */}
            {groupedListAgendas.length > 0 ? (
              <div className="flex flex-col gap-6">
                {groupedListAgendas.map((group) => {
                  const isTodayGroup = group.dateKey === TODAY_ANCHOR_STR;

                  return (
                    <div key={group.dateKey} className="flex flex-col gap-2.5">
                      {/* Date Group Subheader */}
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[var(--text-primary)] tracking-tight">
                            {formatReadableDate(group.dateKey)}
                          </span>
                          {isTodayGroup && (
                            <span className="text-[0.6rem] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--action-primary)] text-[var(--action-primary-text)]">
                              Today
                            </span>
                          )}
                        </div>
                        <span className="text-[0.68rem] font-medium text-[var(--text-muted)]">
                          {group.items.length}{" "}
                          {group.items.length > 1 ? "agendas" : "agenda"}
                        </span>
                      </div>

                      {/* Monochrome Agenda Rows */}
                      <div className="flex flex-col gap-2">
                        {group.items.map((item) => {
                          const pConfig = PRIORITY_CONFIG[item.priority];

                          return (
                            <div
                              key={item.id}
                              onClick={() => setSelectedDateKey(item.date)}
                              className="group rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/35 hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all cursor-pointer"
                            >
                              {/* Left: Time Column + Title & Metadata */}
                              <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                                {/* Fixed-width Time Column */}
                                <div className="w-[88px] shrink-0 pr-3 border-r border-[var(--border-surface)]">
                                  <p className="text-sm font-black text-[var(--text-primary)] leading-none tabular-nums">
                                    {item.startTime}
                                  </p>
                                  <p className="text-[0.62rem] font-semibold text-[var(--text-muted)] mt-1 tabular-nums">
                                    {item.endTime
                                      ? `→ ${item.endTime}`
                                      : "WIB"}
                                  </p>
                                </div>

                                {/* Title, Description & Subtle Tags */}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <h3 className="text-[0.88rem] font-bold text-[var(--text-primary)] truncate">
                                      {item.title}
                                    </h3>
                                  </div>
                                  <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                                    {item.description}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[0.66rem] text-[var(--text-muted)]">
                                    <span className="inline-flex items-center gap-1">
                                      <Tag className="w-2.5 h-2.5" />
                                      {item.category}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <Bell className="w-2.5 h-2.5" />
                                      {item.reminder}
                                    </span>
                                    {item.recurrence && (
                                      <span className="inline-flex items-center gap-1">
                                        <Repeat className="w-2.5 h-2.5" />
                                        {item.recurrence}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Right: Monochrome Priority Badge (Colored Dot Only) & Status */}
                              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-surface)] text-[0.68rem] font-semibold text-[var(--text-primary)]">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${pConfig.dotClass}`}
                                  />
                                  {pConfig.label}
                                </span>

                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-surface)] text-[0.68rem] font-medium text-[var(--text-secondary)]">
                                  {item.status === "Completed" ? (
                                    <CheckCircle2 className="w-3 h-3 text-[var(--text-primary)]" />
                                  ) : (
                                    <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                                  )}
                                  <span>{item.status}</span>
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center rounded-2xl border border-dashed border-[var(--border-surface)] bg-[var(--bg-supporting)]/30">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  No agendas scheduled for this period
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Switch the period filter above or create a new agenda.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            4. FOOTER LEGEND BAR (MONOCHROME PILLS WITH DARK-DOMINANT DOTS)
           =================================================================== */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-4 border-t border-[var(--border-surface)] text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            {(
              ["not_important", "important", "very_important"] as PriorityLevel[]
            ).map((level) => {
              const cfg = PRIORITY_CONFIG[level];
              return (
                <span
                  key={level}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.68rem] font-medium text-[var(--text-primary)]"
                >
                  <span className={`w-2 h-2 rounded-full ${cfg.dotClass}`} />
                  {cfg.label}
                </span>
              );
            })}
          </div>

          <span className="text-[0.68rem] text-[var(--text-muted)]">
            All times in Asia/Jakarta (WIB)
          </span>
        </div>
      </div>

      {/* =====================================================================
          5. POPUP MODAL DETAIL AGENDA (MONOCHROME + COLORED DOT ONLY)
         ===================================================================== */}
      {selectedDateKey && selectedDateAgendas.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="agenda-modal-title"
          onClick={() => setSelectedDateKey(null)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-150"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-surface)]">
              <div>
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  SCHEDULE DETAILS · {selectedDateAgendas.length}{" "}
                  {selectedDateAgendas.length > 1 ? "AGENDAS" : "AGENDA"}
                </p>
                <h3
                  id="agenda-modal-title"
                  className="text-lg font-bold text-[var(--text-primary)] mt-0.5"
                >
                  {formatReadableDate(selectedDateKey)}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* List of Agendas on That Date */}
            <div className="flex flex-col gap-3 max-h-[60vh] overflow-y-auto pr-1">
              {selectedDateAgendas.map((ag) => {
                const cfg = PRIORITY_CONFIG[ag.priority];
                return (
                  <div
                    key={ag.id}
                    className="rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/50 p-4 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[0.65rem] font-semibold border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)]">
                        <span
                          className={`w-2 h-2 rounded-full ${cfg.dotClass}`}
                        />
                        {cfg.label}
                      </span>

                      <span className="text-xs font-bold text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-surface)] px-2.5 py-1 rounded-lg tabular-nums">
                        {ag.startTime}
                        {ag.endTime ? ` – ${ag.endTime}` : ""} WIB
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-[var(--text-primary)]">
                        {ag.title}
                      </h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {ag.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-surface)] text-[0.7rem] text-[var(--text-muted)]">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          {ag.category}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Bell className="w-3 h-3" />
                          {ag.reminder}
                        </span>
                      </div>

                      <span className="font-semibold text-[var(--text-primary)]">
                        {ag.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-surface)]">
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                className="px-4 py-2 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
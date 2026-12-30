// src/app/(app)/schedule/page.tsx
"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Plus,
  Calendar as CalendarIcon,
  ListFilter,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCircle2,
  AlertCircle,
  X,
  CalendarDays,
  Trash2,
} from "lucide-react";
import { ApiError, scheduleApi } from "@/lib/api";

type PriorityLevel = "not_important" | "important" | "very_important";
type PeriodFilter = "overdue" | "week" | "month" | "all";

interface ScheduleAgenda {
  id: string;
  title: string;
  description: string;
  /** Format YYYY-MM-DD */
  date: string;
  /** Waktu pasti HH:mm (contoh: "13:00") */
  time: string;
  priority: PriorityLevel;
  isCompleted: boolean;
}

// Identitas warna HANYA pada dot untuk agenda yang belum selesai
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

// Warna dot abu-abu untuk agenda yang sudah ditandai selesai (Completed) pada Calendar View
const COMPLETED_DOT_CLASS = "bg-zinc-400 dark:bg-zinc-500";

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

function getTodayIsoString(): string {
  const now = new Date();
  return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

function getCurrentTimeHm(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Mengecek apakah suatu agenda sudah melewati batas waktu (Overdue) dan belum selesai
function checkIsAgendaOverdue(
  agenda: ScheduleAgenda,
  nowDateIso: string,
  nowTimeHm: string
): boolean {
  if (agenda.isCompleted) return false;
  if (agenda.date < nowDateIso) return true;
  if (agenda.date === nowDateIso && agenda.time < nowTimeHm) return true;
  return false;
}

export default function SchedulePage() {
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");

  // Waktu saat ini (Real-time WIB)
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIsoString());
  const [nowTimeHm, setNowTimeHm] = useState<string>(() => getCurrentTimeHm());

  const todayParts = useMemo(() => {
    const [y, m, d] = todayIso.split("-").map(Number);
    return {
      year: y || 2026,
      monthIndex: (m || 1) - 1,
      day: d || 1,
    };
  }, [todayIso]);

  // State Kalender Dinamis
  const [currentYear, setCurrentYear] = useState<number>(todayParts.year);
  const [currentMonth, setCurrentMonth] = useState<number>(
    todayParts.monthIndex
  );

  // Data Agenda dari Database PostgreSQL
  const [agendas, setAgendas] = useState<ScheduleAgenda[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // State Quick Month & Year Picker Popover
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(todayParts.year);
  const pickerRef = useRef<HTMLDivElement>(null);

  // State Filter Prioritas & Periode Waktu (List View)
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | "all">(
    "all"
  );
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("week");

  // State Modal Popup Detail Tanggal (Terbuka saat klik tanggal ber-dot di Calendar View)
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  // State Modal Popup Buat New Agenda Manual
  const [showNewAgendaModal, setShowNewAgendaModal] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>("");
  const [newDescription, setNewDescription] = useState<string>("");
  const [newDate, setNewDate] = useState<string>(() => getTodayIsoString());
  const [newTime, setNewTime] = useState<string>("13:00");
  const [newPriority, setNewPriority] = useState<PriorityLevel>("important");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingNew, setIsSubmittingNew] = useState<boolean>(false);

  // Perbarui jam setiap 30 detik agar deteksi Overdue selalu akurat
  useEffect(() => {
    const interval = setInterval(() => {
      setTodayIso(getTodayIsoString());
      setNowTimeHm(getCurrentTimeHm());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // Ambil daftar agenda dari Backend API
  const fetchAgendas = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingData(true);
    try {
      const data = await scheduleApi.list<ScheduleAgenda>();
      if (Array.isArray(data.agendas)) {
        setAgendas(data.agendas);
      }
    } catch (err) {
      console.error("Failed to fetch schedule agendas:", err);
    } finally {
      if (!silent) setIsLoadingData(false);
    }
  }, []);

  // REALTIME LISTENER: Langsung perbarui kalender & list agenda saat AI mencatat jadwal
  useEffect(() => {
    const handleRealtimeScheduleUpdate = () => {
      setTodayIso(getTodayIsoString());
      setNowTimeHm(getCurrentTimeHm());
      fetchAgendas(true);
    };

    window.addEventListener(
      "pelita-schedule-updated",
      handleRealtimeScheduleUpdate
    );
    window.addEventListener(
      "pelita-data-updated",
      handleRealtimeScheduleUpdate
    );
    window.addEventListener("storage", handleRealtimeScheduleUpdate);

    return () => {
      window.removeEventListener(
        "pelita-schedule-updated",
        handleRealtimeScheduleUpdate
      );
      window.removeEventListener(
        "pelita-data-updated",
        handleRealtimeScheduleUpdate
      );
      window.removeEventListener("storage", handleRealtimeScheduleUpdate);
    };
  }, [fetchAgendas]);

  useEffect(() => {
    fetchAgendas(false);
  }, [fetchAgendas]);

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

  // Tutup modal saat menekan Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedDateKey(null);
        setShowNewAgendaModal(false);
        setPickerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Handler: Buat Agenda Baru secara Manual
  function openNewAgendaPopup() {
    setNewTitle("");
    setNewDescription("");
    setNewDate(todayIso);
    setNewTime("13:00");
    setNewPriority("important");
    setFormError(null);
    setShowNewAgendaModal(true);
  }

  async function handleCreateAgendaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!newTitle.trim()) {
      setFormError("Please enter an agenda title.");
      return;
    }
    if (!newDate || !newTime) {
      setFormError("Please select both a deadline date and exact time.");
      return;
    }

    setIsSubmittingNew(true);
    try {
      const data = await scheduleApi.create<ScheduleAgenda>({
        title: newTitle.trim(),
        description: newDescription.trim(),
        date: newDate,
        time: newTime,
        priority: newPriority,
      });

      if (Array.isArray(data.agendas)) {
        setAgendas(data.agendas);
      }
      setShowNewAgendaModal(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message || "Failed to create agenda.");
      } else {
        console.error("Error creating agenda:", err);
        setFormError("Network error while saving agenda.");
      }
    } finally {
      setIsSubmittingNew(false);
    }
  }

  // Handler: Tandai Agenda Selesai / Belum Selesai (Tetap di Database)
  async function handleToggleComplete(
    agenda: ScheduleAgenda,
    e?: React.MouseEvent
  ) {
    if (e) e.stopPropagation();
    setUpdatingId(agenda.id);
    try {
      const data = await scheduleApi.update<ScheduleAgenda>({
        id: agenda.id,
        isCompleted: !agenda.isCompleted,
      });
      if (Array.isArray(data.agendas)) {
        setAgendas(data.agendas);
      }
    } catch (err) {
      console.error("Failed to update completion state:", err);
    } finally {
      setUpdatingId(null);
    }
  }

  // Handler: Hapus Agenda dari Database (di dalam Modal Detail)
  async function handleDeleteAgenda(agendaId: string) {
    setUpdatingId(agendaId);
    try {
      const data = await scheduleApi.remove<ScheduleAgenda>(agendaId);
      if (Array.isArray(data.agendas)) {
        setAgendas(data.agendas);
      }
    } catch (err) {
      console.error("Failed to delete agenda:", err);
    } finally {
      setUpdatingId(null);
    }
  }

  // Filter agenda berdasarkan Priority
  const baseFilteredAgendas = useMemo(() => {
    return agendas.filter((item) => {
      return priorityFilter === "all" || item.priority === priorityFilter;
    });
  }, [agendas, priorityFilter]);

  // Peta agenda per tanggal (YYYY-MM-DD) untuk Calendar View
  // (Menyertakan yang sudah selesai maupun belum selesai; yang selesai dot-nya abu-abu)
  const agendasByDateMap = useMemo(() => {
    const map: Record<string, ScheduleAgenda[]> = {};
    for (const ag of baseFilteredAgendas) {
      if (!map[ag.date]) map[ag.date] = [];
      map[ag.date].push(ag);
    }
    return map;
  }, [baseFilteredAgendas]);

  // Hitung total agenda Overdue (belum selesai & melewati deadline) untuk badge tab
  const overdueCount = useMemo(() => {
    return baseFilteredAgendas.filter((item) =>
      checkIsAgendaOverdue(item, todayIso, nowTimeHm)
    ).length;
  }, [baseFilteredAgendas, todayIso, nowTimeHm]);

  // Filter dan pengelompokan agenda untuk List View:
  // - Agenda yang ditandai selesai (isCompleted === true) MENGHILANG dari List View
  // - Tab "overdue": hanya menampilkan yang belum selesai & sudah lewat deadline
  // - Tab "week": menampilkan agenda aktif dari hari ini s.d. 7 hari ke depan
  // - Tab "month": menampilkan agenda aktif dari hari ini s.d. 30 hari ke depan
  // - Tab "all": menampilkan SEMUA agenda yang belum selesai (termasuk yang Overdue)
  const groupedListAgendas = useMemo(() => {
    const anchor = new Date(`${todayIso}T00:00:00`);
    const next7 = new Date(anchor);
    next7.setDate(anchor.getDate() + 7);
    const next30 = new Date(anchor);
    next30.setDate(anchor.getDate() + 30);

    const activeUncompleted = baseFilteredAgendas.filter(
      (item) => !item.isCompleted
    );

    const filtered = activeUncompleted
      .filter((item) => {
        const isOverdue = checkIsAgendaOverdue(item, todayIso, nowTimeHm);
        const itemDate = new Date(`${item.date}T00:00:00`);

        if (periodFilter === "overdue") {
          return isOverdue;
        }
        if (periodFilter === "week") {
          return !isOverdue && itemDate >= anchor && itemDate <= next7;
        }
        if (periodFilter === "month") {
          return !isOverdue && itemDate >= anchor && itemDate <= next30;
        }
        // "all" (All Dates): tampilkan semua yang belum selesai termasuk yang Overdue
        return true;
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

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
  }, [baseFilteredAgendas, periodFilter, todayIso, nowTimeHm]);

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
          isToday: key === todayIso,
        });
      }
    }
    return cells;
  }, [currentYear, currentMonth, agendasByDateMap, todayIso]);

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

  const isViewingCurrentMonth =
    currentYear === todayParts.year && currentMonth === todayParts.monthIndex;
  const headerDateLabel = isViewingCurrentMonth
    ? `${todayParts.day} ${MONTH_NAMES[todayParts.monthIndex]} ${todayParts.year}`
    : `${MONTH_NAMES[currentMonth]} ${currentYear}`;

  const selectedDateAgendas = selectedDateKey
    ? agendasByDateMap[selectedDateKey] || []
    : [];

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-6 text-[var(--text-primary)]">
      {/* =====================================================================
          1. PAGE HEADER & PRIMARY CTA (+ NEW AGENDA)
         ===================================================================== */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[1.85rem] sm:text-[2rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
            Schedule &amp; Agendas
          </h1>
          <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
            Your plans, priorities, and a little breathing room.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewAgendaPopup}
          className="flex items-center gap-2 bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xs active:translate-y-px transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Agenda</span>
        </button>
      </div>

      {/* =====================================================================
          2. CONTROLS ROW: VIEW SWITCHER & PRIORITY FILTER
         ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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
            {overdueCount > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[0.62rem] font-bold ${
                  viewMode === "list"
                    ? "bg-[var(--action-primary-text)] text-[var(--action-primary)]"
                    : "bg-[var(--bg-supporting)] text-[var(--text-primary)] border border-[var(--border-surface)]"
                }`}
              >
                {overdueCount}
              </span>
            )}
          </button>
        </div>

        {/* Priority Filter Dropdown */}
        <div className="relative">
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as PriorityLevel | "all")
            }
            className="h-10 md:h-auto appearance-none bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] pl-3.5 pr-8 md:py-2 rounded-xl text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] transition cursor-pointer shadow-2xs"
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
        {isLoadingData ? (
          <div className="flex flex-col gap-5 animate-pulse">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-surface)]">
              <div className="h-8 w-40 rounded-xl bg-[var(--bg-supporting)]" />
              <div className="flex items-center gap-2">
                <div className="h-8 w-16 rounded-xl bg-[var(--bg-supporting)]" />
                <div className="h-8 w-8 rounded-xl bg-[var(--bg-supporting)]" />
                <div className="h-8 w-8 rounded-xl bg-[var(--bg-supporting)]" />
              </div>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 7 }).map((_, i) => (
                <div
                  key={`head-${i}`}
                  className="h-4 rounded-full bg-[var(--progress-track)] mx-auto w-10"
                />
              ))}
              {Array.from({ length: 28 }).map((_, i) => (
                <div
                  key={`cell-${i}`}
                  className="h-16 sm:h-20 rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/60 p-2"
                >
                  <div className="h-3 w-5 rounded-full bg-[var(--progress-track)]" />
                </div>
              ))}
            </div>
          </div>
        ) : viewMode === "calendar" ? (
          <>
            {/* Calendar Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-surface)]">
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

                {pickerOpen && (
                  <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] p-3.5 shadow-xl z-40 animate-in fade-in zoom-in-95 duration-150 select-none">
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

                    {!isViewingCurrentMonth && (
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentYear(todayParts.year);
                          setCurrentMonth(todayParts.monthIndex);
                          setPickerOpen(false);
                        }}
                        className="mt-3 w-full py-1.5 rounded-lg border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.7rem] font-semibold text-[var(--text-primary)] hover:border-[var(--border-input)] transition cursor-pointer"
                      >
                        Reset to Today
                      </button>
                    )}
                  </div>
                )}
              </div>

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

            {/* Calendar Grid (Dots Only: Colored if active, Gray if Completed, Still Clickable) */}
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

                    {/* Baris Dot: Jika sudah selesai (isCompleted) warnanya Abu-abu, jika belum sesuai Priority */}
                    {hasAgendas && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {cell.agendas.map((ag) => (
                          <span
                            key={ag.id}
                            className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform group-hover:scale-110 ${
                              ag.isCompleted
                                ? COMPLETED_DOT_CLASS
                                : PRIORITY_CONFIG[ag.priority].dotClass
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
             CLEAN MONOCHROME LIST VIEW
             - Hanya menampilkan agenda yang belum selesai (!isCompleted)
             - Tab pertama diganti dari "Today" menjadi "Overdue"
             - Tab "All Dates" juga memperlihatkan agenda yang Overdue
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

              <div className="inline-flex flex-wrap items-center gap-1 bg-[var(--bg-supporting)] border border-[var(--border-surface)] rounded-xl p-1 max-w-full">
                {(
                  [
                    {
                      key: "overdue",
                      label:
                        overdueCount > 0
                          ? `Overdue (${overdueCount})`
                          : "Overdue",
                    },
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
                  const isTodayGroup = group.dateKey === todayIso;
                  const isPastGroup = group.dateKey < todayIso;

                  return (
                    <div key={group.dateKey} className="flex flex-col gap-2.5">
                      {/* Date Group Subheader */}
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[var(--text-primary)] tracking-tight">
                            {formatReadableDate(group.dateKey)}
                          </span>
                          {isPastGroup ? (
                            <span className="text-[0.6rem] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--action-primary)] text-[var(--action-primary-text)]">
                              Overdue
                            </span>
                          ) : isTodayGroup ? (
                            <span className="text-[0.6rem] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[var(--text-secondary)]">
                              Today
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[0.68rem] font-medium text-[var(--text-muted)]">
                          {group.items.length}{" "}
                          {group.items.length > 1 ? "agendas" : "agenda"}
                        </span>
                      </div>

                      {/* Simplified Monochrome Agenda Rows (Hanya Waktu Pasti, Title, Deskripsi, Priority, Overdue, & Tombol Selesai) */}
                      <div className="flex flex-col gap-2">
                        {group.items.map((item) => {
                          const pConfig = PRIORITY_CONFIG[item.priority];
                          const isOverdue = checkIsAgendaOverdue(
                            item,
                            todayIso,
                            nowTimeHm
                          );
                          const isUpdating = updatingId === item.id;

                          return (
                            <div
                              key={item.id}
                              onClick={() => setSelectedDateKey(item.date)}
                              className="group rounded-xl border border-[var(--border-surface)] bg-[var(--bg-supporting)]/35 hover:bg-[var(--bg-supporting)] hover:border-[var(--border-input)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all cursor-pointer"
                            >
                              {/* Left: Checkbox Selesai + Waktu Pasti + Title & Description */}
                              <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                                {/* Tombol Tandai Selesai (Menghilang dari List, Dot Kalender jadi Abu-abu) */}
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={(e) => handleToggleComplete(item, e)}
                                  title="Mark as completed"
                                  aria-label={`Mark ${item.title} as completed`}
                                  className="mt-0.5 sm:mt-0 w-5 h-5 rounded-md border border-[var(--border-input)] bg-[var(--surface)] hover:border-[var(--text-primary)] flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3 h-3 text-transparent group-hover:text-[var(--text-muted)] transition" />
                                </button>

                                {/* Waktu Pasti Deadline (Misal: 13:00 WIB) */}
                                <div className="w-[82px] shrink-0 pr-3 border-r border-[var(--border-surface)]">
                                  <p className="text-sm font-black text-[var(--text-primary)] leading-none tabular-nums">
                                    {item.time}
                                  </p>
                                  <p className="text-[0.62rem] font-semibold text-[var(--text-muted)] mt-1">
                                    WIB
                                  </p>
                                </div>

                                {/* Hanya Title & Description */}
                                <div className="min-w-0 flex-1">
                                  <h3 className="text-[0.88rem] font-bold text-[var(--text-primary)] truncate">
                                    {item.title}
                                  </h3>
                                  {item.description && (
                                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                                      {item.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Right: Priority Badge + Overdue Badge (Tanpa Scheduled / In Progress) */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                                <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-surface)] text-[0.68rem] font-semibold text-[var(--text-primary)]">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${pConfig.dotClass}`}
                                  />
                                  {pConfig.label}
                                </span>

                                {isOverdue && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--action-primary)] text-[var(--action-primary-text)] text-[0.68rem] font-bold">
                                    <AlertCircle className="w-3 h-3 shrink-0" />
                                    <span>Overdue</span>
                                  </span>
                                )}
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
                  {periodFilter === "overdue"
                    ? "No overdue agendas"
                    : "No active agendas scheduled for this period"}
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Switch the period filter above or click &ldquo;New
                  Agenda&rdquo; to create one.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            4. FOOTER LEGEND BAR (TERMASUK INDIKATOR DOT ABU-ABU COMPLETED)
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

            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-[var(--border-surface)] bg-[var(--bg-supporting)] text-[0.68rem] font-medium text-[var(--text-secondary)]">
              <span className={`w-2 h-2 rounded-full ${COMPLETED_DOT_CLASS}`} />
              Completed
            </span>
          </div>

          <span className="text-[0.68rem] text-[var(--text-muted)]">
            All times in Asia/Jakarta (WIB)
          </span>
        </div>
      </div>

      {/* =====================================================================
          5. POPUP MODAL DETAIL AGENDA PADA TANGGAL TERTENTU
             (Tetap bisa diklik meskipun agenda sudah selesai / dot abu-abu)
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
                const isOverdue = checkIsAgendaOverdue(ag, todayIso, nowTimeHm);
                const isUpdating = updatingId === ag.id;

                return (
                  <div
                    key={ag.id}
                    className={`rounded-xl border border-[var(--border-surface)] p-4 flex flex-col gap-3 transition ${
                      ag.isCompleted
                        ? "bg-[var(--bg-supporting)]/30 opacity-80"
                        : "bg-[var(--bg-supporting)]/60"
                    }`}
                  >
                    {/* Baris Atas: Priority + Overdue/Completed + Waktu Pasti WIB */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[0.65rem] font-semibold border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)]">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              ag.isCompleted
                                ? COMPLETED_DOT_CLASS
                                : cfg.dotClass
                            }`}
                          />
                          {cfg.label}
                        </span>

                        {ag.isCompleted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[0.65rem] font-semibold border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-secondary)]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Completed</span>
                          </span>
                        ) : isOverdue ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[0.65rem] font-bold bg-[var(--action-primary)] text-[var(--action-primary-text)]">
                            <AlertCircle className="w-3 h-3" />
                            <span>Overdue</span>
                          </span>
                        ) : null}
                      </div>

                      <span className="text-xs font-bold text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-surface)] px-2.5 py-1 rounded-lg tabular-nums">
                        {ag.time} WIB
                      </span>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h4
                        className={`text-sm font-bold ${
                          ag.isCompleted
                            ? "line-through text-[var(--text-secondary)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {ag.title}
                      </h4>
                      {ag.description && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {ag.description}
                        </p>
                      )}
                    </div>

                    {/* Actions: Tandai Selesai / Batalkan Selesai & Hapus */}
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-surface)]">
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleDeleteAgenda(ag.id)}
                        className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={(e) => handleToggleComplete(ag, e)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer disabled:opacity-50 ${
                          ag.isCompleted
                            ? "border-[var(--border-input)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            : "border-[var(--action-primary)] bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)]"
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {ag.isCompleted ? "Mark as Incomplete" : "Mark as Done"}
                        </span>
                      </button>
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

      {/* =====================================================================
          6. POPUP MODAL BUAT NEW AGENDA MANUAL
         ===================================================================== */}
      {showNewAgendaModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-agenda-modal-title"
          onClick={() => setShowNewAgendaModal(false)}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--border-surface)] bg-[var(--surface)] text-[var(--text-primary)] p-6 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-surface)]">
              <div>
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  MANUAL SCHEDULE ENTRY
                </p>
                <h3
                  id="new-agenda-modal-title"
                  className="text-base font-bold text-[var(--text-primary)] mt-0.5"
                >
                  Create New Agenda
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewAgendaModal(false)}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-[var(--border-input)] bg-[var(--bg-supporting)] p-3 text-xs font-medium text-[var(--text-primary)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={handleCreateAgendaSubmit}
              className="flex flex-col gap-4"
            >
              {/* Title */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="agenda-title-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Title
                </label>
                <input
                  id="agenda-title-input"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. IMPAL Final Report Submission"
                  required
                  className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3.5 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                />
              </div>

              {/* Description */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="agenda-desc-input"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Description
                </label>
                <textarea
                  id="agenda-desc-input"
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Add details or notes for this agenda..."
                  className="w-full rounded-xl border border-[var(--border-input)] bg-transparent p-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)] resize-none"
                />
              </div>

              {/* Date & Exact Deadline Time (WIB) */}
              <div className="grid grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="agenda-date-input"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Date
                  </label>
                  <input
                    id="agenda-date-input"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="agenda-time-input"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Deadline Time (WIB)
                  </label>
                  <input
                    id="agenda-time-input"
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl border border-[var(--border-input)] bg-transparent px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--text-primary)] tabular-nums"
                  />
                </div>
              </div>

              {/* Priority Selector (Not Important / Important / Very Important) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Priority Level
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      "not_important",
                      "important",
                      "very_important",
                    ] as PriorityLevel[]
                  ).map((lvl) => {
                    const cfg = PRIORITY_CONFIG[lvl];
                    const isSelected = newPriority === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setNewPriority(lvl)}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-[0.7rem] font-semibold transition cursor-pointer ${
                          isSelected
                            ? "border-[var(--text-primary)] bg-[var(--bg-supporting)] text-[var(--text-primary)] ring-1 ring-[var(--text-primary)] shadow-2xs"
                            : "border-[var(--border-surface)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-supporting)]/50"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${cfg.dotClass}`}
                        />
                        <span className="truncate">{cfg.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-surface)]">
                <button
                  type="button"
                  onClick={() => setShowNewAgendaModal(false)}
                  className="px-4 h-9 rounded-xl border border-[var(--border-input)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-supporting)] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingNew}
                  className="px-4 h-9 rounded-xl bg-[var(--action-primary)] text-[var(--action-primary-text)] hover:bg-[var(--action-primary-hover)] text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingNew ? "Saving..." : "Save Agenda"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
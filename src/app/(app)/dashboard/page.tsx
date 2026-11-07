// src/app/(app)/dashboard/page.tsx
"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  Wallet,
  Apple,
  Flame,
  Check,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  FileText,
  UserCheck,
  Sparkles,
} from "lucide-react";

interface ScheduleEvent {
  id: number;
  time: string;
  badge: string;
  badgeType: "event" | "task" | "urgent";
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const UPCOMING_EVENTS: ScheduleEvent[] = [
  {
    id: 1,
    time: "13:00",
    badge: "Event",
    badgeType: "event",
    title: "Team Project Sync",
    subtitle: "Product team · 1 hour",
    icon: Calendar,
  },
  {
    id: 2,
    time: "16:30",
    badge: "Event",
    badgeType: "event",
    title: "Client Sprint Review",
    subtitle: "Engineering & Design · 45 mins",
    icon: UserCheck,
  },
  {
    id: 3,
    time: "19:00",
    badge: "Task",
    badgeType: "task",
    title: "Doctor Health Checkup",
    subtitle: "Klinik Medika · Dr. Andi",
    icon: Clock,
  },
  {
    id: 4,
    time: "21:15",
    badge: "Task",
    badgeType: "task",
    title: "Personal Finance Review",
    subtitle: "Weekly budgeting check",
    icon: FileText,
  },
  {
    id: 5,
    time: "23:59",
    badge: "Deadline · Urgent",
    badgeType: "urgent",
    title: "IMPAL Report Submission",
    subtitle: "Due today · Don't miss it",
    icon: AlertCircle,
  },
];

const WEEK_DAYS_STRIP = [
  { day: "M", date: "12", active: false },
  { day: "T", date: "13", active: false },
  { day: "W", date: "14", active: true },
  { day: "T", date: "15", active: false },
  { day: "F", date: "16", active: false },
];

const SPENDING_BARS = [
  { label: "Mon", heightPct: 38, highlight: false },
  { label: "Tue", heightPct: 58, highlight: false },
  { label: "Wed", heightPct: 48, highlight: true },
  { label: "Thu", heightPct: 74, highlight: false },
  { label: "Fri", heightPct: 56, highlight: false },
  { label: "Sat", heightPct: 92, highlight: true },
  { label: "Sun", heightPct: 68, highlight: false },
];

export default function DashboardPage() {
  const scheduleScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Drag-to-scroll states
  const [isDraggingScroll, setIsDraggingScroll] = useState(false);
  const dragStartXRef = useRef(0);
  const scrollStartLeftRef = useRef(0);

  const updateScrollFadeState = useCallback(() => {
    const el = scheduleScrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateScrollFadeState();
    const el = scheduleScrollRef.current;
    if (!el) return;

    const resizeObserver = new ResizeObserver(() => {
      updateScrollFadeState();
    });
    resizeObserver.observe(el);

    return () => resizeObserver.disconnect();
  }, [updateScrollFadeState]);

  // Dynamic CSS Mask Image untuk membuat batas kiri/kanan memudar secara mulus
  const scheduleMaskImage =
    canScrollLeft && canScrollRight
      ? "linear-gradient(to right, transparent 0%, black 64px, black calc(100% - 64px), transparent 100%)"
      : canScrollLeft
      ? "linear-gradient(to right, transparent 0%, black 64px, black 100%)"
      : canScrollRight
      ? "linear-gradient(to right, black 0%, black calc(100% - 64px), transparent 100%)"
      : "none";

  return (
    <div className="w-full max-w-[1120px] mx-auto px-6 sm:px-8 py-7 flex flex-col gap-7 text-[var(--text-primary)]">
      {/* =====================================================================
          1. TOP WELCOME HEADER & STATUS PILL BAR
         ===================================================================== */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[0.65rem] tracking-[0.2em] uppercase text-[var(--text-muted)] font-semibold mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[var(--text-secondary)]" />
              <span>YOUR PERSONAL WORKSPACE</span>
            </p>
            <h1 className="text-[1.9rem] sm:text-[2.1rem] font-black tracking-tight text-[var(--text-primary)] leading-tight">
              Hi, Hamam!
            </h1>
            <p className="text-[0.84rem] text-[var(--text-secondary)] mt-0.5">
              A bright start. A little more balance.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[0.75rem] text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-surface)] rounded-xl px-3.5 py-2 shadow-2xs">
            <Clock className="w-4 h-4 text-[var(--text-muted)]" />
            <span className="font-semibold">Wednesday, 14 October</span>
          </div>
        </div>

        {/* Status Bar */}
        <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs text-[0.78rem]">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-[var(--action-primary)] shrink-0" />
            <span className="text-[var(--text-primary)] font-medium">
              You&apos;re all set for today.
            </span>
          </div>
          <div className="flex items-center gap-3.5 text-[var(--text-secondary)]">
            <span>
              <strong className="text-[var(--text-primary)] font-semibold">
                {UPCOMING_EVENTS.length} agendas
              </strong>
            </span>
            <span className="text-[var(--border-input)]">·</span>
            <span>
              <strong className="text-[var(--text-primary)] font-semibold">
                77%
              </strong>{" "}
              nutrition goal
            </span>
            <span className="text-[var(--border-input)]">·</span>
            <span>
              <strong className="text-[var(--text-primary)] font-semibold">
                2 active wallets
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* =====================================================================
          2. VISUAL DOMAIN TRIO CARDS
         ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Visual Card 1: SCHEDULE */}
        <Link
          href="/schedule"
          className="group bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] rounded-2xl p-5 flex flex-col justify-between gap-5 shadow-2xs transition-all duration-200"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4 text-[var(--icon-important)]" />
              </div>
              <div>
                <p className="text-[0.68rem] font-bold tracking-[0.22em] uppercase text-[var(--text-primary)]">
                  SCHEDULE
                </p>
                <p className="text-[0.7rem] text-[var(--text-muted)] mt-0.5">
                  A little more clarity
                </p>
              </div>
            </div>
            <Check className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition" />
          </div>

          <div>
            <p className="text-[0.88rem] font-semibold text-[var(--text-primary)] mb-3.5">
              Make time for what matters.
            </p>
            <div className="grid grid-cols-5 gap-2">
              {WEEK_DAYS_STRIP.map((item, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col items-center justify-center py-2.5 rounded-xl border transition-all ${
                    item.active
                      ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)] shadow-xs scale-[1.03]"
                      : "bg-[var(--bg-supporting)]/70 text-[var(--text-secondary)] border-[var(--border-surface)]"
                  }`}
                >
                  <span
                    className={`text-[0.62rem] font-semibold uppercase ${
                      item.active
                        ? "text-[var(--action-primary-text)]/75"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {item.day}
                  </span>
                  <span className="text-[0.9rem] font-bold mt-1 leading-none">
                    {item.date}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Link>

        {/* Visual Card 2: FINANCE */}
        <Link
          href="/finance"
          className="group bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] rounded-2xl p-5 flex flex-col justify-between gap-5 shadow-2xs transition-all duration-200"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4 text-[var(--icon-important)]" />
              </div>
              <div>
                <p className="text-[0.68rem] font-bold tracking-[0.22em] uppercase text-[var(--text-primary)]">
                  FINANCE
                </p>
                <p className="text-[0.7rem] text-[var(--text-muted)] mt-0.5">
                  A little more control
                </p>
              </div>
            </div>
            <span className="text-[0.72rem] font-bold text-[var(--text-primary)] bg-[var(--bg-supporting)] border border-[var(--border-surface)] px-2.5 py-1 rounded-lg">
              Rp 1,25M
            </span>
          </div>

          <div>
            <div className="h-[68px] flex items-end justify-between gap-2.5 px-1 pt-2">
              {SPENDING_BARS.map((bar, idx) => (
                <div
                  key={idx}
                  className="flex-1 h-full flex flex-col justify-end items-center"
                >
                  <div
                    className={`w-full rounded-t-md rounded-b-xs transition-all duration-300 ${
                      bar.highlight
                        ? "bg-[var(--action-primary)]"
                        : "bg-[var(--progress-track)] group-hover:bg-[var(--text-muted)]/40"
                    }`}
                    style={{ height: `${bar.heightPct}%` }}
                  />
                </div>
              ))}
            </div>
            <p className="text-[0.74rem] text-[var(--text-secondary)] mt-3 font-medium">
              Small steps. Better balance.
            </p>
          </div>
        </Link>

        {/* Visual Card 3: NUTRITION */}
        <Link
          href="/nutrition"
          className="group bg-[var(--surface)] border border-[var(--border-surface)] hover:border-[var(--border-input)] rounded-2xl p-5 flex flex-col justify-between gap-5 shadow-2xs transition-all duration-200"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center shrink-0">
                <Apple className="w-4 h-4 text-[var(--icon-important)]" />
              </div>
              <div>
                <p className="text-[0.68rem] font-bold tracking-[0.22em] uppercase text-[var(--text-primary)]">
                  NUTRITION
                </p>
                <p className="text-[0.7rem] text-[var(--text-muted)] mt-0.5">
                  A little more energy
                </p>
              </div>
            </div>
            <span className="text-[0.72rem] font-bold text-[var(--text-primary)] bg-[var(--bg-supporting)] border border-[var(--border-surface)] px-2.5 py-1 rounded-lg">
              77%
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 60 60">
                <circle
                  cx="30"
                  cy="30"
                  r="24"
                  fill="none"
                  stroke="var(--progress-track)"
                  strokeWidth="5"
                />
                <circle
                  cx="30"
                  cy="30"
                  r="24"
                  fill="none"
                  stroke="var(--action-primary)"
                  strokeWidth="5"
                  strokeDasharray="150.8"
                  strokeDashoffset="34.6"
                  strokeLinecap="round"
                />
              </svg>
              <Flame className="w-4 h-4 text-[var(--text-primary)] absolute" />
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-[0.86rem] font-bold text-[var(--text-primary)] truncate">
                Feel good, every day.
              </p>
              <div className="h-2 w-full rounded-full bg-[var(--progress-track)] overflow-hidden my-2">
                <div
                  className="h-full rounded-full bg-[var(--action-primary)]"
                  style={{ width: "77%" }}
                />
              </div>
              <p className="text-[0.7rem] text-[var(--text-muted)]">
                Build habits that last.
              </p>
            </div>
          </div>
        </Link>
      </section>

      {/* =====================================================================
          3. UPCOMING SCHEDULE (NO SCROLLBAR + INTUITIVE EDGE FADE)
         ===================================================================== */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--text-muted)]" />
            <span>Upcoming schedule</span>
          </h2>
          <Link
            href="/schedule"
            className="text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 font-semibold transition"
          >
            <span>View calendar</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Wrapper dengan efek Edge Fade Kiri/Kanan tanpa Scrollbar */}
        <div className="relative">
          <div
            ref={scheduleScrollRef}
            onScroll={updateScrollFadeState}
            onMouseDown={(e) => {
              const el = scheduleScrollRef.current;
              if (!el) return;
              setIsDraggingScroll(true);
              dragStartXRef.current = e.pageX - el.offsetLeft;
              scrollStartLeftRef.current = el.scrollLeft;
            }}
            onMouseLeave={() => setIsDraggingScroll(false)}
            onMouseUp={() => setIsDraggingScroll(false)}
            onMouseMove={(e) => {
              if (!isDraggingScroll || !scheduleScrollRef.current) return;
              e.preventDefault();
              const x = e.pageX - scheduleScrollRef.current.offsetLeft;
              const walk = (x - dragStartXRef.current) * 1.25;
              scheduleScrollRef.current.scrollLeft =
                scrollStartLeftRef.current - walk;
            }}
            style={{
              maskImage: scheduleMaskImage,
              WebkitMaskImage: scheduleMaskImage,
            }}
            className={`flex gap-4 overflow-x-auto no-scrollbar py-1 select-none ${
              isDraggingScroll ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {UPCOMING_EVENTS.map((event) => {
              const Icon = event.icon;
              const isUrgent = event.badgeType === "urgent";

              return (
                <div
                  key={event.id}
                  className="min-w-[300px] max-w-[330px] shrink-0 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-4 flex items-start justify-between shadow-2xs hover:border-[var(--text-primary)] transition-all"
                >
                  {/* Time with WIB strictly underneath */}
                  <div className="flex flex-col items-start shrink-0 pr-4 border-r border-[var(--border-surface)]">
                    <span className="text-[1.35rem] font-black text-[var(--text-primary)] leading-none tracking-tight tabular-nums">
                      {event.time}
                    </span>
                    <span className="text-[0.62rem] text-[var(--text-muted)] font-bold mt-1.5 tracking-wider uppercase">
                      WIB
                    </span>
                  </div>

                  {/* Event Information */}
                  <div className="flex-1 min-w-0 px-3.5">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[0.62rem] font-semibold border ${
                          isUrgent
                            ? "bg-[var(--action-primary)] text-[var(--action-primary-text)] border-[var(--action-primary)]"
                            : "bg-[var(--bg-supporting)] text-[var(--text-secondary)] border-[var(--border-surface)]"
                        }`}
                      >
                        <Icon className="w-2.5 h-2.5" />
                        {event.badge}
                      </span>
                    </div>
                    <p className="text-[0.84rem] font-bold text-[var(--text-primary)] truncate leading-tight">
                      {event.title}
                    </p>
                    <p className="text-[0.72rem] text-[var(--text-secondary)] truncate mt-1">
                      {event.subtitle}
                    </p>
                  </div>

                  <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5" />
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. FINANCE SNAPSHOT & BUDGET LIMITS
         ===================================================================== */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[var(--text-muted)]" />
            <span>Finance snapshot</span>
          </h2>
          <Link
            href="/finance"
            className="text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 font-semibold transition"
          >
            <span>Open finance</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Stat Card 1: Total Balance */}
          <div className="md:col-span-4 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center justify-between">
              <p className="text-[0.75rem] text-[var(--text-secondary)] font-semibold">
                Total balance
              </p>
              <span className="w-7 h-7 rounded-lg bg-[var(--bg-supporting)] border border-[var(--border-surface)] flex items-center justify-center">
                <Wallet className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              </span>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                Rp 1.250.000
              </p>
              <p className="text-[0.7rem] text-[var(--text-muted)] mt-1">
                Across 2 active wallets
              </p>
            </div>
          </div>

          {/* Stat Card 2: 7-Day Net Spending */}
          <div className="md:col-span-4 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center justify-between">
              <p className="text-[0.75rem] text-[var(--text-secondary)] font-semibold">
                7-day net spending
              </p>
              <span className="text-[0.65rem] font-semibold px-2 py-0.5 rounded-md bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[var(--text-secondary)]">
                Mon–Sun
              </span>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                Rp 400.000
              </p>
              <p className="text-[0.7rem] text-[var(--text-muted)] mt-1">
                Rp 450.000 expenses – Rp 50.000 refunds
              </p>
            </div>
          </div>

          {/* Stat Card 3: Budget Thresholds (Daily & Weekly) */}
          <div className="md:col-span-4 bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-2xs">
            {/* Daily Budget */}
            <div>
              <div className="flex items-center justify-between text-[0.75rem] mb-1.5">
                <span className="font-bold text-[var(--text-primary)]">
                  Daily budget
                </span>
                <span className="text-[var(--text-secondary)] font-semibold tabular-nums">
                  Rp 40.000 / 50.000
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                <div
                  className="h-full bg-[var(--action-primary)] rounded-full"
                  style={{ width: "80%" }}
                />
              </div>
              <p className="text-[0.68rem] text-[var(--text-secondary)] mt-1.5 font-medium">
                » Daily budget at 80% threshold
              </p>
            </div>

            {/* Weekly Budget */}
            <div className="pt-3 border-t border-[var(--border-surface)]">
              <div className="flex items-center justify-between text-[0.75rem] mb-1.5">
                <span className="font-bold text-[var(--text-primary)]">
                  Weekly budget
                </span>
                <span className="text-[var(--text-secondary)] font-semibold tabular-nums">
                  Rp 400.000 / 350.000
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                <div
                  className="h-full bg-[var(--action-primary)] rounded-full"
                  style={{ width: "100%" }}
                />
              </div>
              <p className="text-[0.68rem] text-[var(--text-primary)] mt-1.5 font-semibold flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>Weekly limit exceeded by Rp 50.000</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. TODAY'S NUTRITION (CALORIE RING + MINIMUM vs MAXIMUM TARGETS)
         ===================================================================== */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[0.92rem] font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Apple className="w-4 h-4 text-[var(--text-muted)]" />
            <span>Today&apos;s nutrition</span>
          </h2>
          <Link
            href="/nutrition"
            className="text-[0.75rem] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 font-semibold transition"
          >
            <span>View nutrition</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border-surface)] rounded-2xl p-6 shadow-2xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Donut Calorie Ring Chart */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center text-center lg:border-r border-[var(--border-surface)] lg:pr-6">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg
                  className="w-full h-full -rotate-90"
                  viewBox="0 0 100 100"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="var(--progress-track)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="var(--action-primary)"
                    strokeWidth="9"
                    strokeDasharray="251.2"
                    strokeDashoffset="57.8"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[1.75rem] font-black text-[var(--text-primary)] leading-none tabular-nums">
                    1,850
                  </span>
                  <span className="text-[0.68rem] text-[var(--text-muted)] font-semibold mt-1">
                    / 2,400 kcal
                  </span>
                </div>
              </div>
              <p className="text-[0.82rem] font-bold text-[var(--text-primary)] mt-3">
                Energy intake
              </p>
              <p className="text-[0.7rem] text-[var(--text-secondary)]">
                550 kcal remaining
              </p>
            </div>

            {/* Daily Minimum Targets */}
            <div className="lg:col-span-4 flex flex-col gap-3.5 lg:px-2 lg:border-r border-[var(--border-surface)] lg:pr-6">
              <p className="text-[0.65rem] tracking-[0.16em] uppercase text-[var(--text-muted)] font-bold">
                DAILY MINIMUM TARGETS
              </p>

              <div>
                <div className="flex justify-between text-[0.75rem] mb-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Protein
                  </span>
                  <span className="text-[var(--text-secondary)] font-medium tabular-nums">
                    110 / 130 g
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action-primary)] rounded-full"
                    style={{ width: "85%" }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[0.75rem] mb-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Fiber
                  </span>
                  <span className="text-[var(--text-secondary)] font-medium tabular-nums">
                    22 / 30 g
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action-primary)] rounded-full"
                    style={{ width: "73%" }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[0.75rem] mb-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Water
                  </span>
                  <span className="text-[var(--text-secondary)] font-medium tabular-nums">
                    2,100 / 2,500 ml
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action-primary)] rounded-full"
                    style={{ width: "84%" }}
                  />
                </div>
              </div>
            </div>

            {/* Daily Maximum Limits */}
            <div className="lg:col-span-4 flex flex-col gap-3.5 lg:pl-2">
              <p className="text-[0.65rem] tracking-[0.16em] uppercase text-[var(--text-muted)] font-bold">
                DAILY MAXIMUM LIMITS
              </p>

              <div>
                <div className="flex justify-between text-[0.75rem] mb-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Sugar
                  </span>
                  <span className="text-[var(--text-secondary)] font-medium tabular-nums">
                    38 / 50 g
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action-primary)] rounded-full"
                    style={{ width: "76%" }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[0.75rem] mb-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Sodium
                  </span>
                  <span className="text-[var(--text-secondary)] font-medium tabular-nums">
                    1,800 / 2,000 mg
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--progress-track)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action-primary)] rounded-full"
                    style={{ width: "90%" }}
                  />
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-supporting)] border border-[var(--border-surface)] text-[0.7rem] text-[var(--text-secondary)] font-medium w-fit mt-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--icon-important)] shrink-0" />
                <span>Sodium nearing daily limit (90%)</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
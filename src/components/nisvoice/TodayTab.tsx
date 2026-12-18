"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { Cell, Pie, PieChart } from "recharts";
import {
  AlarmClock,
  BellRing,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { RadarCalendarView } from "@/components/nisvoice/RadarCalendarView";
import { formatDueLabel } from "@/lib/nisvoice/format";
import { bucketReminders } from "@/lib/nisvoice/ledger-math";
import type { ReminderEntry } from "@/lib/nisvoice/types";

interface TodayTabProps {
  onEditReminder: (rem: ReminderEntry) => void;
}

type RadarMode = "timeline" | "calendar";

function kindBadge(kind: ReminderEntry["kind"]) {
  if (kind === "trial_exit") {
    return {
      label: "Trial Exit",
      classes: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
      icon: ShieldCheck,
    };
  }
  if (kind === "warranty_expiry") {
    return {
      label: "Warranty",
      classes: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
      icon: Sparkles,
    };
  }
  if (kind === "bill_due") {
    return {
      label: "Bill Due",
      classes: "bg-[#C81E1E]/12 text-[#A91818] dark:text-red-400",
      icon: Receipt,
    };
  }
  return {
    label: "Task",
    classes: "bg-[#1648F5]/12 text-[#1648F5] dark:bg-[#4D78FF]/15 dark:text-[#7FA2FF]",
    icon: AlarmClock,
  };
}

export function TodayTab({ onEditReminder }: TodayTabProps) {
  const {
    snapshot,
    toggleReminder,
    deleteEntry,
    addRecurringEvent,
    deleteRecurringEvent,
    prefillCapture,
  } = useNisVoice();

  const [viewMode, setViewMode] = useState<RadarMode>("timeline");
  const [showCompleted, setShowCompleted] = useState(false);
  const [visibleCompletedCount, setVisibleCompletedCount] = useState(25);
  const [sectionLimits, setSectionLimits] = useState<Record<string, number>>({});

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const buckets = useMemo(
    () => bucketReminders(snapshot.reminders),
    [snapshot.reminders]
  );

  const totalPending =
    buckets.overdue.length +
    buckets.today.length +
    buckets.next7Days.length +
    buckets.later.length;

  const pieData = useMemo(() => {
    if (totalPending === 0) {
      return [{ name: "Clear", value: 1, color: "#15803D" }];
    }
    const upcomingCount = buckets.next7Days.length + buckets.later.length;
    const rows: Array<{ name: string; value: number; color: string }> = [];
    if (buckets.overdue.length > 0) {
      rows.push({ name: "Overdue", value: buckets.overdue.length, color: "#C81E1E" });
    }
    if (buckets.today.length > 0) {
      rows.push({ name: "Today", value: buckets.today.length, color: "#D97706" });
    }
    if (upcomingCount > 0) {
      rows.push({ name: "Upcoming", value: upcomingCount, color: "#1648F5" });
    }
    return rows;
  }, [buckets.later.length, buckets.next7Days.length, buckets.overdue.length, buckets.today.length, totalPending]);

  const sections: Array<{
    key: string;
    title: string;
    items: ReminderEntry[];
    urgent?: boolean;
  }> = [
    { key: "overdue", title: "Overdue", items: buckets.overdue, urgent: true },
    { key: "today", title: "Due Today", items: buckets.today },
    { key: "next7", title: "Next 7 Days", items: buckets.next7Days },
    { key: "later", title: "Later & Warranties", items: buckets.later },
  ];

  const renderReminderRow = (rem: ReminderEntry) => {
    const meta = kindBadge(rem.kind);
    const due = formatDueLabel(rem.dueAt);
    const Icon = meta.icon;

    return (
      <div
        key={rem.id}
        className="flex items-start justify-between gap-2.5 px-4 py-3"
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            aria-label={`Toggle ${rem.title}`}
            onClick={() => void toggleReminder(rem.id)}
            className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                rem.completed
                  ? "border-[#15803D] bg-[#15803D] text-white"
                  : "border-[#757C87] dark:border-white/40 hover:border-[#1648F5]"
              }`}
            >
              {rem.completed && <Check className="h-3.5 w-3.5" />}
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${meta.classes}`}
              >
                <Icon className="h-3 w-3" />
                {meta.label}
              </span>
              <span
                className={`font-mono-num text-[11px] font-medium ${
                  due.isOverdue && !rem.completed
                    ? "text-[#C81E1E] dark:text-red-400"
                    : "text-[#575F6B] dark:text-slate-400"
                }`}
              >
                {due.label}
              </span>
            </div>

            <p
              className={`mt-1 text-[13px] font-semibold leading-snug ${
                rem.completed
                  ? "line-through text-[#575F6B] dark:text-slate-400"
                  : "text-[#111315] dark:text-[#F3F4F6]"
              }`}
            >
              {rem.title}
            </p>

            {rem.alertOffsetsHours.length > 0 && !rem.completed && (
              <p className="font-mono-num mt-0.5 text-[10px] text-[#575F6B] dark:text-slate-400">
                Pre-alerts: {rem.alertOffsetsHours.map((h) => (h === 0 ? "Due" : `${h}h`)).join(" · ")}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={`Edit ${rem.title}`}
            onClick={() => onEditReminder(rem)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Delete ${rem.title}`}
            onClick={() => void deleteEntry("reminder", rem.id)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:text-[#C81E1E]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-4" data-testid="radar-screen">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-[-0.03em] text-[#111315] dark:text-[#F3F4F6]">
            Radar
          </h1>
          <p className="text-[12px] text-[#575F6B] dark:text-slate-400">
            Free-trial exits, warranties &amp; due bills
          </p>
        </div>

        <button
          type="button"
          onClick={() => prefillCapture("Cancel Netflix 7 day trial Sunday 6pm")}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" />
          Trial Guard
        </button>
      </header>

      {/* Timeline | Calendar Segmented Switcher */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-1">
        {(
          [
            { id: "timeline", label: "Timeline" },
            { id: "calendar", label: "Calendar" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setViewMode(tab.id)}
            className={`min-h-[44px] rounded-lg py-2 text-[12px] font-semibold ${
              viewMode === tab.id
                ? "bg-[#111315] dark:bg-[#2554EB] text-white"
                : "text-[#575F6B] dark:text-slate-400"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {viewMode === "calendar" ? (
        <RadarCalendarView
          reminders={snapshot.reminders}
          recurringEvents={snapshot.recurringEvents ?? []}
          onToggleReminder={toggleReminder}
          onEditReminder={onEditReminder}
          onDeleteReminder={(id) => deleteEntry("reminder", id)}
          onAddRecurring={addRecurringEvent}
          onDeleteRecurring={deleteRecurringEvent}
        />
      ) : (
        <>
          {/* Donut + 3 Counters Card */}
          <section className="flex items-center gap-4 rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow">
            <div className="relative h-[64px] w-[64px] shrink-0 flex items-center justify-center">
              {mounted ? (
                <PieChart width={64} height={64}>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    cx="50%"
                    cy="50%"
                    innerRadius={20}
                    outerRadius={29}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              ) : (
                <div className="h-12 w-12 rounded-full border-4 border-[#15803D]" />
              )}
              <span className="font-mono-num absolute inset-0 flex items-center justify-center text-[13px] font-bold">
                {totalPending}
              </span>
            </div>

            <div className="flex-1 space-y-2">
              <div className="grid grid-cols-3 divide-x divide-[#E4E6EB] dark:divide-white/[0.08]">
                <div className="pr-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                    Overdue
                  </p>
                  <p
                    data-testid="radar-count-overdue"
                    className="font-mono-num mt-0.5 text-[17px] font-bold text-[#C81E1E] dark:text-red-400"
                  >
                    {buckets.overdue.length}
                  </p>
                </div>
                <div className="px-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                    Today
                  </p>
                  <p
                    data-testid="radar-count-today"
                    className="font-mono-num mt-0.5 text-[17px] font-bold text-amber-700 dark:text-amber-300"
                  >
                    {buckets.today.length}
                  </p>
                </div>
                <div className="pl-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                    Upcoming
                  </p>
                  <p
                    data-testid="radar-count-upcoming"
                    className="font-mono-num mt-0.5 text-[17px] font-bold text-[#1648F5] dark:text-[#7FA2FF]"
                  >
                    {buckets.next7Days.length + buckets.later.length}
                  </p>
                </div>
              </div>
              <p className="font-mono-num text-[11px] font-medium text-[#575F6B] dark:text-slate-400">
                {totalPending} total pending · {buckets.activeTrialsCount} trial guard
                {buckets.activeTrialsCount === 1 ? "" : "s"}
              </p>
            </div>
          </section>

          {/* All Clear State */}
          {totalPending === 0 ? (
            <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-6 text-center chassis-shadow">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#15803D]/10 dark:bg-emerald-500/15 text-[#15803D] dark:text-emerald-400">
                <BellRing className="h-5 w-5" />
              </div>
              <h2 className="font-display text-[17px] font-bold">
                All clear — 0 pending alerts
              </h2>
              <p className="mt-1 text-[12px] text-[#575F6B] dark:text-slate-400">
                Automatic 48h &amp; 12h pre-alerts guard your bank balance before any trial auto-renews.
              </p>
              <button
                type="button"
                onClick={() => prefillCapture("Cancel Spotify 30 day free trial")}
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Track a Free Trial
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {sections.map(
                (sec) =>
                  sec.items.length > 0 && (
                    <section
                      key={sec.key}
                      className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] chassis-shadow overflow-hidden"
                    >
                      <div className="flex items-center justify-between border-b border-[#E4E6EB] dark:border-white/[0.08] px-4 py-2.5">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider ${
                            sec.urgent
                              ? "text-[#C81E1E] dark:text-red-400"
                              : "text-[#575F6B] dark:text-slate-400"
                          }`}
                        >
                          {sec.title}
                        </span>
                        <span className="font-mono-num text-[11px] font-semibold text-[#575F6B] dark:text-slate-400">
                          {sec.items.length}
                        </span>
                      </div>
                      <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08]">
                        {sec.items
                          .slice(0, sectionLimits[sec.key] ?? 30)
                          .map(renderReminderRow)}
                        {sec.items.length > (sectionLimits[sec.key] ?? 30) && (
                          <div className="p-3">
                            <button
                              type="button"
                              onClick={() =>
                                setSectionLimits((prev) => ({
                                  ...prev,
                                  [sec.key]: (prev[sec.key] ?? 30) + 30,
                                }))
                              }
                              className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 py-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
                            >
                              Show {Math.min(30, sec.items.length - (sectionLimits[sec.key] ?? 30))} more (
                              {sec.items.length - (sectionLimits[sec.key] ?? 30)} remaining)
                            </button>
                          </div>
                        )}
                      </div>
                    </section>
                  )
              )}
            </div>
          )}

          {/* Collapsible Completed Section */}
          {buckets.completed.length > 0 && (
            <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] chassis-shadow overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCompleted((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between px-4 py-3 text-left"
              >
                <span className="text-[12px] font-semibold text-[#575F6B] dark:text-slate-300">
                  Completed ({buckets.completed.length})
                </span>
                {showCompleted ? (
                  <ChevronDown className="h-4 w-4 text-[#575F6B] dark:text-slate-300" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#575F6B] dark:text-slate-300" />
                )}
              </button>
              {showCompleted && (
                <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08] border-t border-[#E4E6EB] dark:border-white/[0.08]">
                  {buckets.completed.slice(0, visibleCompletedCount).map(renderReminderRow)}
                  {buckets.completed.length > visibleCompletedCount && (
                    <div className="p-3">
                      <button
                        type="button"
                        onClick={() => setVisibleCompletedCount((c) => c + 25)}
                        className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 py-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
                      >
                        Show {Math.min(25, buckets.completed.length - visibleCompletedCount)} more (
                        {buckets.completed.length - visibleCompletedCount} remaining)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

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
  Lock,
  PackageCheck,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { SettingsTriggerButton } from "@/components/nisvoice/SettingsControls";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  ScheduleCalendarView,
  RecurringCalendarSheet,
} from "@/components/nisvoice/ScheduleCalendarView";
import {
  AnimatedAmount,
  FlatListGroup,
  FlatListRow,
  SegmentedControl,
} from "@/components/nisvoice/shared";
import { prefersReducedMotion } from "@/components/nisvoice/shared/motion-utils";
import { formatDueLabel } from "@/lib/nisvoice/format";
import {
  bucketScheduleItems,
  formatRecurringTypeLabel,
  type ScheduleTimelineItem,
} from "@/lib/nisvoice/ledger-math";
import type { RecurringEvent, ReminderEntry } from "@/lib/nisvoice/types";

interface TodayTabProps {
  onEditReminder: (rem: ReminderEntry) => void;
  onOpenSettings?: () => void;
  onOpenNew?: () => void;
}

type ScheduleMode = "timeline" | "calendar";

function kindVisual(kind: ReminderEntry["kind"]) {
  if (kind === "trial_exit") {
    return {
      label: "Trial Alert",
      classes: "bg-[var(--nv-warning-soft)] text-[var(--nv-warning)]",
      icon: ShieldAlert,
    };
  }
  if (kind === "warranty_expiry") {
    return {
      label: "Warranty",
      classes: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
      icon: PackageCheck,
    };
  }
  if (kind === "bill_due") {
    return {
      label: "Bill Due",
      classes: "bg-[var(--nv-danger-soft)] text-[var(--nv-danger)]",
      icon: Receipt,
    };
  }
  return {
    label: "Task",
    classes: "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]",
    icon: AlarmClock,
  };
}

export function TodayTab({ onEditReminder, onOpenSettings, onOpenNew }: TodayTabProps) {
  const {
    snapshot,
    toggleReminder,
    addRecurringEvent,
    updateRecurringEvent,
    deleteRecurringEvent,
    lockAppNow,
  } = useNisVoice();

  const activeCurrency = snapshot.settings.currency ?? "INR";
  const [viewMode, setViewMode] = useState<ScheduleMode>("timeline");
  const [query, setQuery] = useState("");
  const [showCompleted, setShowCompleted] = useState(false);
  const [visibleCompletedCount, setVisibleCompletedCount] = useState(25);
  const [sectionLimits, setSectionLimits] = useState<Record<string, number>>({});
  const [editingRecurring, setEditingRecurring] = useState<RecurringEvent | null>(
    null
  );

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const reducedMotion = prefersReducedMotion();

  const filteredReminders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return snapshot.reminders;
    return snapshot.reminders.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.kind.toLowerCase().includes(q) ||
        r.rawClause.toLowerCase().includes(q)
    );
  }, [query, snapshot.reminders]);

  const filteredRecurring = useMemo(() => {
    const list = snapshot.recurringEvents ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        ev.type.toLowerCase().includes(q) ||
        (ev.autopayMode ?? "").toLowerCase().includes(q)
    );
  }, [query, snapshot.recurringEvents]);

  const buckets = useMemo(
    () => bucketScheduleItems(filteredReminders, filteredRecurring),
    [filteredReminders, filteredRecurring]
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
    const rows: Array<{ name: string; value: number; color: string }> = [];
    if (buckets.overdue.length > 0) {
      rows.push({ name: "Overdue", value: buckets.overdue.length, color: "#C81E1E" });
    }
    if (buckets.today.length > 0) {
      rows.push({ name: "Today", value: buckets.today.length, color: "#D97706" });
    }
    if (buckets.next7Days.length > 0) {
      rows.push({ name: "Next 7 Days", value: buckets.next7Days.length, color: "#1648F5" });
    }
    if (buckets.later.length > 0) {
      rows.push({ name: "Later", value: buckets.later.length, color: "#64748B" });
    }
    return rows;
  }, [
    buckets.later.length,
    buckets.next7Days.length,
    buckets.overdue.length,
    buckets.today.length,
    totalPending,
  ]);

  const sections: Array<{
    key: string;
    title: string;
    dotColor: string;
    items: ScheduleTimelineItem[];
  }> = [
    { key: "overdue", title: "Overdue", dotColor: "bg-[#C81E1E]", items: buckets.overdue },
    { key: "today", title: "Today", dotColor: "bg-amber-500", items: buckets.today },
    { key: "next7", title: "Next 7 Days", dotColor: "bg-[#1648F5]", items: buckets.next7Days },
    { key: "later", title: "Later", dotColor: "bg-slate-400", items: buckets.later },
  ];

  const renderReminderRow = (rem: ReminderEntry) => {
    const meta = kindVisual(rem.kind);
    const due = formatDueLabel(rem.dueAt);
    const Icon = meta.icon;

    return (
      <FlatListRow
        key={rem.id}
        muted={rem.completed}
        leading={
          <button
            type="button"
            aria-label={`Toggle ${rem.title}`}
            onClick={() => void toggleReminder(rem.id)}
            className="nv-press -m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors ${
                rem.completed
                  ? "bg-[var(--nv-success)] text-white"
                  : "bg-[var(--nv-surface-2)]"
              }`}
            >
              {rem.completed && <Check className="h-3.5 w-3.5" />}
            </span>
          </button>
        }
        title={
          <span className={rem.completed ? "line-through" : ""}>
            {rem.title}
          </span>
        }
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.classes}`}
            >
              <Icon className="h-3 w-3" />
              {meta.label}
            </span>
            <span
              className={`font-mono-num ${
                due.isOverdue && !rem.completed
                  ? "text-[var(--nv-danger)] font-medium"
                  : ""
              }`}
            >
              {due.label}
            </span>
          </span>
        }
        trailing={
          <button
            type="button"
            aria-label={`Edit ${rem.title}`}
            onClick={() => onEditReminder(rem)}
            className="nv-icon-btn"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
        }
      />
    );
  };

  const renderRecurringTimelineRow = (ev: RecurringEvent, dueAt: string) => {
    const due = formatDueLabel(dueAt);
    return (
      <FlatListRow
        key={`rec-${ev.id}`}
        leading={
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--nv-warning-soft)] text-[var(--nv-warning)]">
            <ShieldAlert className="h-4 w-4" />
          </span>
        }
        title={ev.title}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[var(--nv-warning-soft)] text-[var(--nv-warning)]">
              <ShieldAlert className="h-3 w-3" />
              Recurring · {formatRecurringTypeLabel(ev.type)}
            </span>
            <span className="font-mono-num">{due.label}</span>
          </span>
        }
        trailing={
          <button
            type="button"
            aria-label={`Edit recurring ${ev.title}`}
            onClick={() => setEditingRecurring(ev)}
            className="nv-icon-btn"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
        }
      />
    );
  };

  const renderTimelineItem = (item: ScheduleTimelineItem) =>
    item.source === "reminder"
      ? renderReminderRow(item.reminder)
      : renderRecurringTimelineRow(item.recurring, item.dueAt);

  return (
    <div className="space-y-5 pb-4" data-testid="schedule-screen">
      {/* Quiet Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--nv-ink)]">
            Schedule
          </h1>
          <p className="nv-meta-quiet truncate">Bills &amp; trial alerts</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="schedule-new-btn"
            onClick={() => onOpenNew?.()}
            className="nv-btn-secondary px-3 text-[12px] text-[var(--nv-accent-ink)]"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
          {snapshot.settings.lockEnabled && (
            <button
              type="button"
              onClick={lockAppNow}
              aria-label="Lock NisVoice"
              className="nv-btn-secondary px-3 text-[12px]"
            >
              <Lock className="h-3.5 w-3.5 text-[var(--nv-accent-ink)]" />
              Lock
            </button>
          )}
          <SettingsTriggerButton onClick={onOpenSettings} />
        </div>
      </header>

      {/* SegmentedControl (Timeline | Calendar) */}
      <SegmentedControl
        ariaLabel="Schedule view"
        surface="canvas"
        value={viewMode}
        onChange={setViewMode}
        options={[
          { id: "timeline", label: "Timeline" },
          { id: "calendar", label: "Calendar" },
        ]}
      />

      {viewMode === "calendar" ? (
        <ScheduleCalendarView
          reminders={snapshot.reminders}
          recurringEvents={snapshot.recurringEvents ?? []}
          onToggleReminder={toggleReminder}
          onEditReminder={onEditReminder}
        />
      ) : (
        <div className="space-y-5">
          {/* Lightweight Local Search */}
          <div className="flex min-h-[46px] items-center gap-2 rounded-full bg-[var(--nv-surface-1)] px-4">
            <Search className="h-4 w-4 shrink-0 text-[var(--nv-muted)]" />
            <input
              type="search"
              enterKeyHint="search"
              aria-label="Search Schedule timeline"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search trial alerts, bills, tasks..."
              className="min-h-[44px] w-full bg-transparent text-[13px] text-[var(--nv-ink)] placeholder:text-[var(--nv-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear timeline search"
                onClick={() => setQuery("")}
                className="nv-btn-tertiary min-w-[44px] -mr-2"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Centered Donut Hero with Generous Whitespace & AnimatedAmount */}
          <section className="flex flex-col items-center justify-center py-3">
            <div className="relative h-[160px] w-[160px] flex items-center justify-center">
              {mounted ? (
                <PieChart width={160} height={160}>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={74}
                    strokeWidth={0}
                    isAnimationActive={!reducedMotion}
                    animationDuration={360}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              ) : (
                <div className="h-32 w-32 rounded-full border-8 border-[#15803D]/30" />
              )}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <AnimatedAmount
                  value={totalPending}
                  testId="schedule-total-pending"
                  className="nv-num-hero text-[34px] font-bold text-[var(--nv-ink)]"
                />
                <span className="mt-0.5 text-[11px] font-medium text-[var(--nv-muted)]">
                  pending
                </span>
              </div>
            </div>
            <p className="mt-1 font-mono-num text-[12px] text-[var(--nv-muted)]">
              {buckets.activeTrialsCount} trial alert{buckets.activeTrialsCount === 1 ? "" : "s"} active
            </p>
          </section>

          {/* Bucket Summary List (FlatListRow: colored dot + label + AnimatedAmount count) */}
          <section aria-label="Schedule buckets summary">
            <FlatListGroup>
              {sections.map((sec) => (
                <FlatListRow
                  key={`summary-${sec.key}`}
                  leading={
                    <span className={`block h-2.5 w-2.5 rounded-full ${sec.dotColor}`} />
                  }
                  title={sec.title}
                  trailing={
                    <AnimatedAmount
                      value={sec.items.length}
                      testId={`schedule-count-${sec.key}`}
                      className="text-[16px] font-bold text-[var(--nv-ink)]"
                    />
                  }
                />
              ))}
            </FlatListGroup>
          </section>

          {/* Active Reminder Items per Bucket */}
          {totalPending === 0 ? (
            <div className="py-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nv-success-soft)] text-[var(--nv-success)]">
                <BellRing className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-[17px] font-bold">
                  All clear — 0 pending alerts
                </h2>
                <p className="text-[13px] text-[var(--nv-muted)]">
                  48h &amp; 12h pre-alerts warn you before free trials auto-renew.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenNew?.()}
                className="nv-btn-primary px-6 text-[13px]"
              >
                <Plus className="h-4 w-4" />
                Track a Free Trial
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {sections.map(
                (sec) =>
                  sec.items.length > 0 && (
                    <section key={sec.key} className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="nv-label-quiet inline-flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${sec.dotColor}`} />
                          {sec.title}
                        </span>
                        <span className="font-mono-num text-[12px] font-semibold text-[var(--nv-muted)]">
                          {sec.items.length}
                        </span>
                      </div>
                      <FlatListGroup>
                        {sec.items
                          .slice(0, sectionLimits[sec.key] ?? 30)
                          .map(renderTimelineItem)}
                        {sec.items.length > (sectionLimits[sec.key] ?? 30) && (
                          <div className="p-2">
                            <button
                              type="button"
                              onClick={() =>
                                setSectionLimits((prev) => ({
                                  ...prev,
                                  [sec.key]: (prev[sec.key] ?? 30) + 30,
                                }))
                              }
                              className="nv-btn-tertiary w-full text-[12px] text-[var(--nv-accent-ink)]"
                            >
                              Show {Math.min(30, sec.items.length - (sectionLimits[sec.key] ?? 30))} more
                            </button>
                          </div>
                        )}
                      </FlatListGroup>
                    </section>
                  )
              )}
            </div>
          )}

          {/* Collapsible Completed Section */}
          {buckets.completed.length > 0 && (
            <section className="space-y-2">
              <button
                type="button"
                onClick={() => setShowCompleted((v) => !v)}
                className="nv-btn-tertiary w-full justify-between px-2 text-[13px]"
              >
                <span>Completed ({buckets.completed.length})</span>
                {showCompleted ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>
              {showCompleted && (
                <FlatListGroup>
                  {buckets.completed
                    .slice(0, visibleCompletedCount)
                    .map(renderReminderRow)}
                  {buckets.completed.length > visibleCompletedCount && (
                    <div className="p-2">
                      <button
                        type="button"
                        onClick={() => setVisibleCompletedCount((c) => c + 25)}
                        className="nv-btn-tertiary w-full text-[12px] text-[var(--nv-accent-ink)]"
                      >
                        Show {Math.min(25, buckets.completed.length - visibleCompletedCount)} more
                      </button>
                    </div>
                  )}
                </FlatListGroup>
              )}
            </section>
          )}
        </div>
      )}

      {editingRecurring && (
        <RecurringCalendarSheet
          key={`timeline-rec-${editingRecurring.id}`}
          editingRecurring={editingRecurring}
          activeCurrency={activeCurrency}
          onClose={() => setEditingRecurring(null)}
          onCreate={addRecurringEvent}
          onUpdate={updateRecurringEvent}
          onDelete={deleteRecurringEvent}
        />
      )}
    </div>
  );
}

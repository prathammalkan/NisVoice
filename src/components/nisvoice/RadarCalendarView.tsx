"use client";

import React, { useMemo, useState } from "react";
import {
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
} from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  AnimatedAmount,
  FlatListGroup,
  FlatListRow,
  TonalCard,
} from "@/components/nisvoice/shared";
import { formatMoney } from "@/lib/nisvoice/ledger-math";
import type { RecurringEvent, ReminderEntry } from "@/lib/nisvoice/types";

interface RadarCalendarViewProps {
  reminders: ReminderEntry[];
  recurringEvents: RecurringEvent[];
  onToggleReminder: (id: string) => Promise<void>;
  onEditReminder: (rem: ReminderEntry) => void;
  onOpenCreateRecurring: (dayOfMonth: number) => void;
  onInspectRecurring: (ev: RecurringEvent) => void;
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export function RadarCalendarView({
  reminders,
  recurringEvents,
  onToggleReminder,
  onEditReminder,
  onOpenCreateRecurring,
  onInspectRecurring,
}: RadarCalendarViewProps) {
  const { snapshot } = useNisVoice();
  const activeCurrency = snapshot.settings.currency ?? "INR";
  const now = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState(now.getDate());

  const monthLabel = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
  }, [viewYear, viewMonth]);

  const daysInMonth = useMemo(
    () => new Date(viewYear, viewMonth + 1, 0).getDate(),
    [viewYear, viewMonth]
  );

  const leadingEmptyCells = useMemo(() => {
    const jsDay = new Date(viewYear, viewMonth, 1).getDay();
    return (jsDay + 6) % 7;
  }, [viewYear, viewMonth]);

  const remindersByDay = useMemo(() => {
    const map = new Map<number, ReminderEntry[]>();
    for (const rem of reminders) {
      const d = new Date(rem.dueAt);
      if (Number.isNaN(d.getTime())) continue;
      if (d.getFullYear() === viewYear && d.getMonth() === viewMonth) {
        const day = d.getDate();
        const existing = map.get(day) ?? [];
        existing.push(rem);
        map.set(day, existing);
      }
    }
    return map;
  }, [reminders, viewYear, viewMonth]);

  const recurringByDay = useMemo(() => {
    const map = new Map<number, RecurringEvent[]>();
    for (const ev of recurringEvents) {
      const clampedDay = Math.min(ev.dayOfMonth, daysInMonth);
      const existing = map.get(clampedDay) ?? [];
      existing.push(ev);
      map.set(clampedDay, existing);
    }
    return map;
  }, [recurringEvents, daysInMonth]);

  const monthSummary = useMemo(() => {
    let scheduledCount = recurringEvents.length;
    let trialsCount = recurringEvents.filter((r) => r.type === "Trial Exit").length;
    remindersByDay.forEach((list) => {
      const pending = list.filter((r) => !r.completed);
      scheduledCount += pending.length;
      trialsCount += pending.filter((r) => r.kind === "trial_exit").length;
    });
    return { scheduledCount, trialsCount };
  }, [recurringEvents, remindersByDay]);

  const shiftMonth = (delta: number) => {
    const nextDate = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(nextDate.getFullYear());
    setViewMonth(nextDate.getMonth());
    setSelectedDay(1);
  };

  const selectedDayReminders = remindersByDay.get(selectedDay) ?? [];
  const selectedDayRecurring = recurringByDay.get(selectedDay) ?? [];
  const agendaCount = selectedDayReminders.length + selectedDayRecurring.length;

  return (
    <div className="space-y-5" data-testid="schedule-calendar-view">
      {/* Month Summary + Rounded Day Grid */}
      <TonalCard surface="base" radius="lg" padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="nv-label-quiet block">
              <AnimatedAmount value={monthSummary.scheduledCount} /> scheduled
            </span>
            <span className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--nv-warning)]">
              <BellRing className="h-3.5 w-3.5 shrink-0" />
              {monthSummary.trialsCount} trial{monthSummary.trialsCount === 1 ? "" : "s"} · 48h pre-alerts
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="nv-icon-btn"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[96px] text-center text-[13px] font-semibold text-[var(--nv-ink)] whitespace-nowrap">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="nv-icon-btn"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 7-column Calendar Matrix */}
        <div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--nv-muted)] pb-2">
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: leadingEmptyCells }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[44px]" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dayRems = remindersByDay.get(day) ?? [];
              const dayRec = recurringByDay.get(day) ?? [];
              const isSelected = selectedDay === day;
              const isToday =
                now.getFullYear() === viewYear &&
                now.getMonth() === viewMonth &&
                now.getDate() === day;

              const hasTrialOrAmber =
                dayRems.some(
                  (r) => !r.completed && (r.kind === "trial_exit" || r.kind === "warranty_expiry")
                ) ||
                dayRec.some((ev) => ev.type === "Trial Exit" || ev.type === "Warranty");

              const hasCobaltEvent =
                dayRems.some(
                  (r) => !r.completed && r.kind !== "trial_exit" && r.kind !== "warranty_expiry"
                ) ||
                dayRec.some((ev) => ev.type !== "Trial Exit" && ev.type !== "Warranty");

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`nv-press relative mx-auto flex h-11 w-11 min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-full transition-colors ${
                    isSelected
                      ? "bg-[var(--nv-accent)] text-white font-bold"
                      : isToday
                      ? "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)] font-bold"
                      : "hover:bg-[var(--nv-surface-2)] text-[var(--nv-ink)]"
                  }`}
                >
                  <span className="font-mono-num text-[13px] leading-none">
                    {day}
                  </span>
                  {(hasTrialOrAmber || hasCobaltEvent) && (
                    <span className="mt-1 flex items-center gap-0.5">
                      {hasTrialOrAmber && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected ? "bg-amber-200" : "bg-amber-500"
                          }`}
                        />
                      )}
                      {hasCobaltEvent && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected ? "bg-white" : "bg-[var(--nv-accent)]"
                          }`}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </TonalCard>

      {/* Selected Day Agenda (FlatListRow matching Timeline) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div>
            <p className="nv-label-quiet">
              Agenda · {selectedDay} {monthLabel.split(" ")[0]}
            </p>
            <p className="text-[13px] font-medium text-[var(--nv-ink)]">
              {agendaCount} {agendaCount === 1 ? "item" : "items"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCreateRecurring(selectedDay)}
            className="nv-btn-secondary px-3.5 text-[12px] text-[var(--nv-accent-ink)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Recurring
          </button>
        </div>

        {agendaCount === 0 ? (
          <p className="py-6 text-center text-[13px] text-[var(--nv-muted)]">
            No scheduled trials, bills, or reminders on day {selectedDay}.
          </p>
        ) : (
          <FlatListGroup>
            {selectedDayReminders.map((rem) => {
              const timeStr = new Date(rem.dueAt).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              });
              return (
                <FlatListRow
                  key={rem.id}
                  muted={rem.completed}
                  leading={
                    <button
                      type="button"
                      aria-label={`Mark ${rem.title} complete`}
                      onClick={() => void onToggleReminder(rem.id)}
                      className="nv-press -m-2 flex h-11 w-11 items-center justify-center rounded-full"
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors ${
                          rem.completed
                            ? "bg-[var(--nv-success)] text-white"
                            : "bg-[var(--nv-surface-2)]"
                        }`}
                      >
                        {rem.completed && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  }
                  title={
                    <span className={rem.completed ? "line-through" : ""}>
                      {rem.title}
                    </span>
                  }
                  subtitle={
                    <span className="font-mono-num">
                      {timeStr} · {rem.kind === "trial_exit" ? "Trial Alert · 48h pre-alert" : rem.kind}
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
            })}

            {selectedDayRecurring.map((ev) => (
              <FlatListRow
                key={ev.id}
                leading={
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
                    <Clock className="h-4 w-4" />
                  </span>
                }
                title={ev.title}
                subtitle={
                  <span>
                    Monthly · {ev.type}
                    {ev.autopayMode ? ` · ${ev.autopayMode.toUpperCase()}` : ""}
                  </span>
                }
                trailing={
                  <div className="flex items-center gap-1.5">
                    {ev.amount && (
                      <span className="font-mono-num text-[14px] font-bold text-[var(--nv-ink)]">
                        {formatMoney(ev.amount, activeCurrency)}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Edit recurring ${ev.title}`}
                      onClick={() => onInspectRecurring(ev)}
                      className="nv-icon-btn"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                }
              />
            ))}
          </FlatListGroup>
        )}
      </section>
    </div>
  );
}

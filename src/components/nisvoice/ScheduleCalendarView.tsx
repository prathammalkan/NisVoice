"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  X,
} from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  AnimatedAmount,
  FlatListGroup,
  FlatListRow,
  TonalCard,
} from "@/components/nisvoice/shared";
import { formatMoney, formatRecurringTypeLabel } from "@/lib/nisvoice/ledger-math";
import {
  CURRENCY_META,
  type PaymentMode,
  type RecurringCadence,
  type RecurringEvent,
  type RecurringEventType,
  type ReminderEntry,
} from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";
import { hideMobileKeyboard } from "@/lib/nisvoice/use-mobile-keyboard";
import { SegmentedControl } from "@/components/nisvoice/shared";

interface ScheduleCalendarViewProps {
  reminders: ReminderEntry[];
  recurringEvents: RecurringEvent[];
  onToggleReminder: (id: string) => Promise<void>;
  onEditReminder: (rem: ReminderEntry) => void;
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const RECURRING_TYPES: RecurringEventType[] = [
  "Trial Exit",
  "Subscription",
  "Warranty",
  "EMI / Bill",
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

function recurringMatchesCalendarMonth(ev: RecurringEvent, viewMonthIndex: number): boolean {
  if (ev.cadence !== "yearly") return true;
  if (typeof ev.monthOfYear === "number" && Number.isFinite(ev.monthOfYear)) {
    const clamped = Math.max(1, Math.min(12, Math.trunc(ev.monthOfYear)));
    return clamped - 1 === viewMonthIndex;
  }
  const created = ev.createdAt ? new Date(ev.createdAt) : null;
  if (created && !Number.isNaN(created.getTime())) {
    return created.getMonth() === viewMonthIndex;
  }
  return viewMonthIndex === 0;
}

export function ScheduleCalendarView({
  reminders,
  recurringEvents,
  onToggleReminder,
  onEditReminder,
}: ScheduleCalendarViewProps) {
  const { snapshot, addRecurringEvent, updateRecurringEvent, deleteRecurringEvent } = useNisVoice();
  const activeCurrency = snapshot.settings.currency ?? "INR";
  const now = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const [recurringModal, setRecurringModal] = useState<{
    open: boolean;
    dayOfMonth?: number;
    editingRecurring?: RecurringEvent | null;
  }>({ open: false });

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
      if (!recurringMatchesCalendarMonth(ev, viewMonth)) continue;
      const clampedDay = Math.min(ev.dayOfMonth, daysInMonth);
      const existing = map.get(clampedDay) ?? [];
      existing.push(ev);
      map.set(clampedDay, existing);
    }
    return map;
  }, [recurringEvents, daysInMonth, viewMonth]);

  const monthSummary = useMemo(() => {
    let scheduledCount = 0;
    let trialsCount = 0;
    recurringByDay.forEach((list) => {
      scheduledCount += list.length;
      trialsCount += list.filter((r) => r.type === "Trial Exit").length;
    });
    remindersByDay.forEach((list) => {
      const pending = list.filter((r) => !r.completed);
      scheduledCount += pending.length;
      trialsCount += pending.filter((r) => r.kind === "trial_exit").length;
    });
    return { scheduledCount, trialsCount };
  }, [recurringByDay, remindersByDay]);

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
            onClick={() =>
              setRecurringModal({ open: true, dayOfMonth: selectedDay })
            }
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
                    {ev.cadence === "yearly" ? "Yearly" : "Monthly"} ·{" "}
                    {formatRecurringTypeLabel(ev.type)}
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
                      onClick={() =>
                        setRecurringModal({
                          open: true,
                          editingRecurring: ev,
                        })
                      }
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

      {recurringModal.open && (
        <RecurringCalendarSheet
          key={
            recurringModal.editingRecurring
              ? `rec-${recurringModal.editingRecurring.id}`
              : `new-${viewMonth + 1}-${recurringModal.dayOfMonth ?? selectedDay}`
          }
          initialDayOfMonth={recurringModal.dayOfMonth}
          initialMonthOfYear={viewMonth + 1}
          editingRecurring={recurringModal.editingRecurring ?? null}
          activeCurrency={activeCurrency}
          onClose={() => setRecurringModal({ open: false })}
          onCreate={addRecurringEvent}
          onUpdate={updateRecurringEvent}
          onDelete={deleteRecurringEvent}
        />
      )}
    </div>
  );
}

export function RecurringCalendarSheet({
  initialDayOfMonth,
  initialMonthOfYear,
  editingRecurring,
  activeCurrency,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: {
  initialDayOfMonth?: number;
  initialMonthOfYear?: number;
  editingRecurring: RecurringEvent | null;
  activeCurrency: keyof typeof CURRENCY_META;
  onClose: () => void;
  onCreate: (ev: Omit<RecurringEvent, "id" | "createdAt">) => Promise<RecurringEvent>;
  onUpdate: (ev: RecurringEvent) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const curSymbol = CURRENCY_META[activeCurrency]?.symbol.trim() ?? "₹";
  const isInspecting = Boolean(editingRecurring);
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);

  const [recTitle, setRecTitle] = useState(editingRecurring?.title ?? "");
  const [recType, setRecType] = useState<RecurringEventType>(
    editingRecurring?.type ?? "Trial Exit"
  );
  const [recCadence, setRecCadence] = useState<RecurringCadence>(
    editingRecurring?.cadence ?? "monthly"
  );
  const [recMonth, setRecMonth] = useState<number>(
    editingRecurring?.monthOfYear ?? initialMonthOfYear ?? new Date().getMonth() + 1
  );
  const [recDay, setRecDay] = useState(
    String(
      editingRecurring?.dayOfMonth ?? initialDayOfMonth ?? new Date().getDate()
    )
  );
  const [recAmount, setRecAmount] = useState(
    editingRecurring?.amount ? String(editingRecurring.amount) : ""
  );
  const [recAutopay, setRecAutopay] = useState<PaymentMode>(
    editingRecurring?.autopayMode ?? "upi"
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cadenceLabel = recCadence === "yearly" ? "Yearly Alert" : "Monthly Alert";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    void hideMobileKeyboard();
    const cleanRecTitle = recTitle.trim();
    if (!cleanRecTitle) {
      setError("Title cannot be empty.");
      return;
    }
    const parsedDay = Math.min(31, Math.max(1, Number(recDay) || 1));
    const parsedAmt = Number(recAmount);
    const monthOfYearPayload = recCadence === "yearly" ? recMonth : undefined;
    setSaving(true);
    try {
      if (isInspecting && editingRecurring) {
        await onUpdate({
          ...editingRecurring,
          title: cleanRecTitle,
          type: recType,
          cadence: recCadence,
          monthOfYear: monthOfYearPayload,
          dayOfMonth: parsedDay,
          amount: Number.isFinite(parsedAmt) && parsedAmt > 0 ? parsedAmt : undefined,
          autopayMode: recAutopay,
        });
      } else {
        await onCreate({
          title: cleanRecTitle,
          type: recType,
          cadence: recCadence,
          monthOfYear: monthOfYearPayload,
          dayOfMonth: parsedDay,
          amount: Number.isFinite(parsedAmt) && parsedAmt > 0 ? parsedAmt : undefined,
          autopayMode: recAutopay,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isInspecting ? "Recurring Alert Details" : "New Recurring Entry"}
      data-testid="calendar-recurring-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[95dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.02em]">
              {cadenceLabel}
            </h2>
            <p className="nv-meta-quiet">
              {recType === "Trial Exit" || recType === "Subscription"
                ? "Alerts set for 48h & 12h before each cycle"
                : "Alerts set for 24h & 2h before each cycle"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recurring sheet"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-3.5">
            <div>
              <p className="nv-label-quiet block mb-1.5">Repeat Cadence</p>
              <SegmentedControl
                ariaLabel="Repeat cadence"
                surface="sheet"
                size="sm"
                value={recCadence}
                onChange={setRecCadence}
                options={[
                  { id: "monthly", label: "Monthly" },
                  { id: "yearly", label: "Yearly" },
                ]}
              />
            </div>

            {recCadence === "yearly" && (
              <div>
                <label htmlFor="nv-rec-month" className="nv-label-quiet block mb-1.5">
                  Month
                </label>
                <select
                  id="nv-rec-month"
                  aria-label="Month of year"
                  value={recMonth}
                  onChange={(e) => setRecMonth(Number(e.target.value))}
                  className="nv-input w-full px-3 py-2.5 text-[13px]"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="nv-rec-title" className="nv-label-quiet block mb-1.5">
                Recurring Alert Title
              </label>
              <input
                id="nv-rec-title"
                type="text"
                enterKeyHint="next"
                aria-label="Recurring alert title"
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                placeholder="e.g., iCloud+ Auto-Renewal or Home Rent"
                className="nv-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="nv-rec-type" className="nv-label-quiet block mb-1.5">
                  Type
                </label>
                <select
                  id="nv-rec-type"
                  aria-label="Alert type"
                  value={recType}
                  onChange={(e) => setRecType(e.target.value as RecurringEventType)}
                  className="nv-input w-full px-2.5 py-2.5 text-[12px]"
                >
                  {RECURRING_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {formatRecurringTypeLabel(t)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nv-rec-day" className="nv-label-quiet block mb-1.5">
                  Day
                </label>
                <input
                  id="nv-rec-day"
                  type="number"
                  enterKeyHint="next"
                  aria-label="Day of month"
                  min={1}
                  max={31}
                  value={recDay}
                  onChange={(e) => setRecDay(e.target.value)}
                  className="nv-input font-mono-num w-full px-3 py-2.5 text-[13px]"
                />
              </div>
              <div>
                <label htmlFor="nv-rec-amt" className="nv-label-quiet block mb-1.5">
                  Amount ({curSymbol})
                </label>
                <input
                  id="nv-rec-amt"
                  type="number"
                  enterKeyHint="done"
                  aria-label="Amount"
                  min={0}
                  step="any"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value)}
                  placeholder="Optional"
                  className="nv-input font-mono-num w-full px-3 py-2.5 text-[13px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="nv-rec-mode" className="nv-label-quiet block mb-1.5">
                Payment Method
              </label>
              <select
                id="nv-rec-mode"
                aria-label="Payment method"
                value={recAutopay}
                onChange={(e) => setRecAutopay(e.target.value as PaymentMode)}
                className="nv-input w-full px-3 py-2.5 text-[13px]"
              >
                <option value="upi">UPI Autopay</option>
                <option value="card">Card</option>
                <option value="bank">Bank Mandate</option>
                <option value="other">Manual</option>
              </select>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[16px] bg-[var(--nv-danger-soft)] px-3.5 py-2.5 text-[12px] font-medium text-[var(--nv-danger)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="shrink-0 flex items-center gap-2 px-5 pt-2 pb-3">
            {isInspecting && editingRecurring ? (
              <>
                <button
                  type="button"
                  data-testid="delete-recurring-entry-btn"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      void hideMobileKeyboard();
                      await onDelete(editingRecurring.id);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="nv-btn-tertiary px-3.5 text-[13px] text-[var(--nv-danger)]"
                >
                  Delete {cadenceLabel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="nv-btn-primary flex-1 px-5 text-[14px]"
                >
                  <Check className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </>
            ) : (
              <button
                type="submit"
                disabled={saving}
                className="nv-btn-primary w-full px-5 text-[14px]"
              >
                <Check className="h-4 w-4" />
                {saving ? "Saving..." : `Save ${cadenceLabel}`}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

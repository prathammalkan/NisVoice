"use client";

import React, { useState } from "react";
import { AlertCircle, Check, X } from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { SegmentedControl } from "@/components/nisvoice/shared";
import { computeAlertOffsets } from "@/lib/nisvoice/parser";
import {
  CURRENCY_META,
  type PaymentMode,
  type RecurringEvent,
  type RecurringEventType,
  type ReminderKind,
} from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

export type ScheduleCreateMode = "alert" | "recurring";

interface ScheduleCreateSheetProps {
  open: boolean;
  initialMode?: ScheduleCreateMode;
  initialDayOfMonth?: number;
  editingRecurring?: RecurringEvent | null;
  onClose: () => void;
  onDeleteRecurring?: (id: string) => Promise<void>;
}

const RECURRING_TYPES: RecurringEventType[] = [
  "Trial Exit",
  "Subscription",
  "Warranty",
  "EMI / Bill",
];

function defaultDueInputValue(): string {
  const d = new Date(Date.now() + 86_400_000);
  d.setHours(18, 0, 0, 0);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}T18:00`;
}

export function ScheduleCreateSheet({
  open,
  initialMode = "alert",
  initialDayOfMonth,
  editingRecurring = null,
  onClose,
  onDeleteRecurring,
}: ScheduleCreateSheetProps) {
  if (!open) return null;
  const key = editingRecurring
    ? `rec-${editingRecurring.id}`
    : `new-${initialMode}-${initialDayOfMonth ?? "x"}`;
  return (
    <ScheduleCreateSheetInner
      key={key}
      initialMode={editingRecurring ? "recurring" : initialMode}
      initialDayOfMonth={initialDayOfMonth}
      editingRecurring={editingRecurring}
      onClose={onClose}
      onDeleteRecurring={onDeleteRecurring}
    />
  );
}

function ScheduleCreateSheetInner({
  initialMode,
  initialDayOfMonth,
  editingRecurring,
  onClose,
  onDeleteRecurring,
}: Omit<ScheduleCreateSheetProps, "open">) {
  const { snapshot, saveDrop, addRecurringEvent } = useNisVoice();
  const activeCurrency = snapshot.settings.currency ?? "INR";
  const curSymbol = CURRENCY_META[activeCurrency]?.symbol.trim() ?? "₹";

  const [mode, setMode] = useState<ScheduleCreateMode>(initialMode ?? "alert");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One-time alert state
  const [alertTitle, setAlertTitle] = useState("");
  const [alertKind, setAlertKind] = useState<ReminderKind>("trial_exit");
  const [alertDueAt, setAlertDueAt] = useState(defaultDueInputValue);

  // Monthly recurring state
  const [recTitle, setRecTitle] = useState(editingRecurring?.title ?? "");
  const [recType, setRecType] = useState<RecurringEventType>(
    editingRecurring?.type ?? "Trial Exit"
  );
  const [recDay, setRecDay] = useState(
    String(editingRecurring?.dayOfMonth ?? initialDayOfMonth ?? new Date().getDate())
  );
  const [recAmount, setRecAmount] = useState(
    editingRecurring?.amount ? String(editingRecurring.amount) : ""
  );
  const [recAutopay, setRecAutopay] = useState<PaymentMode>(
    editingRecurring?.autopayMode ?? "upi"
  );

  const isInspectingRecurring = Boolean(editingRecurring);
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "alert") {
      const cleanTitle = alertTitle.trim();
      if (!cleanTitle) {
        setError("Alert title cannot be empty.");
        return;
      }
      const parsedDue = new Date(alertDueAt);
      if (Number.isNaN(parsedDue.getTime())) {
        setError("Choose a valid due date and time.");
        return;
      }
      setSaving(true);
      try {
        await saveDrop(
          cleanTitle,
          [
            {
              kind: "reminder",
              title: cleanTitle,
              reminderKind: alertKind,
              dueAt: parsedDue.toISOString(),
              duePrecision: "exact_time",
              alertOffsetsHours: computeAlertOffsets(alertKind, "exact_time"),
              confidence: 1,
              rawClause: cleanTitle,
            },
          ],
          "text"
        );
        onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    const cleanRecTitle = recTitle.trim();
    if (!cleanRecTitle) {
      setError("Title cannot be empty.");
      return;
    }
    const parsedDay = Math.min(31, Math.max(1, Number(recDay) || 1));
    const parsedAmt = Number(recAmount);
    setSaving(true);
    try {
      await addRecurringEvent({
        title: cleanRecTitle,
        type: recType,
        dayOfMonth: parsedDay,
        amount: Number.isFinite(parsedAmt) && parsedAmt > 0 ? parsedAmt : undefined,
        autopayMode: recAutopay,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isInspectingRecurring ? "Recurring Alert Details" : "New Schedule Entry"}
      data-testid="schedule-create-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.02em]">
              {isInspectingRecurring ? "Monthly Alert" : "New Schedule Alert"}
            </h2>
            <p className="nv-meta-quiet">
              {isInspectingRecurring
                ? "Manage recurring monthly reminder"
                : "Create an alert without touching Capture"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule sheet"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-4">
            {!isInspectingRecurring && (
              <SegmentedControl
                ariaLabel="Schedule entry cadence"
                surface="sheet"
                size="sm"
                value={mode}
                onChange={(next) => {
                  setMode(next);
                  setError(null);
                }}
                options={[
                  { id: "alert", label: "One-Time Alert" },
                  { id: "recurring", label: "Monthly Recurring" },
                ]}
              />
            )}

            {mode === "alert" && !isInspectingRecurring ? (
              <div className="space-y-3.5">
                <div>
                  <label htmlFor="nv-sch-title" className="nv-label-quiet block mb-1.5">
                    Alert Title
                  </label>
                  <input
                    id="nv-sch-title"
                    type="text"
                    value={alertTitle}
                    onChange={(e) => setAlertTitle(e.target.value)}
                    placeholder="Cancel Netflix trial, Pay electricity bill..."
                    className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                  />
                </div>

                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="nv-sch-kind" className="nv-label-quiet block mb-1.5">
                      Kind
                    </label>
                    <select
                      id="nv-sch-kind"
                      value={alertKind}
                      onChange={(e) => setAlertKind(e.target.value as ReminderKind)}
                      className="nv-input w-full px-3 py-2.5 text-[13px]"
                    >
                      <option value="trial_exit">Trial Alert</option>
                      <option value="bill_due">Bill / EMI Due</option>
                      <option value="warranty_expiry">Warranty</option>
                      <option value="task">Task Reminder</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="nv-sch-due" className="nv-label-quiet block mb-1.5">
                      Due Date &amp; Time
                    </label>
                    <input
                      id="nv-sch-due"
                      type="datetime-local"
                      value={alertDueAt}
                      onChange={(e) => setAlertDueAt(e.target.value)}
                      className="nv-input font-mono-num w-full px-2.5 py-2.5 text-[12px]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label htmlFor="nv-rec-title" className="nv-label-quiet block mb-1.5">
                    Recurring Alert Title
                  </label>
                  <input
                    id="nv-rec-title"
                    type="text"
                    aria-label="Recurring alert title"
                    readOnly={isInspectingRecurring}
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
                      disabled={isInspectingRecurring}
                      value={recType}
                      onChange={(e) => setRecType(e.target.value as RecurringEventType)}
                      className="nv-input w-full px-2.5 py-2.5 text-[12px]"
                    >
                      {RECURRING_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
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
                      aria-label="Day of month"
                      readOnly={isInspectingRecurring}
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
                      aria-label="Amount"
                      readOnly={isInspectingRecurring}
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
                    disabled={isInspectingRecurring}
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
              </div>
            )}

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

          <div className="shrink-0 space-y-1.5 px-5 pt-2 pb-3">
            {isInspectingRecurring && editingRecurring && onDeleteRecurring ? (
              <>
                <button
                  type="button"
                  data-testid="delete-recurring-entry-btn"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onDeleteRecurring(editingRecurring.id);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="nv-btn-tertiary w-full text-[13px] text-[var(--nv-danger)]"
                >
                  Delete Monthly Alert
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="nv-btn-primary w-full px-5 text-[14px]"
                >
                  Done
                </button>
              </>
            ) : (
              <button
                type="submit"
                disabled={saving}
                className="nv-btn-primary w-full px-5 text-[14px]"
              >
                <Check className="h-4 w-4" />
                {saving
                  ? "Saving..."
                  : mode === "recurring"
                  ? "Save Monthly Alert"
                  : "Save Alert"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, Hash, X } from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  AnimatedAmount,
  NumericKeypad,
  SegmentedControl,
} from "@/components/nisvoice/shared";
import { computeAmountDisplayFontClass } from "@/components/nisvoice/shared/motion-utils";
import {
  CALENDAR_MONTH_NAMES,
  formatRecurringTypeLabel,
  RECURRING_EVENT_TYPES,
  reminderKindToRecurringType,
} from "@/lib/nisvoice/ledger-math";
import { computeAlertOffsets } from "@/lib/nisvoice/parser";
import {
  CURRENCY_META,
  type IouDirection,
  type PaymentMode,
  type RecurringEventType,
  type ReminderKind,
  type SpendCategory,
} from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";
import {
  hideMobileKeyboard,
  useMobileKeyboardOpen,
} from "@/lib/nisvoice/use-mobile-keyboard";

export type QuickEntryKind = "spend" | "alert" | "note" | "split";

interface QuickAmountSheetProps {
  open: boolean;
  initialKind?: QuickEntryKind;
  onClose: () => void;
}

const KIND_OPTIONS: ReadonlyArray<{ id: QuickEntryKind; label: string }> = [
  { id: "spend", label: "Spend" },
  { id: "split", label: "Split" },
  { id: "alert", label: "Alert" },
  { id: "note", label: "Note" },
];

const QUICK_CATEGORIES: ReadonlyArray<{
  id: SpendCategory;
  label: string;
}> = [
  { id: "Food & Dining", label: "Food" },
  { id: "Transport & Fuel", label: "Transport" },
  { id: "Groceries", label: "Groceries" },
  { id: "Shopping", label: "Shopping" },
  { id: "Bills & Utilities", label: "Bills" },
  { id: "Health & Meds", label: "Health" },
  { id: "Other", label: "Other" },
];

function inferQuickCategory(text: string): SpendCategory {
  const lower = text.toLowerCase();
  if (/coffee|chai|tea|lunch|dinner|breakfast|food|snack|meal/.test(lower)) {
    return "Food & Dining";
  }
  if (/grocery|groceries|zepto|blinkit|milk|veggie/.test(lower)) {
    return "Groceries";
  }
  if (/cab|uber|ola|auto|metro|bus|train|petrol|fuel|parking|toll/.test(lower)) {
    return "Transport & Fuel";
  }
  if (/bill|rent|wifi|recharge|electricity|water|emi|netflix|spotify/.test(lower)) {
    return "Bills & Utilities";
  }
  if (/med|doctor|pharmacy|clinic|gym|health/.test(lower)) {
    return "Health & Meds";
  }
  if (/shop|amazon|flipkart|clothes|shoes|gift/.test(lower)) {
    return "Shopping";
  }
  return "Other";
}

function defaultDueInputValue(): string {
  const d = new Date(Date.now() + 86_400_000);
  d.setHours(18, 0, 0, 0);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}T18:00`;
}

function parseNoteTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const token of raw.split(/[\s,]+/)) {
    const cleaned = token.replace(/^#+/, "").trim().toLowerCase();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags;
}

export function QuickAmountSheet({
  open,
  initialKind = "spend",
  onClose,
}: QuickAmountSheetProps) {
  if (!open) return null;
  return (
    <QuickAmountSheetInner
      key={`quick-amount-${initialKind}`}
      initialKind={initialKind}
      onClose={onClose}
    />
  );
}

function QuickAmountSheetInner({
  initialKind,
  onClose,
}: {
  initialKind: QuickEntryKind;
  onClose: () => void;
}) {
  const { snapshot, saveDrop, addRecurringEvent } = useNisVoice();
  const activeCurrency = snapshot.settings.currency ?? "INR";
  const curSymbol = CURRENCY_META[activeCurrency]?.symbol.trim() ?? "₹";

  const [kind, setKind] = useState<QuickEntryKind>(initialKind);
  const [amountStr, setAmountStr] = useState("0");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Spend fields
  const [note, setNote] = useState("");
  const [categoryOverride, setCategoryOverride] = useState<SpendCategory | null>(
    null
  );

  // Split fields
  const [person, setPerson] = useState("");
  const [iouDirection, setIouDirection] = useState<IouDirection>("owed_to_me");
  const [splitNote, setSplitNote] = useState("");

  // Alert fields (supports both one-time ReminderEntry and recurring Monthly/Yearly RecurringEvent)
  const [alertTitle, setAlertTitle] = useState("");
  const [alertKind, setAlertKind] = useState<ReminderKind>("trial_exit");
  const [alertDueAt, setAlertDueAt] = useState(defaultDueInputValue);
  const [alertRepeat, setAlertRepeat] = useState<"once" | "monthly" | "yearly">("once");
  const [alertRecurringType, setAlertRecurringType] = useState<RecurringEventType>("Trial Exit");
  const [alertDayOfMonth, setAlertDayOfMonth] = useState(() =>
    String(new Date().getDate())
  );
  const [alertMonthOfYear, setAlertMonthOfYear] = useState(
    () => new Date().getMonth() + 1
  );
  const [alertRecurringAmount, setAlertRecurringAmount] = useState("");
  const [alertAutopayMode, setAlertAutopayMode] = useState<PaymentMode>("upi");

  // Note fields
  const [noteContent, setNoteContent] = useState("");
  const [noteTags, setNoteTags] = useState("");

  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const keyboardOpen = useMobileKeyboardOpen();

  const handleDigit = useCallback((digit: string) => {
    setError(null);
    setAmountStr((prev) => {
      if (prev === "0") return digit;
      if (prev.length >= 10) return prev;
      if (prev.includes(".")) {
        const [, decimals = ""] = prev.split(".");
        if (decimals.length >= 2) return prev;
      }
      return prev + digit;
    });
  }, []);

  const handleDecimal = useCallback(() => {
    setError(null);
    setAmountStr((prev) => (prev.includes(".") ? prev : `${prev}.`));
  }, []);

  const handleBackspace = useCallback(() => {
    setError(null);
    setAmountStr((prev) => {
      if (prev.length <= 1) return "0";
      return prev.slice(0, -1);
    });
  }, []);

  const numericValue = Number.parseFloat(amountStr);
  const validAmount = Number.isFinite(numericValue) && numericValue > 0;
  const roundedAmount = Math.round(numericValue * 100) / 100;
  const effectiveCategory = categoryOverride ?? inferQuickCategory(note);

  const handleConfirm = useCallback(async () => {
    if (saving) return;
    setError(null);
    void hideMobileKeyboard();

    if (kind === "spend") {
      if (!validAmount) return;
      setSaving(true);
      try {
        const cleanTitle = note.trim() || "Quick spend";
        const rawClause = `Paid ${curSymbol}${roundedAmount} ${cleanTitle}`;
        await saveDrop(
          rawClause,
          [
            {
              kind: "spend",
              title: cleanTitle,
              amount: roundedAmount,
              currency: activeCurrency,
              direction: "expense",
              category: effectiveCategory,
              paymentMode: "upi",
              occurredAt: new Date().toISOString(),
              confidence: 1,
              rawClause,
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

    if (kind === "split") {
      if (!validAmount) {
        setError("Enter an amount greater than 0.");
        return;
      }
      const cleanPerson = person.trim();
      if (!cleanPerson) {
        setError("Enter a friend's name.");
        return;
      }
      const cleanNote = splitNote.trim() || "Shared split";
      const rawClause = `${cleanPerson} ${
        iouDirection === "owed_to_me" ? "owes me" : "owed"
      } ${curSymbol}${roundedAmount} ${cleanNote}`;
      setSaving(true);
      try {
        await saveDrop(
          rawClause,
          [
            {
              kind: "iou",
              person: cleanPerson,
              direction: iouDirection,
              amount: roundedAmount,
              currency: activeCurrency,
              note: cleanNote,
              confidence: 1,
              rawClause,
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

    if (kind === "alert") {
      const cleanTitle = alertTitle.trim();
      if (!cleanTitle) {
        setError("Alert title cannot be empty.");
        return;
      }
      if (alertRepeat !== "once") {
        const parsedDay = Math.min(31, Math.max(1, Number(alertDayOfMonth) || 1));
        const parsedAmt = Number(alertRecurringAmount);
        setSaving(true);
        try {
          await addRecurringEvent({
            title: cleanTitle,
            type: alertRecurringType,
            cadence: alertRepeat,
            monthOfYear: alertRepeat === "yearly" ? alertMonthOfYear : undefined,
            dayOfMonth: parsedDay,
            amount: Number.isFinite(parsedAmt) && parsedAmt > 0 ? parsedAmt : undefined,
            autopayMode: alertAutopayMode,
          });
          onClose();
        } finally {
          setSaving(false);
        }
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

    const cleanContent = noteContent.trim();
    if (!cleanContent) {
      setError("Note content cannot be empty.");
      return;
    }
    const tags = parseNoteTags(noteTags);
    setSaving(true);
    try {
      await saveDrop(
        cleanContent,
        [
          {
            kind: "note",
            content: cleanContent,
            tags,
            confidence: 1,
            rawClause: cleanContent,
          },
        ],
        "text"
      );
      onClose();
    } finally {
      setSaving(false);
    }
  }, [
    activeCurrency,
    addRecurringEvent,
    alertAutopayMode,
    alertDayOfMonth,
    alertDueAt,
    alertKind,
    alertMonthOfYear,
    alertRecurringAmount,
    alertRecurringType,
    alertRepeat,
    alertTitle,
    curSymbol,
    effectiveCategory,
    iouDirection,
    kind,
    note,
    noteContent,
    noteTags,
    onClose,
    person,
    roundedAmount,
    saveDrop,
    saving,
    splitNote,
    validAmount,
  ]);

  useEffect(() => {
    const isNumericKind = kind === "spend" || kind === "split";
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") {
        if (e.key === "Enter" && activeTag === "INPUT") {
          e.preventDefault();
          void handleConfirm();
        }
        return;
      }
      if (!isNumericKind) return;
      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === ".") {
        e.preventDefault();
        handleDecimal();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Enter" && validAmount) {
        e.preventDefault();
        void handleConfirm();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBackspace, handleConfirm, handleDecimal, handleDigit, kind, validAmount]);

  const numeralSizeClass = computeAmountDisplayFontClass(amountStr);
  const needsAmount = kind === "spend" || kind === "split";
  const showKeypad = needsAmount && !keyboardOpen;
  const saveDisabled = saving || (kind === "spend" && !validAmount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Amount entry"
      data-testid="quick-amount-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onPointerDown={(e) => {
        e.currentTarget.dataset.pointerDownInside =
          e.target !== e.currentTarget ? "1" : "0";
      }}
      onClick={(e) => {
        const fromInside = e.currentTarget.dataset.pointerDownInside === "1";
        delete e.currentTarget.dataset.pointerDownInside;
        if (e.target === e.currentTarget && !fromInside) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[95dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 pt-3.5 pb-1.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
              <Hash className="h-3.5 w-3.5" />
            </span>
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.01em]">
              Quick Amount
            </h2>
            {needsAmount && (
              <span className="rounded-full bg-[var(--nv-surface-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--nv-muted)]">
                {activeCurrency}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Amount"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleConfirm();
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
        {/* Scrollable Middle Area */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2 space-y-2.5">
          <SegmentedControl
            ariaLabel="Quick entry type"
            surface="sheet"
            size="sm"
            value={kind}
            onChange={(next) => {
              setKind(next);
              setError(null);
            }}
            options={KIND_OPTIONS}
          />

          {needsAmount && (
            <div className="pt-0.5 text-center space-y-1">
              <AnimatedAmount
                testId="quick-amount-display"
                ariaLabel="Quick entry amount"
                value={Number.isFinite(numericValue) ? numericValue : 0}
                currency={activeCurrency}
                className={`font-mono-num font-bold tracking-[-0.03em] leading-none text-[var(--nv-ink)] ${numeralSizeClass}`}
              />
              {!showKeypad && (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      if (document.activeElement instanceof HTMLElement) {
                        document.activeElement.blur();
                      }
                      void hideMobileKeyboard();
                    }}
                    className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-accent-ink)]"
                  >
                    Show Keypad
                  </button>
                </div>
              )}
            </div>
          )}

          {kind === "spend" && (
            <div className="space-y-3">
              <input
                type="text"
                aria-label="Optional spend note"
                enterKeyHint="done"
                maxLength={80}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Coffee, groceries, cab (optional)"
                className="nv-input w-full px-3.5 py-2.5 text-center text-[13px]"
              />

              <div className="flex items-center justify-start gap-1.5 overflow-x-auto no-scrollbar">
                {QUICK_CATEGORIES.map((cat) => {
                  const active = effectiveCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryOverride(cat.id)}
                      className={`nv-press min-h-[44px] shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                        active
                          ? "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]"
                          : "bg-[var(--nv-surface-2)] text-[var(--nv-muted)]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {kind === "split" && (
            <div className="space-y-2.5">
              <input
                type="text"
                aria-label="Friend name"
                enterKeyHint="next"
                maxLength={60}
                value={person}
                onChange={(e) => {
                  setPerson(e.target.value);
                  setError(null);
                }}
                placeholder="Friend's name (e.g., Aman)"
                className="nv-input w-full px-3.5 py-2.5 text-[13px]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Split direction"
                  value={iouDirection}
                  onChange={(e) =>
                    setIouDirection(e.target.value as IouDirection)
                  }
                  className="nv-input px-3 py-2 text-[12px] font-medium"
                >
                  <option value="owed_to_me">They owe you</option>
                  <option value="i_owe">You owe them</option>
                </select>
                <input
                  type="text"
                  aria-label="Split note"
                  enterKeyHint="done"
                  maxLength={80}
                  value={splitNote}
                  onChange={(e) => setSplitNote(e.target.value)}
                  placeholder="Dinner, cab..."
                  className="nv-input px-3 py-2 text-[12px]"
                />
              </div>
            </div>
          )}

          {kind === "alert" && (
            <div className="space-y-3 pt-1">
              <div>
                <label
                  htmlFor="nv-quick-alert-title"
                  className="nv-label-quiet block mb-1.5"
                >
                  Alert Title
                </label>
                <input
                  id="nv-quick-alert-title"
                  type="text"
                  enterKeyHint="done"
                  value={alertTitle}
                  onChange={(e) => {
                    setAlertTitle(e.target.value);
                    setError(null);
                  }}
                  placeholder="Cancel Netflix trial, Pay electricity bill..."
                  className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>

              <div>
                <p className="nv-label-quiet block mb-1.5">Repeat</p>
                <SegmentedControl
                  ariaLabel="Alert repeat cadence"
                  surface="sheet"
                  size="sm"
                  value={alertRepeat}
                  onChange={(next) => {
                    if (alertRepeat === "once" && next !== "once") {
                      setAlertRecurringType(reminderKindToRecurringType(alertKind));
                    }
                    setAlertRepeat(next);
                  }}
                  options={[
                    { id: "once", label: "One-time" },
                    { id: "monthly", label: "Monthly" },
                    { id: "yearly", label: "Yearly" },
                  ]}
                />
              </div>

              {alertRepeat === "once" ? (
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="nv-quick-alert-kind"
                      className="nv-label-quiet block mb-1.5"
                    >
                      Kind
                    </label>
                    <select
                      id="nv-quick-alert-kind"
                      aria-label="Alert Kind"
                      value={alertKind}
                      onChange={(e) =>
                        setAlertKind(e.target.value as ReminderKind)
                      }
                      className="nv-input w-full px-3 py-2.5 text-[13px]"
                    >
                      <option value="trial_exit">Trial Alert</option>
                      <option value="bill_due">Bill / EMI Due</option>
                      <option value="warranty_expiry">Warranty</option>
                      <option value="task">Task Reminder</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="nv-quick-alert-due"
                      className="nv-label-quiet block mb-1.5"
                    >
                      Due Date &amp; Time
                    </label>
                    <input
                      id="nv-quick-alert-due"
                      type="datetime-local"
                      aria-label="Due Date & Time"
                      value={alertDueAt}
                      onChange={(e) => setAlertDueAt(e.target.value)}
                      className="nv-input font-mono-num w-full px-2.5 py-2.5 text-[12px]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="nv-quick-rec-type"
                        className="nv-label-quiet block mb-1.5"
                      >
                        Kind
                      </label>
                      <select
                        id="nv-quick-rec-type"
                        aria-label="Recurring alert kind"
                        value={alertRecurringType}
                        onChange={(e) =>
                          setAlertRecurringType(e.target.value as RecurringEventType)
                        }
                        className="nv-input w-full px-3 py-2.5 text-[13px]"
                      >
                        {RECURRING_EVENT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {formatRecurringTypeLabel(t)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="nv-quick-rec-day"
                        className="nv-label-quiet block mb-1.5"
                      >
                        Day of Month
                      </label>
                      <input
                        id="nv-quick-rec-day"
                        type="number"
                        enterKeyHint="done"
                        aria-label="Repeat day of month"
                        min={1}
                        max={31}
                        value={alertDayOfMonth}
                        onChange={(e) => setAlertDayOfMonth(e.target.value)}
                        className="nv-input font-mono-num w-full px-3 py-2.5 text-[13px]"
                      />
                    </div>
                  </div>

                  {alertRepeat === "yearly" && (
                    <div>
                      <label
                        htmlFor="nv-quick-rec-month"
                        className="nv-label-quiet block mb-1.5"
                      >
                        Month
                      </label>
                      <select
                        id="nv-quick-rec-month"
                        aria-label="Repeat month of year"
                        value={alertMonthOfYear}
                        onChange={(e) => setAlertMonthOfYear(Number(e.target.value))}
                        className="nv-input w-full px-3 py-2.5 text-[13px]"
                      >
                        {CALENDAR_MONTH_NAMES.map((name, idx) => (
                          <option key={name} value={idx + 1}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="nv-quick-rec-amt"
                        className="nv-label-quiet block mb-1.5"
                      >
                        Amount ({curSymbol})
                      </label>
                      <input
                        id="nv-quick-rec-amt"
                        type="number"
                        enterKeyHint="done"
                        aria-label="Recurring amount"
                        min={0}
                        step="any"
                        value={alertRecurringAmount}
                        onChange={(e) => setAlertRecurringAmount(e.target.value)}
                        placeholder="Optional"
                        className="nv-input font-mono-num w-full px-3 py-2.5 text-[13px]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="nv-quick-rec-mode"
                        className="nv-label-quiet block mb-1.5"
                      >
                        Payment Method
                      </label>
                      <select
                        id="nv-quick-rec-mode"
                        aria-label="Recurring payment method"
                        value={alertAutopayMode}
                        onChange={(e) =>
                          setAlertAutopayMode(e.target.value as PaymentMode)
                        }
                        className="nv-input w-full px-3 py-2.5 text-[13px]"
                      >
                        <option value="upi">UPI Autopay</option>
                        <option value="card">Card</option>
                        <option value="bank">Bank Mandate</option>
                        <option value="other">Manual</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {kind === "note" && (
            <div className="space-y-3 pt-1">
              <div>
                <label
                  htmlFor="nv-quick-note-content"
                  className="nv-label-quiet block mb-1.5"
                >
                  Note Content
                </label>
                <textarea
                  id="nv-quick-note-content"
                  rows={3}
                  enterKeyHint="send"
                  value={noteContent}
                  onChange={(e) => {
                    setNoteContent(e.target.value);
                    setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      noteContent.trim().length > 0
                    ) {
                      e.preventDefault();
                      void handleConfirm();
                    }
                  }}
                  placeholder="Gate code, Wi-Fi password, quick idea..."
                  className="nv-input w-full px-3.5 py-2.5 text-[14px] leading-relaxed"
                />
              </div>
              <div>
                <label
                  htmlFor="nv-quick-note-tags"
                  className="nv-label-quiet block mb-1.5"
                >
                  Tags
                </label>
                <input
                  id="nv-quick-note-tags"
                  type="text"
                  enterKeyHint="done"
                  value={noteTags}
                  onChange={(e) => setNoteTags(e.target.value)}
                  placeholder="#home, #code (optional)"
                  className="nv-input w-full px-3.5 py-2.5 text-[13px]"
                />
              </div>
            </div>
          )}

          {showKeypad && (
            <NumericKeypad
              surface="sheet"
              allowDecimal
              onDigit={handleDigit}
              onDecimal={handleDecimal}
              onBackspace={handleBackspace}
              backspaceDisabled={amountStr === "0"}
              testId="quick-amount-keypad"
            />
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

        {/* Footer */}
        <div className="shrink-0 flex items-center gap-2 px-5 pt-2 pb-3">
          <button
            type="button"
            onClick={onClose}
            className="nv-btn-tertiary px-4 text-[13px] text-[var(--nv-muted)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="quick-amount-save-btn"
            disabled={saveDisabled}
            className="nv-btn-primary flex-1 text-[14px]"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { AlertCircle, Check, X } from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  NumericKeypad,
  SegmentedControl,
  formatKeypadAmount,
} from "@/components/nisvoice/shared";
import {
  CURRENCY_META,
  SPEND_CATEGORIES,
  type IouDirection,
  type PaymentMode,
  type SpendCategory,
  type SpendDirection,
} from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

export type MoneyCreateKind = "spend" | "iou";

interface MoneyCreateSheetProps {
  open: boolean;
  initialKind?: MoneyCreateKind;
  onClose: () => void;
}

export function MoneyCreateSheet({
  open,
  initialKind = "spend",
  onClose,
}: MoneyCreateSheetProps) {
  if (!open) return null;
  return <MoneyCreateSheetInner key={initialKind} initialKind={initialKind} onClose={onClose} />;
}

function MoneyCreateSheetInner({
  initialKind,
  onClose,
}: {
  initialKind: MoneyCreateKind;
  onClose: () => void;
}) {
  const { snapshot, saveDrop } = useNisVoice();
  const activeCurrency = snapshot.settings.currency ?? "INR";
  const curSymbol = CURRENCY_META[activeCurrency]?.symbol.trim() ?? "₹";

  const [kind, setKind] = useState<MoneyCreateKind>(initialKind);
  const [amount, setAmount] = useState("");
  const [showKeypad, setShowKeypad] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Spend fields
  const [title, setTitle] = useState("");
  const [direction, setDirection] = useState<SpendDirection>("expense");
  const [category, setCategory] = useState<SpendCategory>("Food & Dining");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("upi");

  // IOU fields
  const [person, setPerson] = useState("");
  const [iouDirection, setIouDirection] = useState<IouDirection>("owed_to_me");
  const [note, setNote] = useState("");

  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);

  const handleKeypad = (input: string) => {
    setError(null);
    setAmount((prev) => formatKeypadAmount(prev, input));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedAmt = Number(amount);
    if (!Number.isFinite(parsedAmt) || parsedAmt < 0.01) {
      setError("Enter an amount of at least 0.01.");
      return;
    }

    const roundedAmt = Math.round(parsedAmt * 100) / 100;

    if (kind === "spend") {
      const cleanTitle = title.trim() || (direction === "income" ? "Income" : "Quick spend");
      setSaving(true);
      try {
        await saveDrop(
          `${direction === "income" ? "Received" : "Paid"} ${roundedAmt} ${cleanTitle}`,
          [
            {
              kind: "spend",
              title: cleanTitle,
              amount: roundedAmt,
              currency: activeCurrency,
              direction,
              category: direction === "income" ? "Income" : category,
              paymentMode,
              occurredAt: new Date().toISOString(),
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

    const cleanPerson = person.trim();
    if (!cleanPerson) {
      setError("Enter a friend's name.");
      return;
    }
    const cleanNote = note.trim() || "Shared split";
    setSaving(true);
    try {
      await saveDrop(
        `${cleanPerson} ${iouDirection === "owed_to_me" ? "owes me" : "owed"} ${roundedAmt} ${cleanNote}`,
        [
          {
            kind: "iou",
            person: cleanPerson,
            direction: iouDirection,
            amount: roundedAmt,
            currency: activeCurrency,
            note: cleanNote,
            confidence: 1,
            rawClause: cleanNote,
          },
        ],
        "text"
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New Money Entry"
      data-testid="money-create-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.02em]">
              New Entry
            </h2>
            <p className="nv-meta-quiet">Saved directly to your device</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new entry sheet"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-4">
            <SegmentedControl
              ariaLabel="Money entry type"
              surface="sheet"
              size="sm"
              value={kind}
              onChange={(next) => {
                setKind(next);
                setError(null);
              }}
              options={[
                { id: "spend", label: "Spend" },
                { id: "iou", label: "Friend Split" },
              ]}
            />

            <div>
              <label htmlFor="nv-money-new-amt" className="nv-label-quiet block mb-1.5">
                Amount ({curSymbol})
              </label>
              <div className="flex items-center gap-2 rounded-[18px] bg-[var(--nv-surface-2)] px-4 py-2">
                <span className="font-mono-num text-[22px] font-semibold text-[var(--nv-muted)]">
                  {curSymbol}
                </span>
                <input
                  id="nv-money-new-amt"
                  type="text"
                  inputMode="none"
                  value={amount}
                  onFocus={() => setShowKeypad(true)}
                  onClick={() => setShowKeypad(true)}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="font-mono-num min-h-[44px] w-full bg-transparent text-[28px] font-bold tracking-[-0.02em] text-[var(--nv-ink)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKeypad((v) => !v)}
                  className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-accent-ink)] shrink-0"
                >
                  {showKeypad ? "Details" : "Keypad"}
                </button>
              </div>
            </div>

            {kind === "spend" ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="nv-money-new-title" className="nv-label-quiet block mb-1.5">
                    Title
                  </label>
                  <input
                    id="nv-money-new-title"
                    type="text"
                    value={title}
                    onFocus={() => setShowKeypad(false)}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Lunch, Coffee, Fuel..."
                    className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                  />
                </div>
                {!showKeypad && (
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      aria-label="Direction"
                      value={direction}
                      onChange={(e) => setDirection(e.target.value as SpendDirection)}
                      className="nv-input px-2.5 py-2 text-[12px]"
                    >
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                    </select>
                    <select
                      aria-label="Category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as SpendCategory)}
                      className="nv-input px-2.5 py-2 text-[12px]"
                    >
                      {SPEND_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Mode"
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                      className="nv-input px-2.5 py-2 text-[12px]"
                    >
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="cash">Cash</option>
                      <option value="bank">Bank</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="nv-money-new-person" className="nv-label-quiet block mb-1.5">
                    Friend
                  </label>
                  <input
                    id="nv-money-new-person"
                    type="text"
                    value={person}
                    onFocus={() => setShowKeypad(false)}
                    onChange={(e) => setPerson(e.target.value)}
                    placeholder="Aman"
                    className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                  />
                </div>
                {!showKeypad && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      aria-label="Split direction"
                      value={iouDirection}
                      onChange={(e) => setIouDirection(e.target.value as IouDirection)}
                      className="nv-input px-3 py-2 text-[13px]"
                    >
                      <option value="owed_to_me">They owe you</option>
                      <option value="i_owe">You owe them</option>
                    </select>
                    <input
                      type="text"
                      aria-label="Split note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Dinner, cab..."
                      className="nv-input px-3 py-2 text-[13px]"
                    />
                  </div>
                )}
              </div>
            )}

            {showKeypad && (
              <NumericKeypad
                testId="money-new-keypad"
                surface="sheet"
                allowDecimal
                onDigit={(d) => handleKeypad(d)}
                onDecimal={() => handleKeypad(".")}
                onBackspace={() => handleKeypad("backspace")}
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

          <div className="shrink-0 px-5 pt-2 pb-3">
            <button
              type="submit"
              disabled={saving}
              className="nv-btn-primary w-full px-5 text-[14px]"
            >
              <Check className="h-4 w-4" />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

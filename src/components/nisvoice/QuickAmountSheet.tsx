"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Hash, X } from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { AnimatedAmount, NumericKeypad } from "@/components/nisvoice/shared";
import { computeAmountDisplayFontClass } from "@/components/nisvoice/shared/motion-utils";
import {
  CURRENCY_META,
  type SpendCategory,
} from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

interface QuickAmountSheetProps {
  open: boolean;
  onClose: () => void;
}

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

export function QuickAmountSheet({ open, onClose }: QuickAmountSheetProps) {
  if (!open) return null;
  return <QuickAmountSheetInner key="quick-amount-active" onClose={onClose} />;
}

function QuickAmountSheetInner({ onClose }: { onClose: () => void }) {
  const { snapshot, saveDrop } = useNisVoice();
  const activeCurrency = snapshot.settings.currency ?? "INR";
  const curSymbol = CURRENCY_META[activeCurrency]?.symbol.trim() ?? "₹";

  const [amountStr, setAmountStr] = useState("0");
  const [note, setNote] = useState("");
  const [categoryOverride, setCategoryOverride] = useState<SpendCategory | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);

  const handleDigit = useCallback((digit: string) => {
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
    setAmountStr((prev) => (prev.includes(".") ? prev : `${prev}.`));
  }, []);

  const handleBackspace = useCallback(() => {
    setAmountStr((prev) => {
      if (prev.length <= 1) return "0";
      return prev.slice(0, -1);
    });
  }, []);

  const numericValue = Number.parseFloat(amountStr);
  const validAmount = Number.isFinite(numericValue) && numericValue > 0;
  const effectiveCategory = categoryOverride ?? inferQuickCategory(note);

  const handleConfirm = useCallback(async () => {
    if (!validAmount || saving) return;
    setSaving(true);
    try {
      const cleanTitle = note.trim() || "Quick spend";
      const rawClause = `Paid ${curSymbol}${numericValue} ${cleanTitle}`;
      await saveDrop(
        rawClause,
        [
          {
            kind: "spend",
            title: cleanTitle,
            amount: numericValue,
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
  }, [
    activeCurrency,
    curSymbol,
    effectiveCategory,
    note,
    numericValue,
    onClose,
    saveDrop,
    saving,
    validAmount,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA") {
        if (e.key === "Enter") {
          e.preventDefault();
          void handleConfirm();
        }
        return;
      }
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
  }, [handleBackspace, handleConfirm, handleDecimal, handleDigit, validAmount]);

  const numeralSizeClass = computeAmountDisplayFontClass(amountStr);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Amount entry"
      data-testid="quick-amount-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[94dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-1">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
              <Hash className="h-3.5 w-3.5" />
            </span>
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.01em]">
              Quick Amount
            </h2>
            <span className="rounded-full bg-[var(--nv-surface-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--nv-muted)]">
              {activeCurrency}
            </span>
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

        {/* Hero Oversized Numeral + Optional Label */}
        <div className="px-5 pt-2 pb-3 space-y-3 text-center">
          <div className="py-2">
            <AnimatedAmount
              testId="quick-amount-display"
              ariaLabel="Quick entry amount"
              value={Number.isFinite(numericValue) ? numericValue : 0}
              currency={activeCurrency}
              className={`font-mono-num font-bold tracking-[-0.03em] leading-none text-[var(--nv-ink)] ${numeralSizeClass}`}
            />
          </div>

          <input
            type="text"
            aria-label="Optional spend note"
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

        {/* Lower Portion: Shared NumericKeypad */}
        <div className="px-5 pb-2">
          <NumericKeypad
            surface="sheet"
            allowDecimal
            onDigit={handleDigit}
            onDecimal={handleDecimal}
            onBackspace={handleBackspace}
            backspaceDisabled={amountStr === "0"}
            testId="quick-amount-keypad"
          />
        </div>

        {/* Footer: Save (Primary) + Back to Capture (Tertiary) */}
        <div className="shrink-0 px-5 pt-2 pb-4 space-y-1">
          <button
            type="button"
            data-testid="quick-amount-save-btn"
            disabled={!validAmount || saving}
            onClick={() => void handleConfirm()}
            className="nv-btn-primary w-full text-[14px]"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="nv-btn-tertiary w-full text-[13px] text-[var(--nv-muted)]"
          >
            Back to Capture
          </button>
        </div>
      </div>
    </div>
  );
}

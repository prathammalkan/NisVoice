"use client";

import React from "react";
import { Delete } from "lucide-react";

export interface NumericKeypadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onDecimal?: () => void;
  allowDecimal?: boolean;
  leftAction?: React.ReactNode;
  disabled?: boolean;
  backspaceDisabled?: boolean;
  surface?: "canvas" | "sheet";
  className?: string;
  testId?: string;
}

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/**
 * Shared borderless tonal numeric keypad (>=56px keys) for PIN entry,
 * EditEntrySheet amount inputs, and Quick Amount mode.
 */
export function NumericKeypad({
  onDigit,
  onBackspace,
  onDecimal,
  allowDecimal = false,
  leftAction,
  disabled = false,
  backspaceDisabled = false,
  surface = "canvas",
  className = "",
  testId = "numeric-keypad",
}: NumericKeypadProps) {
  const keySurfaceClass =
    surface === "sheet"
      ? "bg-[var(--nv-surface-2,#ECEFF5)] dark:bg-[var(--nv-surface-3,#252A36)] text-[var(--nv-ink,#111318)] dark:text-[var(--nv-ink,#F4F6FA)] active:bg-[var(--nv-surface-3,#DCE1EC)] dark:active:bg-white/15"
      : "bg-[var(--nv-surface-1,#FFFFFF)] dark:bg-[var(--nv-surface-2,#1D212B)] text-[var(--nv-ink,#111318)] dark:text-[var(--nv-ink,#F4F6FA)] active:bg-[var(--nv-surface-2,#E6EBF3)] dark:active:bg-white/15";

  const keyBaseClass = `nv-press font-mono-num flex min-h-[56px] h-14 [@media(max-height:500px)]:min-h-[44px] [@media(max-height:500px)]:h-11 items-center justify-center rounded-[20px] border-0 text-[23px] [@media(max-height:500px)]:text-[18px] font-semibold select-none disabled:opacity-45 disabled:cursor-not-allowed ${keySurfaceClass}`;

  return (
    <div
      data-testid={testId}
      role="group"
      aria-label="Numeric keypad"
      className={`grid grid-cols-3 gap-2.5 [@media(max-height:500px)]:gap-1.5 ${className}`.trim()}
    >
      {DIGITS.map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={disabled}
          onClick={() => onDigit(digit)}
          className={keyBaseClass}
        >
          {digit}
        </button>
      ))}

      {allowDecimal ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onDecimal?.()}
          aria-label="Decimal point"
          className={keyBaseClass}
        >
          .
        </button>
      ) : leftAction ? (
        leftAction
      ) : (
        <div
          aria-hidden="true"
          className="min-h-[56px] h-14 [@media(max-height:500px)]:min-h-[44px] [@media(max-height:500px)]:h-11"
        />
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={() => onDigit("0")}
        className={keyBaseClass}
      >
        0
      </button>

      <button
        type="button"
        disabled={disabled || backspaceDisabled}
        onClick={onBackspace}
        aria-label="Delete digit"
        className={keyBaseClass}
      >
        <Delete className="h-5 w-5" strokeWidth={2} />
      </button>
    </div>
  );
}

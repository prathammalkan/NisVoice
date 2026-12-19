"use client";

import React from "react";
import { getSegmentedIndicatorStyle } from "@/components/nisvoice/shared/motion-utils";

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  disabled?: boolean;
  testId?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  surface?: "canvas" | "sheet";
  size?: "md" | "sm";
  className?: string;
  testId?: string;
}

/**
 * Pill-shaped tonal segmented control with GPU-composited sliding pill indicator.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  surface = "canvas",
  size = "md",
  className = "",
  testId,
}: SegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const indicatorStyle = getSegmentedIndicatorStyle(activeIndex, options.length);

  const trackClass =
    surface === "sheet"
      ? "bg-[var(--nv-surface-2,#ECEFF5)] dark:bg-[var(--nv-canvas,#0B0D11)]"
      : "bg-[var(--nv-surface-2,#E6EBF3)] dark:bg-[var(--nv-surface-1,#14171E)]";

  const pillClass =
    surface === "sheet"
      ? "bg-[var(--nv-surface-1,#FFFFFF)] dark:bg-[var(--nv-surface-3,#252A36)]"
      : "bg-[var(--nv-surface-1,#FFFFFF)] dark:bg-[var(--nv-surface-2,#222733)]";

  const textSizeClass = size === "sm" ? "text-[11px]" : "text-[12px]";

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-testid={testId}
      className={`relative grid rounded-full p-1 ${trackClass} ${className}`.trim()}
      style={{
        gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))`,
      }}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-full ${pillClass} transition-transform duration-300 ease-[cubic-bezier(0.22,1.15,0.36,1)]`}
        style={indicatorStyle}
      />

      {options.map((opt) => {
        const isActive = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            data-testid={opt.testId}
            aria-pressed={isActive}
            disabled={opt.disabled}
            onClick={() => onChange(opt.id)}
            className={`nv-press relative z-10 min-h-[44px] rounded-full px-2 py-2 ${textSizeClass} font-semibold tracking-[-0.01em] transition-colors whitespace-nowrap truncate disabled:opacity-45 disabled:cursor-not-allowed ${
              isActive
                ? "text-[var(--nv-ink,#111318)] dark:text-[var(--nv-ink,#F4F6FA)]"
                : "text-[var(--nv-muted,#525A66)] dark:text-[var(--nv-muted,#9BA3B2)]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

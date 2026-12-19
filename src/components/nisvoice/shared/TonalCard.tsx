"use client";

import React from "react";

export interface TonalCardProps {
  children: React.ReactNode;
  surface?: "base" | "elevated" | "accent";
  radius?: "md" | "lg";
  padding?: "none" | "sm" | "md" | "lg";
  onClick?: () => void;
  as?: "div" | "section" | "article";
  className?: string;
  testId?: string;
  ariaLabel?: string;
}

const SURFACE_CLASSES: Record<NonNullable<TonalCardProps["surface"]>, string> = {
  base: "bg-[var(--nv-surface-1,#FFFFFF)] dark:bg-[var(--nv-surface-1,#14171E)]",
  elevated: "bg-[var(--nv-surface-2,#ECEFF5)] dark:bg-[var(--nv-surface-2,#1D212B)]",
  accent: "bg-[var(--nv-accent-soft,rgba(22,72,245,0.09))] dark:bg-[var(--nv-accent-soft,rgba(77,120,255,0.16))]",
};

const RADIUS_CLASSES: Record<NonNullable<TonalCardProps["radius"]>, string> = {
  md: "rounded-[22px]",
  lg: "rounded-[28px]",
};

const PADDING_CLASSES: Record<NonNullable<TonalCardProps["padding"]>, string> = {
  none: "",
  sm: "p-3.5",
  md: "p-4",
  lg: "p-5",
};

/**
 * Borderless tonal container for genuinely grouped cards (Auto-Split drafts, Notes).
 */
export function TonalCard({
  children,
  surface = "base",
  radius = "md",
  padding = "md",
  onClick,
  as = "div",
  className = "",
  testId,
  ariaLabel,
}: TonalCardProps) {
  const composed = `${SURFACE_CLASSES[surface]} ${RADIUS_CLASSES[radius]} ${PADDING_CLASSES[padding]} ${className}`.trim();

  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        onClick={onClick}
        className={`nv-press w-full text-left ${composed}`}
      >
        {children}
      </button>
    );
  }

  const Tag = as;
  return (
    <Tag data-testid={testId} aria-label={ariaLabel} className={composed}>
      {children}
    </Tag>
  );
}

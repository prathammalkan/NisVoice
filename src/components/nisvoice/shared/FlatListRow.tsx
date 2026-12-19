"use client";

import React from "react";

export interface FlatListGroupProps {
  children: React.ReactNode;
  className?: string;
  testId?: string;
}

export function FlatListGroup({
  children,
  className = "",
  testId,
}: FlatListGroupProps) {
  return (
    <div
      data-testid={testId}
      className={`rounded-[22px] bg-[var(--nv-surface-1,#FFFFFF)] dark:bg-[var(--nv-surface-1,#14171E)] overflow-hidden ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export interface FlatListRowProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  divider?: boolean;
  muted?: boolean;
  className?: string;
  testId?: string;
  ariaLabel?: string;
}

/**
 * Borderless flat list row with thin tonal separator, replacing boxed cards on list feeds.
 */
export function FlatListRow({
  leading,
  title,
  subtitle,
  meta,
  trailing,
  onClick,
  divider = true,
  muted = false,
  className = "",
  testId,
  ariaLabel,
}: FlatListRowProps) {
  const dividerClass = divider
    ? "border-b border-[var(--nv-divider,rgba(17,19,24,0.06))] dark:border-[var(--nv-divider,rgba(255,255,255,0.06))] last:border-b-0"
    : "";

  const baseClass = `flex w-full min-h-[54px] items-center justify-between gap-3 px-4 py-3 text-left ${dividerClass} ${
    muted ? "opacity-55" : ""
  } ${className}`.trim();

  const body = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="min-w-0 flex-1 text-[14px] font-semibold leading-snug text-[var(--nv-ink,#111318)] dark:text-[var(--nv-ink,#F4F6FA)]">
              {title}
            </div>
            {meta && <div className="shrink-0">{meta}</div>}
          </div>
          {subtitle && (
            <div className="mt-0.5 text-[12px] leading-snug text-[var(--nv-muted,#525A66)] dark:text-[var(--nv-muted,#9BA3B2)]">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-2">{trailing}</div>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        onClick={onClick}
        className={`nv-press hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors ${baseClass}`}
      >
        {body}
      </button>
    );
  }

  return (
    <div data-testid={testId} className={baseClass}>
      {body}
    </div>
  );
}

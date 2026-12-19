"use client";

import React, { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/nisvoice/ledger-math";
import type { SupportedCurrency } from "@/lib/nisvoice/types";
import {
  prefersReducedMotion,
  roundToTargetPrecision,
  stepSpring,
} from "@/components/nisvoice/shared/motion-utils";

export interface AnimatedAmountProps {
  value: number;
  currency?: SupportedCurrency;
  format?: (n: number) => string;
  prefix?: string;
  suffix?: string;
  className?: string;
  testId?: string;
  ariaLabel?: string;
}

/**
 * Spring-interpolated numeral display that respects prefers-reduced-motion.
 */
export function AnimatedAmount({
  value,
  currency,
  format,
  prefix = "",
  suffix = "",
  className = "",
  testId,
  ariaLabel,
}: AnimatedAmountProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const currentRef = useRef<number>(value);
  const velocityRef = useRef<number>(0);

  const reduced = prefersReducedMotion();

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    if (prefersReducedMotion()) {
      currentRef.current = target;
      velocityRef.current = 0;
      const id = window.requestAnimationFrame(() => {
        setDisplayValue(target);
      });
      return () => window.cancelAnimationFrame(id);
    }

    if (Math.abs(currentRef.current - target) < 0.001) {
      currentRef.current = target;
      velocityRef.current = 0;
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const tick = (nowTs: number) => {
      const dt = (nowTs - lastTs) / 1000;
      lastTs = nowTs;
      const res = stepSpring(currentRef.current, target, velocityRef.current, dt);

      if (res.settled || nowTs - startTs > 600) {
        currentRef.current = target;
        velocityRef.current = 0;
        setDisplayValue(target);
        return;
      }

      currentRef.current = res.value;
      velocityRef.current = res.velocity;
      setDisplayValue(roundToTargetPrecision(res.value, target));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value]);

  const effective = reduced ? value : displayValue;
  const formattedCore = format
    ? format(effective)
    : currency
    ? formatMoney(effective, currency)
    : String(roundToTargetPrecision(effective, value));

  return (
    <span
      data-testid={testId}
      aria-label={ariaLabel}
      className={`font-mono-num ${className}`.trim()}
    >
      {prefix}
      {formattedCore}
      {suffix}
    </span>
  );
}

export interface AnimatedMultiCurrencyProps {
  amounts: Partial<Record<SupportedCurrency, number>>;
  fallbackCurrency?: SupportedCurrency;
  prefix?: string;
  className?: string;
  testId?: string;
}

export function AnimatedMultiCurrency({
  amounts,
  fallbackCurrency = "INR",
  prefix = "",
  className = "",
  testId,
}: AnimatedMultiCurrencyProps) {
  const entries = (
    Object.entries(amounts) as Array<[SupportedCurrency, number]>
  ).filter(([, val]) => Number.isFinite(val) && Math.abs(val) > 0);

  if (entries.length === 0) {
    return (
      <AnimatedAmount
        value={0}
        currency={fallbackCurrency}
        prefix={prefix}
        className={className}
        testId={testId}
      />
    );
  }

  return (
    <span data-testid={testId} className={`font-mono-num ${className}`.trim()}>
      {entries.map(([cur, val], idx) => (
        <React.Fragment key={cur}>
          {idx > 0 ? " · " : ""}
          <AnimatedAmount value={val} currency={cur} prefix={prefix} />
        </React.Fragment>
      ))}
    </span>
  );
}

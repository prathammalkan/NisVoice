export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface SpringStepResult {
  value: number;
  velocity: number;
  settled: boolean;
}

/**
 * Semi-implicit Euler spring integrator for smooth numeral and motion transitions.
 */
export function stepSpring(
  current: number,
  target: number,
  velocity: number,
  dtSec: number,
  stiffness = 240,
  damping = 26
): SpringStepResult {
  const clampedDt = Math.min(Math.max(dtSec, 0.001), 0.05);
  const displacement = current - target;
  const springForce = -stiffness * displacement;
  const dampingForce = -damping * velocity;
  const acceleration = springForce + dampingForce;
  const nextVelocity = velocity + acceleration * clampedDt;
  const nextValue = current + nextVelocity * clampedDt;

  const span = Math.max(1, Math.abs(target));
  const epsilon = Math.min(0.01, span * 0.0005);
  const settled =
    Math.abs(target - nextValue) <= epsilon &&
    Math.abs(nextVelocity) <= Math.max(0.05, span * 0.01);

  if (settled) {
    return { value: target, velocity: 0, settled: true };
  }
  return { value: nextValue, velocity: nextVelocity, settled: false };
}

export function roundToTargetPrecision(value: number, target: number): number {
  if (!Number.isFinite(value)) return target;
  if (Math.abs(target % 1) < 1e-6) {
    return Math.round(value);
  }
  return Math.round(value * 100) / 100;
}

export function getSegmentedIndicatorStyle(
  activeIndex: number,
  count: number
): { width: string; transform: string } {
  const safeCount = Math.max(1, count);
  const clampedIndex = Math.max(0, Math.min(activeIndex, safeCount - 1));
  return {
    width: `calc((100% - 8px) / ${safeCount})`,
    transform: `translateX(${clampedIndex * 100}%)`,
  };
}

/**
 * Applies numeric keypad input onto an editable amount string while enforcing
 * single decimal separator, leading-zero normalization, and precision bounds.
 */
export function formatKeypadAmount(
  current: string,
  input: string,
  maxDecimals = 2,
  maxLength = 10
): string {
  if (input === "backspace") {
    return current.slice(0, -1);
  }

  if (input === ".") {
    if (current.includes(".")) return current;
    const next = current === "" ? "0." : `${current}.`;
    return next.length <= maxLength ? next : current;
  }

  if (!/^\d$/.test(input)) {
    return current;
  }

  if (current === "0" && input === "0") {
    return current;
  }

  const base = current === "0" ? input : `${current}${input}`;
  const dotIdx = base.indexOf(".");
  if (dotIdx !== -1) {
    const decimals = base.slice(dotIdx + 1);
    if (decimals.length > maxDecimals) {
      return current;
    }
  }

  return base.length <= maxLength ? base : current;
}

export function computeAmountDisplayFontClass(text: string): string {
  const len = text.length;
  if (len <= 6) return "text-[42px] sm:text-[48px]";
  if (len <= 9) return "text-[34px] sm:text-[40px]";
  return "text-[28px] sm:text-[32px]";
}

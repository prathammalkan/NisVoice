"use client";

import React, { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  Lock,
  Mic,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Users,
  Wallet,
} from "lucide-react";
import { TonalCard } from "@/components/nisvoice/shared";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

export interface OnboardingWalkthroughProps {
  onSkip: () => void;
  onComplete: () => void;
}

interface WalkthroughSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel?: string;
}

const SLIDES: ReadonlyArray<WalkthroughSlide> = [
  {
    id: "concept",
    eyebrow: "ONE SENTENCE · FOUR CALM SPACES",
    title: "Say or type one sentence. NisVoice turns it into everything you need.",
    subtitle:
      "Capture an expense, a friend split, a renewal reminder, and a private note in one breath — sorted automatically before you tap Save.",
  },
  {
    id: "capture",
    eyebrow: "CAPTURE · ENGLISH, HINDI & HINGLISH",
    title: "Speak naturally — in English, Hindi, or a mix of both.",
    subtitle:
      "No Settings setup required to start in Hinglish — NisVoice supports common Hinglish keywords best-effort alongside your phone's speech engine, or use Quick Amount for numbers.",
  },
  {
    id: "schedule",
    eyebrow: "SCHEDULE · TIMELINE & CALENDAR",
    title: "Never miss a bill, trial, or subscription renewal.",
    subtitle:
      "Free trials alert 48h & 12h ahead, bills & warranties alert 24h & 2h ahead, and monthly or yearly alerts roll forward automatically.",
  },
  {
    id: "money",
    eyebrow: "MONEY · SPENDING, FRIENDS & GROUPS",
    title: "Track spending, split with friends, settle group trips.",
    subtitle:
      "Check daily & monthly spending trends, track individual balances, and simplify messy trip expenses into the fewest Who-Pays-Whom transfers.",
  },
  {
    id: "vault",
    eyebrow: "VAULT · PRIVATE & LOCAL-FIRST",
    title: "Your data stays on your phone. Lock it, back it up, keep private notes.",
    subtitle:
      "Local IndexedDB storage by default, salted PBKDF2 PIN + hardware biometrics, app-switcher screen blur, and optional AES-256-GCM encrypted backups.",
  },
  {
    id: "ready",
    eyebrow: "YOU'RE SET",
    title: "Ready? Say your first thing.",
    subtitle:
      "Everything stays privately on your device. Tap below to land on Capture and try voice, typing, or a quick starter.",
    ctaLabel: "Continue to First Capture",
  },
];

function SlidePreviewVisual({ slideId }: { slideId: string }) {
  if (slideId === "concept") {
    return (
      <TonalCard surface="base" radius="lg" padding="md" className="space-y-3">
        <div className="rounded-[16px] bg-[var(--nv-surface-2)] px-3.5 py-2.5">
          <p className="nv-meta-quiet">Example capture</p>
          <p className="mt-1 text-[13px] font-medium leading-relaxed text-[var(--nv-ink)]">
            &ldquo;Paid 240 petrol, Rohan owes 400 dinner, Netflix trial ends Sun, gate code 4491&rdquo;
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--nv-success-soft)] px-3 py-2 text-[12px] font-semibold text-[var(--nv-success)]">
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Spend · ₹240</span>
          </div>
          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--nv-accent-soft)] px-3 py-2 text-[12px] font-semibold text-[var(--nv-accent-ink)]">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Split · Rohan ₹400</span>
          </div>
          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--nv-warning-soft)] px-3 py-2 text-[12px] font-semibold text-[var(--nv-warning)]">
            <BellRing className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Alert · Netflix Trial</span>
          </div>
          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--nv-surface-2)] px-3 py-2 text-[12px] font-semibold text-[var(--nv-ink)]">
            <StickyNote className="h-3.5 w-3.5 shrink-0 text-[var(--nv-muted)]" />
            <span className="truncate">Note · Code 4491</span>
          </div>
        </div>
      </TonalCard>
    );
  }

  if (slideId === "capture") {
    return (
      <TonalCard surface="base" radius="lg" padding="md" className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
            <Mic className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[var(--nv-ink)]">
              Mic + Composer + Quick Amount
            </p>
            <p className="nv-meta-quiet">
              Works offline by default · No language pre-selection needed
            </p>
          </div>
        </div>
        <div className="rounded-[16px] bg-[var(--nv-surface-2)] px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--nv-muted)]">
          &ldquo;Paid 500 rupaye Swiggy ko, kal shaam 6 baje dentist jaana hai&rdquo;
        </div>
      </TonalCard>
    );
  }

  if (slideId === "schedule") {
    return (
      <TonalCard surface="base" radius="lg" padding="md" className="space-y-2.5">
        <div className="flex items-center justify-between rounded-[14px] bg-[var(--nv-warning-soft)] px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            <BellRing className="h-4 w-4 shrink-0 text-[var(--nv-warning)]" />
            <div>
              <p className="text-[13px] font-semibold text-[var(--nv-ink)]">
                Netflix Free Trial
              </p>
              <p className="text-[11px] text-[var(--nv-muted)]">
                48h &amp; 12h early alerts before charge
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11px] font-semibold text-[var(--nv-warning)]">
            Timeline
          </span>
        </div>
        <div className="flex items-center justify-between rounded-[14px] bg-[var(--nv-surface-2)] px-3.5 py-2.5">
          <div>
            <p className="text-[13px] font-semibold text-[var(--nv-ink)]">
              Rent / EMI / Yearly Renewals
            </p>
            <p className="text-[11px] text-[var(--nv-muted)]">
              24h &amp; 2h reminders · Auto-rollover
            </p>
          </div>
          <span className="font-mono-num text-[11px] font-semibold text-[var(--nv-accent-ink)]">
            Calendar
          </span>
        </div>
      </TonalCard>
    );
  }

  if (slideId === "money") {
    return (
      <TonalCard surface="base" radius="lg" padding="md" className="space-y-2.5">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-[14px] bg-[var(--nv-surface-2)] p-2.5">
            <p className="font-mono-num text-[14px] font-bold text-[var(--nv-ink)]">
              ₹ Today
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--nv-muted)]">Spending</p>
          </div>
          <div className="rounded-[14px] bg-[var(--nv-accent-soft)] p-2.5">
            <p className="font-mono-num text-[14px] font-bold text-[var(--nv-accent-ink)]">
              Friends
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--nv-muted)]">1-tap settle</p>
          </div>
          <div className="rounded-[14px] bg-[var(--nv-success-soft)] p-2.5">
            <p className="font-mono-num text-[14px] font-bold text-[var(--nv-success)]">
              Groups
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--nv-muted)]">Trip ledgers</p>
          </div>
        </div>
        <p className="text-[12px] text-[var(--nv-muted)] px-1">
          Multi-currency entries stay isolated in their own currency — never silently relabeled.
        </p>
      </TonalCard>
    );
  }

  if (slideId === "vault") {
    return (
      <TonalCard surface="base" radius="lg" padding="md" className="space-y-2.5">
        <div className="flex items-center gap-3 rounded-[14px] bg-[var(--nv-surface-2)] px-3.5 py-2.5">
          <Lock className="h-4 w-4 shrink-0 text-[var(--nv-accent-ink)]" />
          <p className="text-[12px] font-medium text-[var(--nv-ink)]">
            PBKDF2 PIN, hardware biometrics &amp; App Switcher blur
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-[14px] bg-[var(--nv-success-soft)] px-3.5 py-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--nv-success)]" />
          <p className="text-[12px] font-medium text-[var(--nv-ink)]">
            AES-256-GCM .nisvault files · Zero background telemetry
          </p>
        </div>
      </TonalCard>
    );
  }

  return (
    <TonalCard surface="base" radius="lg" padding="md" className="space-y-2.5">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--nv-success-soft)] text-[var(--nv-success)]">
          <Sparkles className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[13px] font-semibold text-[var(--nv-ink)]">
            Replay anytime in Settings → Advanced
          </p>
          <p className="nv-meta-quiet">
            Tap below to capture your first item privately
          </p>
        </div>
      </div>
    </TonalCard>
  );
}

export function OnboardingWalkthrough({
  onSkip,
  onComplete,
}: OnboardingWalkthroughProps) {
  const [step, setStep] = useState(0);
  const touchStartXRef = useRef<number | null>(null);
  const dialogRef = useModalA11y<HTMLDivElement>(true, onSkip);
  const slide = SLIDES[step] ?? SLIDES[0];
  const isLast = step === SLIDES.length - 1;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const deltaX = endX - startX;
    if (deltaX <= -45 && step < SLIDES.length - 1) {
      setStep((s) => Math.min(SLIDES.length - 1, s + 1));
    } else if (deltaX >= 45 && step > 0) {
      setStep((s) => Math.max(0, s - 1));
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="NisVoice first-run walkthrough"
      data-testid="onboarding-walkthrough"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && step < SLIDES.length - 1) {
          setStep((s) => s + 1);
        } else if (e.key === "ArrowLeft" && step > 0) {
          setStep((s) => s - 1);
        }
      }}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--nv-canvas)] text-[var(--nv-ink)] safe-top safe-bottom"
    >
      <div className="mx-auto flex h-full w-full max-w-md flex-col px-5 pt-3 pb-5">
        {/* Top Row: Step progress count + Always-visible Skip */}
        <header className="flex shrink-0 items-center justify-between gap-2 pb-2">
          <span
            data-testid="onboarding-step-label"
            className="font-mono-num text-[12px] font-semibold text-[var(--nv-muted)]"
          >
            {step + 1} / {SLIDES.length}
          </span>
          <button
            type="button"
            data-testid="onboarding-skip-btn"
            onClick={onSkip}
            className="nv-btn-tertiary px-3.5 text-[13px] font-semibold text-[var(--nv-muted)]"
          >
            Skip
          </button>
        </header>

        {/* Scrollable Slide Body (landscape & phone safe) */}
        <div
          key={slide.id}
          className="nv-fade-enter min-h-0 flex-1 overflow-y-auto nis-scroll flex flex-col justify-center gap-5 py-3"
        >
          <div className="space-y-2.5">
            <p className="nv-label-quiet text-[var(--nv-accent-ink)]">
              {slide.eyebrow}
            </p>
            <h2 className="font-display text-[24px] sm:text-[26px] font-bold leading-tight tracking-[-0.025em] text-[var(--nv-ink)]">
              {slide.title}
            </h2>
            <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
              {slide.subtitle}
            </p>
          </div>

          <SlidePreviewVisual slideId={slide.id} />
        </div>

        {/* Bottom Controls: Dot Progress Indicator + Back / Next */}
        <footer className="shrink-0 space-y-3 pt-3">
          <div
            role="tablist"
            aria-label="Walkthrough steps"
            className="flex items-center justify-center gap-1"
          >
            {SLIDES.map((s, idx) => {
              const active = idx === step;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Go to step ${idx + 1} of ${SLIDES.length}`}
                  onClick={() => setStep(idx)}
                  className="nv-press inline-flex min-h-[44px] min-w-[28px] items-center justify-center px-1"
                >
                  <span
                    className={`h-2 rounded-full transition-all duration-200 motion-reduce:transition-none ${
                      active
                        ? "w-6 bg-[var(--nv-accent)]"
                        : "w-2 bg-[var(--nv-surface-2)]"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            {step > 0 && (
              <button
                type="button"
                data-testid="onboarding-back-btn"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="nv-btn-secondary shrink-0 px-4 text-[13px]"
                aria-label="Previous step"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                data-testid="onboarding-finish-btn"
                onClick={onComplete}
                className="nv-btn-primary w-full px-5 text-[14px]"
              >
                <Check className="h-4 w-4" />
                {slide.ctaLabel ?? "Continue to First Capture"}
              </button>
            ) : (
              <button
                type="button"
                data-testid="onboarding-next-btn"
                onClick={() => setStep((s) => Math.min(SLIDES.length - 1, s + 1))}
                className="nv-btn-primary w-full px-5 text-[14px]"
              >
                Next
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

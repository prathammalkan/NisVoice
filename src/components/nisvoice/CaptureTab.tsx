"use client";

import React, {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BellRing,
  Check,
  Edit3,
  Hash,
  Lock,
  Mic,
  MicOff,
  PenLine,
  RotateCcw,
  Sparkles,
  StickyNote,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { SettingsTriggerButton } from "@/components/nisvoice/SettingsControls";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  AnimatedAmount,
  AnimatedMultiCurrency,
  FlatListGroup,
  FlatListRow,
  TonalCard,
} from "@/components/nisvoice/shared";
import { formatDueLabel, formatShortTimestamp } from "@/lib/nisvoice/format";
import {
  aggregatePeopleBalances,
  bucketScheduleItems,
  summarizeSpends,
} from "@/lib/nisvoice/ledger-math";
import {
  classifySpeechError,
  detectSpeechSupport,
  resolveSpeechLocale,
  startVoiceCapture,
  type VoiceSessionHandle,
} from "@/lib/nisvoice/native/speech";
import {
  reparseComplexClauseWithAi,
  shouldAttemptComplexAiFallback,
} from "@/lib/nisvoice/ai-parser";
import { parseDropInput } from "@/lib/nisvoice/parser";
import { snapshotHasRealData } from "@/lib/nisvoice/store";
import type { ParsedActionDraft, SupportedCurrency } from "@/lib/nisvoice/types";
import { hideMobileKeyboard } from "@/lib/nisvoice/use-mobile-keyboard";

interface CaptureTabProps {
  onEditDraft?: (
    index: number,
    draft: ParsedActionDraft,
    onSave: (idx: number, nextDraft: ParsedActionDraft) => void
  ) => void;
  onOpenSettings?: () => void;
  onOpenAdvancedAi?: () => void;
  onOpenQuickAmount?: () => void;
}

const QUICK_STARTERS = [
  {
    icon: "☕",
    title: "Chai / Coffee",
    sub: "Paid 140 coffee via UPI",
    text: "Paid 140 coffee via UPI",
  },
  {
    icon: "🚕",
    title: "Cab Split",
    sub: "Split 600 cab with Aman",
    text: "Split 600 cab with Aman",
  },
  {
    icon: "🎬",
    title: "Trial Alert",
    sub: "Netflix 7 day trial ends Sunday",
    text: "Netflix 7 day trial ends Sunday",
  },
  {
    icon: "🔐",
    title: "Gate / Wi-Fi",
    sub: "Gate code 4491 #home",
    text: "Gate code 4491 #home",
  },
];

const COMBO_SAMPLES = [
  "Paid 240 petrol via UPI, Aman owes me 800 dinner, Netflix trial ends Friday 6pm, gate code 4491",
  "Split 1200 cab with Aman, Riya, Bought earbuds 2499 with 1 year warranty",
  "Started Spotify 30 day free trial, Paid 350 groceries cash",
];

const MIC_RATIONALE_KEY = "nisvoice_mic_rationale_seen";

function hasSeenMicRationale(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MIC_RATIONALE_KEY) === "1";
  } catch {
    return false;
  }
}

function getDraftVisual(draft: ParsedActionDraft) {
  if (draft.kind === "spend") {
    return {
      icon: Wallet,
      iconTone:
        "bg-[var(--nv-success-soft)] text-[var(--nv-success)]",
      title: draft.title,
      detail: `${draft.category} · ${draft.paymentMode.toUpperCase()}`,
      amount: draft.amount,
      currency: draft.currency,
      amountPrefix: draft.direction === "income" ? "+" : "",
      amountTone:
        draft.direction === "income"
          ? "text-[var(--nv-success)]"
          : "text-[var(--nv-ink)]",
    };
  }
  if (draft.kind === "iou") {
    return {
      icon: Users,
      iconTone:
        "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]",
      title: `${draft.person} · ${draft.direction === "owed_to_me" ? "owes you" : "you owe"}`,
      detail: draft.note || "Friend split",
      amount: draft.amount,
      currency: draft.currency,
      amountPrefix: "",
      amountTone: "text-[var(--nv-accent-ink)]",
    };
  }
  if (draft.kind === "reminder") {
    const due = formatDueLabel(draft.dueAt);
    return {
      icon: BellRing,
      iconTone:
        "bg-[var(--nv-warning-soft)] text-[var(--nv-warning)]",
      title: draft.title,
      detail: `${draft.reminderKind === "trial_exit" ? "Trial Alert" : "Schedule"} · ${due.label}`,
      amount: null as number | null,
      currency: undefined,
      amountPrefix: "",
      amountTone: "",
    };
  }
  return {
    icon: StickyNote,
    iconTone: "bg-[var(--nv-surface-2)] text-[var(--nv-muted)]",
    title: draft.content,
    detail:
      draft.tags.length > 0
        ? draft.tags.map((t) => `#${t}`).join(" ")
        : "Private note",
    amount: null as number | null,
    currency: undefined,
    amountPrefix: "",
    amountTone: "",
  };
}

export function CaptureTab({
  onEditDraft,
  onOpenSettings,
  onOpenAdvancedAi,
  onOpenQuickAmount,
}: CaptureTabProps) {
  const {
    snapshot,
    composerText,
    setComposerText,
    saveDrop,
    undoDrop,
    loadSampleDay,
    lockAppNow,
    setActiveTab,
    updateSettings,
  } = useNisVoice();

  const [isListening, setIsListening] = useState(false);
  const [showMicRationale, setShowMicRationale] = useState(false);
  const [showHinglishHint, setShowHinglishHint] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceIsCooldown, setVoiceIsCooldown] = useState(false);
  const [captureSource, setCaptureSource] = useState<"voice" | "text" | "ai">("text");
  const [excludedState, setExcludedState] = useState<{
    text: string;
    indices: number[];
  }>({ text: "", indices: [] });
  const [draftOverrides, setDraftOverrides] = useState<{
    text: string;
    map: Record<number, ParsedActionDraft>;
  }>({ text: "", map: {} });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiFallbackStatus, setAiFallbackStatus] = useState<{
    text: string;
    active: boolean;
  }>({ text: "", active: false });
  const [isSaving, setIsSaving] = useState(false);
  const [showExamples, setShowExamples] = useState(false);
  const [aiOverride, setAiOverride] = useState<{
    text: string;
    drafts: ParsedActionDraft[];
    autoAssisted?: boolean;
  } | null>(null);
  const [celebration, setCelebration] = useState<{
    count: number;
    dropNumber: number;
    headline: string;
  } | null>(null);

  const speechMode = useSyncExternalStore(
    () => () => {},
    () => detectSpeechSupport(),
    () => "none" as const
  );

  const sessionRef = useRef<VoiceSessionHandle | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const celebrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  const listenShortcutHandledRef = useRef(false);
  const attemptedFallbackRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      void sessionRef.current?.stop();
      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
    };
  }, []);

  const deferredText = useDeferredValue(composerText);
  const activeCurrency = snapshot.settings.currency ?? "INR";

  const excludedIndices = useMemo(
    () => (excludedState.text === deferredText ? excludedState.indices : []),
    [excludedState, deferredText]
  );

  const localParsed = useMemo(
    () => parseDropInput(deferredText),
    [deferredText]
  );

  useEffect(() => {
    attemptedFallbackRef.current = null;
  }, [snapshot.settings.geminiApiKey]);

  useEffect(() => {
    const cleanText = deferredText.trim();
    if (!cleanText) {
      attemptedFallbackRef.current = null;
      return;
    }
    if (
      isListening ||
      (aiOverride && aiOverride.text === deferredText) ||
      attemptedFallbackRef.current === deferredText
    ) {
      return;
    }
    if (
      !shouldAttemptComplexAiFallback(
        deferredText,
        localParsed,
        snapshot.settings.geminiApiKey
      )
    ) {
      return;
    }

    const controller = new AbortController();
    const snapshotText = deferredText;
    const timer = setTimeout(() => {
      attemptedFallbackRef.current = snapshotText;
      setAiFallbackStatus({ text: snapshotText, active: true });
      void reparseComplexClauseWithAi(
        snapshotText,
        snapshot.settings,
        new Date(),
        {
          currency: activeCurrency,
          signal: controller.signal,
        }
      )
        .then((res) => {
          if (controller.signal.aborted) return;
          if (res.usedAi) {
            setAiOverride({
              text: snapshotText,
              drafts: res.result.drafts,
              autoAssisted: true,
            });
            setDraftOverrides({ text: snapshotText, map: {} });
            setExcludedState({ text: snapshotText, indices: [] });
            setCaptureSource("ai");
          }
        })
        .catch(() => {
          // Silent fallback to local parser drafts on any AI error
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setAiFallbackStatus({ text: snapshotText, active: false });
          }
        });
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeCurrency,
    aiOverride,
    deferredText,
    isListening,
    localParsed,
    snapshot.settings,
  ]);

  const aiFallbackChecking =
    aiFallbackStatus.active &&
    aiFallbackStatus.text === deferredText &&
    !isListening &&
    aiOverride?.text !== deferredText;

  const previewDrafts = useMemo(() => {
    const base =
      aiOverride && aiOverride.text === deferredText
        ? aiOverride.drafts
        : localParsed.drafts;
    if (draftOverrides.text !== deferredText) return base;
    return base.map((d, idx) => draftOverrides.map[idx] ?? d);
  }, [aiOverride, deferredText, draftOverrides, localParsed.drafts]);

  const activeDrafts = useMemo(
    () => previewDrafts.filter((_, idx) => !excludedIndices.includes(idx)),
    [previewDrafts, excludedIndices]
  );

  const spendSummary = useMemo(
    () => summarizeSpends(snapshot.spends, undefined, activeCurrency),
    [snapshot.spends, activeCurrency]
  );
  const todayTotalsMap = useMemo(() => {
    const out: Partial<Record<SupportedCurrency, number>> = {};
    for (const cur of spendSummary.currencies) {
      const val = spendSummary.byCurrency[cur]?.todayExpense ?? 0;
      if (val > 0) out[cur] = val;
    }
    return out;
  }, [spendSummary]);
  const peopleAgg = useMemo(
    () => aggregatePeopleBalances(snapshot.ious),
    [snapshot.ious]
  );
  const scheduleBuckets = useMemo(
    () =>
      bucketScheduleItems(
        snapshot.reminders,
        snapshot.recurringEvents ?? []
      ),
    [snapshot.reminders, snapshot.recurringEvents]
  );

  const openScheduleCount =
    scheduleBuckets.overdue.length +
    scheduleBuckets.today.length +
    scheduleBuckets.next7Days.length +
    scheduleBuckets.later.length;

  const hasAnyData =
    snapshot.drops.length > 0 ||
    snapshot.spends.length > 0 ||
    snapshot.ious.length > 0 ||
    snapshot.reminders.length > 0 ||
    snapshot.notes.length > 0 ||
    (snapshot.recurringEvents?.length ?? 0) > 0;

  const hasRealData = useMemo(() => snapshotHasRealData(snapshot), [snapshot]);
  const showFirstRunDemoOffer =
    !hasAnyData && !hasRealData && !snapshot.settings.onboardingSeen;

  const hasAiKey = Boolean(snapshot.settings.geminiApiKey.trim());

  const spendById = useMemo(
    () => new Map(snapshot.spends.map((s) => [s.id, s])),
    [snapshot.spends]
  );
  const iouById = useMemo(
    () => new Map(snapshot.ious.map((i) => [i.id, i])),
    [snapshot.ious]
  );

  const beginVoiceCapture = async (options?: { keepComposerFocus?: boolean }) => {
    const previousSource = composerText.trim() ? captureSource : "text";
    let capturedSpeech = false;
    if (!snapshot.settings.hinglishHintSeen) {
      setShowHinglishHint(true);
    }
    try {
      if (sessionRef.current) {
        await sessionRef.current.stop();
        sessionRef.current = null;
      }
      if (!options?.keepComposerFocus) {
        textareaRef.current?.blur();
      }
      setVoiceError(null);
      setVoiceIsCooldown(false);
      const basePrefix = composerText.trim() ? `${composerText.trim()}, ` : "";
      const handle = await startVoiceCapture({
        language: resolveSpeechLocale(snapshot.settings.speechLocale),
        onStateChange: (listening) => setIsListening(listening),
        onPartial: (spoken) => {
          if (spoken.trim()) {
            capturedSpeech = true;
            setCaptureSource("voice");
            setVoiceError(null);
            setVoiceIsCooldown(false);
          }
          setComposerText(`${basePrefix}${spoken}`);
        },
        onFinal: (spoken) => {
          if (spoken.trim()) {
            capturedSpeech = true;
            setCaptureSource("voice");
            setVoiceError(null);
            setVoiceIsCooldown(false);
          } else if (!capturedSpeech) {
            setCaptureSource(previousSource);
          }
          sessionRef.current = null;
          setComposerText(`${basePrefix}${spoken}`);
        },
        onError: (msg) => {
          const classified = classifySpeechError(msg);
          sessionRef.current = null;
          setVoiceError(classified.message);
          setVoiceIsCooldown(classified.isTransientCooldown);
          setIsListening(false);
          if (!capturedSpeech) {
            setCaptureSource(previousSource);
          }
        },
      });
      sessionRef.current = handle;
    } catch (err) {
      const classified = classifySpeechError(err);
      sessionRef.current = null;
      setIsListening(false);
      setVoiceError(classified.message);
      setVoiceIsCooldown(classified.isTransientCooldown);
      if (!capturedSpeech) {
        setCaptureSource(previousSource);
      }
      if (!classified.isTransientCooldown) {
        textareaRef.current?.focus();
      }
    }
  };

  useEffect(() => {
    if (listenShortcutHandledRef.current || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("listen") !== "1") return;
    listenShortcutHandledRef.current = true;
    url.searchParams.delete("listen");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    textareaRef.current?.focus();
    if (detectSpeechSupport() === "none") return;

    try {
      window.localStorage.setItem(MIC_RATIONALE_KEY, "1");
    } catch {
      // Ignore
    }
    let cancelled = false;
    void startVoiceCapture({
      language: resolveSpeechLocale(snapshot.settings.speechLocale),
      onStateChange: (listening) => {
        if (!cancelled) setIsListening(listening);
      },
      onPartial: (spoken) => {
        if (!cancelled) {
          if (spoken.trim()) setCaptureSource("voice");
          setComposerText(spoken);
        }
      },
      onFinal: (spoken) => {
        if (!cancelled) {
          if (spoken.trim()) setCaptureSource("voice");
          setComposerText(spoken);
        }
      },
      onError: (msg) => {
        if (!cancelled) {
          const classified = classifySpeechError(msg);
          setVoiceError(classified.message);
          setVoiceIsCooldown(classified.isTransientCooldown);
          setIsListening(false);
        }
      },
    })
      .then((handle) => {
        if (cancelled) {
          void handle.stop();
          return;
        }
        sessionRef.current = handle;
      })
      .catch((err) => {
        if (!cancelled) {
          const classified = classifySpeechError(err);
          setIsListening(false);
          setVoiceError(classified.message);
          setVoiceIsCooldown(classified.isTransientCooldown);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [setComposerText, snapshot.settings.speechLocale]);

  const handleToggleMic = async () => {
    setVoiceError(null);
    setVoiceIsCooldown(false);
    if (isListening && sessionRef.current) {
      await sessionRef.current.stop();
      sessionRef.current = null;
      setIsListening(false);
      return;
    }
    if (speechMode === "none") return;

    if (!hasSeenMicRationale()) {
      setShowMicRationale(true);
      return;
    }

    await beginVoiceCapture();
  };

  const handleConfirmMicRationale = async () => {
    try {
      window.localStorage.setItem(MIC_RATIONALE_KEY, "1");
    } catch {
      // Ignore
    }
    setShowMicRationale(false);
    await beginVoiceCapture();
  };

  const handleAiSplit = async () => {
    const clean = composerText.trim();
    if (!clean) return;
    if (!hasAiKey) {
      setVoiceError("Add your Gemini API key in Settings → Advanced → AI & Parsing for AI Split.");
      return;
    }
    setAiLoading(true);
    setVoiceError(null);
    const { smartParseDropWithOptionalAi } = await import("@/lib/nisvoice/ai-parser");
    const res = await smartParseDropWithOptionalAi(
      clean,
      snapshot.settings.geminiApiKey,
      new Date(),
      { currency: activeCurrency }
    );
    setAiLoading(false);
    if (res.usedAi) {
      setAiOverride({ text: composerText, drafts: res.result.drafts });
      setDraftOverrides({ text: composerText, map: {} });
      setCaptureSource("ai");
    } else if (res.fallbackReason) {
      setVoiceError(`${res.fallbackReason} — using local engine.`);
    }
  };

  const handleSave = async () => {
    if (savingRef.current || !composerText.trim() || activeDrafts.length === 0) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      if (isListening && sessionRef.current) {
        await sessionRef.current.stop();
        sessionRef.current = null;
      }
      void hideMobileKeyboard();
      const savedCount = activeDrafts.length;
      const nextCaptureNumber = snapshot.drops.length + 1;
      await saveDrop(composerText, activeDrafts, captureSource);
      setComposerText("");
      setExcludedState({ text: "", indices: [] });
      setDraftOverrides({ text: "", map: {} });
      setAiOverride(null);
      setCaptureSource("text");
      setVoiceError(null);
      setVoiceIsCooldown(false);

      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
      setCelebration({
        count: savedCount,
        dropNumber: nextCaptureNumber,
        headline:
          savedCount > 1
            ? `Split into ${savedCount} organized items`
            : "Saved privately on device",
      });
      celebrationTimerRef.current = setTimeout(() => setCelebration(null), 4500);
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const toggleExcludeDraft = (idx: number) => {
    setExcludedState((prev) => {
      const current = prev.text === deferredText ? prev.indices : [];
      const next = current.includes(idx)
        ? current.filter((i) => i !== idx)
        : [...current, idx];
      return { text: deferredText, indices: next };
    });
  };

  const dismissHinglishHint = () => {
    setShowHinglishHint(false);
    if (!snapshot.settings.hinglishHintSeen) {
      void updateSettings({ hinglishHintSeen: true });
    }
  };

  const showHinglishBanner =
    showHinglishHint && !snapshot.settings.hinglishHintSeen;
  const showQuickExamples = snapshot.drops.length < 3 || showExamples;
  const firstActiveDraftVis =
    activeDrafts.length === 1 ? getDraftVisual(activeDrafts[0]) : null;
  const firstActiveKindLabel =
    activeDrafts.length === 1
      ? activeDrafts[0].kind === "spend"
        ? activeDrafts[0].direction === "income"
          ? "Income"
          : "Expense"
        : activeDrafts[0].kind === "iou"
          ? "Split / IOU"
          : activeDrafts[0].kind === "reminder"
            ? "Alert"
            : "Vault Note"
      : null;

  return (
    <div className="space-y-5 pb-4" data-testid="capture-screen">
      {/* Quiet Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--nv-ink)]">
          NisVoice
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          {snapshot.settings.lockEnabled && (
            <button
              type="button"
              onClick={lockAppNow}
              aria-label="Lock NisVoice"
              className="nv-btn-secondary px-3.5 text-[12px]"
            >
              <Lock className="h-3.5 w-3.5 text-[var(--nv-accent-ink)]" />
              Lock
            </button>
          )}
          <SettingsTriggerButton onClick={onOpenSettings} />
        </div>
      </header>

      {/* Borderless Tonal Composer */}
      <TonalCard surface="base" radius="lg" padding="md" className="space-y-3">
        {isListening && (
          <div className="nv-fade-enter flex items-center justify-between rounded-[18px] bg-[var(--nv-accent-soft)] px-3.5 py-2.5">
            <span className="text-[12px] font-semibold text-[var(--nv-accent-ink)]">
              Listening... speak naturally
            </span>
            <span className="flex items-end gap-1 h-4" aria-hidden="true">
              {[0, 120, 240, 80, 180].map((delay, i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${delay}ms` }}
                  className="w-1 h-4 rounded-full bg-[var(--nv-accent)] animate-voice-bar"
                />
              ))}
            </span>
          </div>
        )}

        <textarea
          ref={textareaRef}
          aria-label="Capture note or transaction"
          enterKeyHint="send"
          rows={3}
          maxLength={3000}
          value={composerText}
          onChange={(e) => {
            const nextVal = e.target.value;
            setComposerText(nextVal);
            if (aiOverride && nextVal !== aiOverride.text) {
              setAiOverride(null);
            }
            if (!nextVal.trim() || captureSource === "ai") {
              setCaptureSource("text");
            }
            if (voiceIsCooldown) {
              setVoiceError(null);
              setVoiceIsCooldown(false);
            }
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              composerText.trim().length > 0 &&
              activeDrafts.length > 0
            ) {
              e.preventDefault();
              void handleSave();
            }
          }}
          placeholder="Paid 240 coffee via UPI, Aman owes 600 dinner, Netflix trial ends Sun, gate code 4491"
          className="w-full resize-none rounded-[14px] bg-transparent text-[15px] leading-relaxed text-[var(--nv-ink)] placeholder:text-[var(--nv-muted)]/85 focus:outline-none"
        />

        {/* Immediate compact classification strip so type & details stay visible above the mobile keyboard */}
        {composerText.trim().length > 0 && activeDrafts.length > 0 && (
          <div
            data-testid="composer-inline-status"
            className="flex items-center justify-between gap-2 rounded-[14px] bg-[var(--nv-surface-2)] px-3 py-1.5 text-[12px]"
          >
            <span className="truncate font-medium text-[var(--nv-ink)]">
              {activeDrafts.length === 1 && firstActiveKindLabel && firstActiveDraftVis
                ? `${firstActiveKindLabel} · ${firstActiveDraftVis.title}`
                : `${activeDrafts.length} items ready`}
            </span>
            {activeDrafts.length === 1 && firstActiveDraftVis?.amount !== null && firstActiveDraftVis && (
              <AnimatedAmount
                value={firstActiveDraftVis.amount}
                currency={firstActiveDraftVis.currency ?? activeCurrency}
                prefix={firstActiveDraftVis.amountPrefix}
                className="shrink-0 font-bold text-[var(--nv-accent-ink)]"
              />
            )}
          </div>
        )}

        {voiceError && (
          <p
            role={voiceIsCooldown ? "status" : "alert"}
            data-testid="voice-status-banner"
            className={`rounded-[14px] px-3 py-2 text-[12px] font-medium ${
              voiceIsCooldown
                ? "bg-[var(--nv-surface-2)] text-[var(--nv-muted)]"
                : "bg-[var(--nv-danger-soft)] text-[var(--nv-danger)]"
            }`}
          >
            {voiceError}
          </p>
        )}

        {localParsed.warnings && localParsed.warnings.length > 0 && (
          <div
            role="alert"
            className="rounded-[14px] bg-[var(--nv-warning-soft)] px-3 py-2 text-[12px] font-medium text-[var(--nv-warning)] space-y-0.5"
          >
            {localParsed.warnings.map((warn, i) => (
              <p key={i}>{warn}</p>
            ))}
          </div>
        )}

        {showHinglishBanner && (
          <div
            role="region"
            aria-label="Hinglish voice tip"
            data-testid="hinglish-hint-banner"
            className="nv-fade-enter flex items-start justify-between gap-2 rounded-[16px] bg-[var(--nv-surface-2)] px-3.5 py-2.5"
          >
            <p className="text-[12px] leading-relaxed text-[var(--nv-ink)]">
              Speaking Hindi or mixing languages? NisVoice supports Hinglish on a best-effort basis using your device&apos;s speech engine and keyword rules. Accuracy varies by phone; pick हिन्दी (IN) in Settings → Advanced if you mainly speak pure Hindi.
            </p>
            <button
              type="button"
              data-testid="dismiss-hinglish-hint-btn"
              onClick={dismissHinglishHint}
              aria-label="Dismiss Hinglish voice tip"
              className="nv-btn-tertiary shrink-0 px-3 text-[11px] text-[var(--nv-accent-ink)]"
            >
              Got it
            </button>
          </div>
        )}

        {showMicRationale && (
          <div
            role="region"
            aria-label="Microphone permission explanation"
            data-testid="mic-rationale-banner"
            className="nv-fade-enter rounded-[20px] bg-[var(--nv-accent-soft)] p-3.5 space-y-2.5"
          >
            <p className="text-[12px] leading-relaxed text-[var(--nv-ink)] font-medium">
              NisVoice uses your device&apos;s speech recognizer to turn voice into expenses &amp; notes — audio is never recorded or stored.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMicRationale(false)}
                className="nv-btn-tertiary px-3.5 text-[12px]"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-mic-rationale-btn"
                onClick={() => void handleConfirmMicRationale()}
                className="nv-btn-primary px-4 text-[12px]"
              >
                Continue to Mic
              </button>
            </div>
          </div>
        )}

        {/* Composer Bottom Row: quiet AI link/button + Quick Amount left + circular tonal Mic right */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0 min-w-0">
            {speechMode === "none" && !isListening && (
              <span
                data-testid="voice-unavailable-pill"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--nv-surface-2)] px-3.5 py-2 text-[11px] font-medium text-[var(--nv-muted)]"
              >
                <MicOff className="h-3.5 w-3.5 shrink-0" />
                Voice unavailable in this browser — type below
              </span>
            )}

            {hasAiKey ? (
              <button
                type="button"
                disabled={!composerText.trim() || aiLoading}
                onClick={() => void handleAiSplit()}
                className="nv-btn-secondary px-3.5 text-[12px]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--nv-accent-ink)]" />
                {aiLoading ? "Splitting..." : "AI Split"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAdvancedAi?.()}
                className="nv-btn-tertiary px-2 text-[12px]"
              >
                Advanced: Add AI key
              </button>
            )}

            {onOpenQuickAmount && (
              <button
                type="button"
                data-testid="open-quick-amount-btn"
                onClick={onOpenQuickAmount}
                className="nv-btn-tertiary px-2 text-[12px] text-[var(--nv-muted)]"
              >
                <Hash className="h-3.5 w-3.5" />
                Quick Amount
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {composerText.trim().length > 0 && activeDrafts.length > 0 && (
              <button
                type="button"
                data-testid="composer-save-btn"
                disabled={isSaving}
                onClick={() => void handleSave()}
                className="nv-btn-primary px-4 text-[13px]"
              >
                <Check className="h-3.5 w-3.5" />
                {isSaving
                  ? "Saving..."
                  : activeDrafts.length > 1
                  ? `Save (${activeDrafts.length})`
                  : "Save"}
              </button>
            )}

            {speechMode !== "none" || isListening ? (
              <button
                type="button"
                onClick={() => void handleToggleMic()}
                aria-label={isListening ? "Stop" : "Speak"}
                title={isListening ? "Stop listening" : "Voice Capture"}
                className={`nv-press inline-flex h-12 w-12 min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-full ${
                  isListening
                    ? "bg-[var(--nv-danger)] text-white"
                    : "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)] hover:bg-[var(--nv-accent-soft-2)]"
                }`}
              >
                {isListening ? (
                  <MicOff className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </button>
            ) : null}
          </div>
        </div>
      </TonalCard>

      {/* Post-save celebration banner */}
      {celebration && (
        <div
          data-testid="save-celebration"
          className="nv-fade-enter flex items-center justify-between gap-2 rounded-[22px] bg-[#181C24] dark:bg-[var(--nv-surface-2)] px-4 py-3 text-white"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--nv-accent)] text-white">
              <Check className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold">
                Capture #{celebration.dropNumber} saved
              </p>
              <p className="truncate text-[11px] text-white/75">{celebration.headline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCelebration(null)}
            aria-label="Close celebration"
            className="nv-press inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/80 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Live Auto-Split Preview (stacked TonalCards + full-width Primary Save pill) */}
      {previewDrafts.length > 0 ? (
        <section data-testid="live-preview-card" className="nv-fade-enter space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="nv-label-quiet">Live Auto-Split Preview</span>
              {aiFallbackChecking && (
                <span
                  data-testid="ai-fallback-checking"
                  className="text-[11px] font-medium text-[var(--nv-muted)]"
                >
                  Refining split...
                </span>
              )}
              {!aiFallbackChecking &&
                aiOverride?.text === deferredText &&
                aiOverride.autoAssisted && (
                  <span
                    data-testid="ai-fallback-badge"
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--nv-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--nv-accent-ink)]"
                  >
                    <Sparkles className="h-3 w-3" />
                    AI-assisted
                  </span>
                )}
            </div>
            <span className="font-mono-num text-[12px] font-semibold text-[var(--nv-accent-ink)]">
              {activeDrafts.length} / {previewDrafts.length} active
            </span>
          </div>

          <div className="space-y-2.5">
            {previewDrafts.map((draft, idx) => {
              const skipped = excludedIndices.includes(idx);
              const vis = getDraftVisual(draft);
              const Icon = vis.icon;
              return (
                <TonalCard
                  key={`${draft.kind}-${idx}`}
                  surface="base"
                  radius="md"
                  padding="sm"
                  className={`flex items-center justify-between gap-2.5 transition-opacity ${
                    skipped ? "opacity-45" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] ${vis.iconTone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-[14px] font-semibold text-[var(--nv-ink)] ${
                          skipped ? "line-through" : ""
                        }`}
                      >
                        {vis.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--nv-muted)]">
                        {vis.detail}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {vis.amount !== null && (
                      <AnimatedAmount
                        value={vis.amount}
                        currency={vis.currency ?? activeCurrency}
                        prefix={vis.amountPrefix}
                        className={`mr-1 text-[16px] font-bold ${vis.amountTone}`}
                      />
                    )}
                    {onEditDraft && !skipped && (
                      <button
                        type="button"
                        aria-label={`Edit draft ${vis.title}`}
                        onClick={() =>
                          onEditDraft(idx, draft, (targetIdx, nextDraft) => {
                            setDraftOverrides((prev) => ({
                              text: deferredText,
                              map: {
                                ...(prev.text === deferredText ? prev.map : {}),
                                [targetIdx]: nextDraft,
                              },
                            }));
                          })
                        }
                        className="nv-icon-btn"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleExcludeDraft(idx)}
                      className="nv-btn-tertiary px-2.5 text-[12px]"
                    >
                      {skipped ? "Restore" : "Skip"}
                    </button>
                  </div>
                </TonalCard>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="save-drop-btn"
            disabled={isSaving || !composerText.trim() || activeDrafts.length === 0}
            onClick={() => void handleSave()}
            className="nv-btn-primary w-full px-5 text-[14px]"
          >
            <Check className="h-4 w-4" />
            {isSaving
              ? "Saving..."
              : activeDrafts.length > 1
              ? `Save (${activeDrafts.length})`
              : "Save"}
          </button>
        </section>
      ) : (
        /* Quiet KPI Strip (zero card chrome, whitespace-separated) */
        <section
          aria-label="Daily pulse"
          className="grid grid-cols-3 gap-3 px-1 py-1"
        >
          <button
            type="button"
            onClick={() => setActiveTab("money")}
            className="nv-press min-h-[56px] text-left rounded-[14px] px-1 py-1"
          >
            <p className="nv-num-hero text-[22px] font-bold text-[var(--nv-ink)] truncate">
              <AnimatedMultiCurrency
                amounts={todayTotalsMap}
                fallbackCurrency={activeCurrency}
              />
            </p>
            <p className="mt-1 text-[11px] font-medium text-[var(--nv-muted)]">
              Today
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("money")}
            className="nv-press min-h-[56px] text-left rounded-[14px] px-1 py-1"
          >
            <p className="nv-num-hero text-[22px] font-bold text-[var(--nv-accent-ink)]">
              <AnimatedAmount value={peopleAgg.people.length} />
            </p>
            <p className="mt-1 text-[11px] font-medium text-[var(--nv-muted)]">
              Friends
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("today")}
            className="nv-press min-h-[56px] text-left rounded-[14px] px-1 py-1"
          >
            <p className="nv-num-hero text-[22px] font-bold text-[var(--nv-warning)]">
              <AnimatedAmount
                value={openScheduleCount}
                testId="capture-kpi-schedule"
              />
            </p>
            <p className="mt-1 text-[11px] font-medium text-[var(--nv-muted)]">
              Schedule
            </p>
          </button>
        </section>
      )}

      {/* First-run Hero Card (Single Primary CTA + Tertiary Demo link beneath) */}
      {!hasAnyData && !composerText.trim() && (
        <TonalCard surface="base" radius="lg" padding="lg" className="space-y-3">
          <p className="nv-label-quiet text-[var(--nv-accent-ink)]">
            Private &amp; Offline First
          </p>
          <div className="space-y-1">
            <h2 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--nv-ink)]">
              One messy line. Four calm workspaces.
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--nv-muted)]">
              Speak or type expenses, friend splits, trial alerts, and private codes in one capture. Everything stays privately on your device.
            </p>
          </div>
          <div className="pt-1 space-y-1">
            <button
              type="button"
              onClick={() => {
                textareaRef.current?.focus();
                if (speechMode !== "none" && !isListening) {
                  void handleToggleMic();
                }
              }}
              className="nv-btn-primary w-full px-5 text-[13px]"
            >
              <Mic className="h-4 w-4" />
              Tap &amp; Speak Your First Capture
            </button>
            {showFirstRunDemoOffer && (
              <button
                type="button"
                onClick={() => void loadSampleDay()}
                className="nv-btn-tertiary w-full text-[13px] text-[var(--nv-accent-ink)]"
              >
                Try a Demo Instead
              </button>
            )}
          </div>
        </TonalCard>
      )}

      {/* Examples: visible initially, collapsed behind Tertiary "Examples" link after 3+ captures */}
      {snapshot.drops.length >= 3 && (
        <div className="flex justify-start px-1">
          <button
            type="button"
            aria-expanded={showExamples}
            onClick={() => setShowExamples((v) => !v)}
            className="nv-btn-tertiary px-2 text-[12px]"
          >
            {showExamples ? "Hide Examples" : "Examples"}
          </button>
        </div>
      )}

      {showQuickExamples && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="nv-label-quiet">Quick Starters</p>
            <span className="nv-meta-quiet">Tap to try</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {QUICK_STARTERS.map((q) => (
              <TonalCard
                key={q.title}
                surface="base"
                radius="md"
                padding="sm"
                onClick={() => {
                  setComposerText(q.text);
                  textareaRef.current?.focus();
                }}
                className="flex items-start gap-2.5"
              >
                <span className="text-[16px] leading-none pt-0.5 shrink-0">{q.icon}</span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[var(--nv-ink)]">
                    {q.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--nv-muted)] break-words">
                    {q.sub}
                  </p>
                </div>
              </TonalCard>
            ))}
          </div>

          <div
            aria-label="Multi-clause combo examples"
            className="flex gap-2 overflow-x-auto no-scrollbar pt-0.5"
          >
            {COMBO_SAMPLES.map((sample, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setComposerText(sample);
                  setCaptureSource("text");
                }}
                className="nv-press shrink-0 whitespace-nowrap min-h-[44px] rounded-full bg-[var(--nv-surface-1)] px-4 py-2 text-[12px] font-medium text-[var(--nv-muted)] hover:text-[var(--nv-ink)]"
              >
                {sample}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Captures Feed (FlatListRow) */}
      {snapshot.drops.length > 0 && (
        <section className="space-y-2.5">
          <p className="nv-label-quiet px-1">
            Recent Captures ({snapshot.drops.length})
          </p>
          <FlatListGroup>
            {snapshot.drops.slice(0, 10).map((drop) => {
              const SourceIcon =
                drop.source === "voice"
                  ? Mic
                  : drop.source === "ai"
                  ? Sparkles
                  : PenLine;
              let primarySum = 0;
              let primaryCur: SupportedCurrency = activeCurrency;
              for (const sid of drop.spendIds) {
                const sp = spendById.get(sid);
                if (sp) {
                  if (primarySum === 0) primaryCur = sp.currency ?? activeCurrency;
                  if ((sp.currency ?? activeCurrency) === primaryCur) {
                    primarySum += sp.amount;
                  }
                }
              }
              if (primarySum === 0) {
                for (const iid of drop.iouIds) {
                  const iou = iouById.get(iid);
                  if (iou) {
                    if (primarySum === 0) primaryCur = iou.currency ?? activeCurrency;
                    if ((iou.currency ?? activeCurrency) === primaryCur) {
                      primarySum += iou.amount;
                    }
                  }
                }
              }

              const tagParts: string[] = [];
              if (drop.spendIds.length > 0) tagParts.push(`${drop.spendIds.length} spend`);
              if (drop.iouIds.length > 0) tagParts.push(`${drop.iouIds.length} friend`);
              if (drop.reminderIds.length > 0) tagParts.push(`${drop.reminderIds.length} alert`);
              if (drop.noteIds.length > 0) tagParts.push(`${drop.noteIds.length} note`);

              return (
                <FlatListRow
                  key={drop.id}
                  muted={Boolean(drop.undone)}
                  leading={
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--nv-surface-2)] text-[var(--nv-muted)]">
                      <SourceIcon className="h-4 w-4" />
                    </span>
                  }
                  title={
                    <span className="block truncate">{drop.rawText}</span>
                  }
                  meta={
                    primarySum > 0 ? (
                      <AnimatedAmount
                        value={primarySum}
                        currency={primaryCur}
                        className="text-[14px] font-bold text-[var(--nv-ink)]"
                      />
                    ) : undefined
                  }
                  subtitle={
                    <span className="flex items-center gap-1.5 min-w-0 truncate whitespace-nowrap">
                      <span className="shrink-0 rounded-full bg-[var(--nv-surface-2)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[var(--nv-muted)]">
                        {drop.source}
                      </span>
                      <span className="font-mono-num shrink-0">
                        {formatShortTimestamp(drop.createdAt)}
                      </span>
                      {tagParts.length > 0 && (
                        <span className="truncate">· {tagParts.join(" · ")}</span>
                      )}
                    </span>
                  }
                  trailing={
                    !drop.undone ? (
                      <button
                        type="button"
                        onClick={() => void undoDrop(drop.id)}
                        aria-label={`Undo capture ${drop.rawText}`}
                        className="nv-icon-btn"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="px-2 text-[10px] font-semibold uppercase text-[var(--nv-muted)]">
                        Undone
                      </span>
                    )
                  }
                />
              );
            })}
          </FlatListGroup>
        </section>
      )}
    </div>
  );
}

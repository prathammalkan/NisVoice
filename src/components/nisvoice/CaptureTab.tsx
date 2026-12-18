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
  Check,
  Edit3,
  Lock,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { SettingsTriggerButton } from "@/components/nisvoice/SettingsControls";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { formatDueLabel, formatShortTimestamp } from "@/lib/nisvoice/format";
import {
  aggregatePeopleBalances,
  bucketReminders,
  formatMoney,
  formatMultiCurrencyMap,
  summarizeSpends,
} from "@/lib/nisvoice/ledger-math";
import {
  detectSpeechSupport,
  startVoiceCapture,
  type VoiceSessionHandle,
} from "@/lib/nisvoice/native/speech";
import { parseDropInput } from "@/lib/nisvoice/parser";
import type { ParsedActionDraft, SupportedCurrency } from "@/lib/nisvoice/types";

interface CaptureTabProps {
  onEditDraft?: (
    index: number,
    draft: ParsedActionDraft,
    onSave: (idx: number, nextDraft: ParsedActionDraft) => void
  ) => void;
  onOpenSettings?: () => void;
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
    title: "Trial Guard",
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

function draftBadgeMeta(
  draft: ParsedActionDraft,
  currency: SupportedCurrency = "INR"
) {
  if (draft.kind === "spend") {
    return {
      label: "SPEND",
      badgeClass:
        "bg-[#15803D]/12 text-[#116932] dark:bg-emerald-500/15 dark:text-emerald-300",
      title: draft.title,
      detail: `${draft.direction === "income" ? "+" : ""}${formatMoney(draft.amount, draft.currency ?? currency)} · ${draft.category} · ${draft.paymentMode.toUpperCase()}`,
    };
  }
  if (draft.kind === "iou") {
    return {
      label: "SPLIT",
      badgeClass:
        "bg-[#1648F5]/12 text-[#1648F5] dark:bg-[#4D78FF]/15 dark:text-[#7FA2FF]",
      title: `${draft.person} (${draft.direction === "owed_to_me" ? "owes you" : "you owe"})`,
      detail: `${formatMoney(draft.amount, draft.currency ?? currency)}${draft.note ? ` · ${draft.note}` : ""}`,
    };
  }
  if (draft.kind === "reminder") {
    const due = formatDueLabel(draft.dueAt);
    return {
      label: draft.reminderKind === "trial_exit" ? "TRIAL" : "RADAR",
      badgeClass:
        "bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
      title: draft.title,
      detail: due.label,
    };
  }
  return {
    label: "NOTE",
    badgeClass:
      "bg-slate-500/15 text-slate-700 dark:bg-white/10 dark:text-slate-300",
    title: draft.content,
    detail:
      draft.tags.length > 0
        ? draft.tags.map((t) => `#${t}`).join(" ")
        : "Private vault note",
  };
}

export function CaptureTab({ onEditDraft, onOpenSettings }: CaptureTabProps) {
  const {
    snapshot,
    composerText,
    setComposerText,
    saveDrop,
    undoDrop,
    loadSampleDay,
    lockAppNow,
    setActiveTab,
  } = useNisVoice();

  const [isListening, setIsListening] = useState(false);
  const [showMicRationale, setShowMicRationale] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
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
  const [isSaving, setIsSaving] = useState(false);
  const [aiOverride, setAiOverride] = useState<{
    text: string;
    drafts: ParsedActionDraft[];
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

  useEffect(() => {
    return () => {
      void sessionRef.current?.stop();
      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
    };
  }, []);

  const deferredText = useDeferredValue(composerText);

  const excludedIndices = useMemo(
    () => (excludedState.text === deferredText ? excludedState.indices : []),
    [excludedState, deferredText]
  );

  const localParsed = useMemo(
    () => parseDropInput(deferredText),
    [deferredText]
  );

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
    () => summarizeSpends(snapshot.spends, undefined, snapshot.settings.currency ?? "INR"),
    [snapshot.spends, snapshot.settings.currency]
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
  const radarBuckets = useMemo(
    () => bucketReminders(snapshot.reminders),
    [snapshot.reminders]
  );

  const openRadarCount =
    radarBuckets.overdue.length +
    radarBuckets.today.length +
    radarBuckets.next7Days.length +
    radarBuckets.later.length;

  const hasAnyData =
    snapshot.drops.length > 0 ||
    snapshot.spends.length > 0 ||
    snapshot.ious.length > 0 ||
    snapshot.reminders.length > 0 ||
    snapshot.notes.length > 0;

  const hasAiKey = Boolean(snapshot.settings.geminiApiKey.trim());

  const beginVoiceCapture = async (options?: { keepComposerFocus?: boolean }) => {
    try {
      if (!options?.keepComposerFocus) {
        textareaRef.current?.blur();
      }
      setCaptureSource("voice");
      const basePrefix = composerText.trim() ? `${composerText.trim()}, ` : "";
      const handle = await startVoiceCapture({
        language: snapshot.settings.speechLocale ?? "en-IN",
        onStateChange: (listening) => setIsListening(listening),
        onPartial: (spoken) => setComposerText(`${basePrefix}${spoken}`),
        onFinal: (spoken) => setComposerText(`${basePrefix}${spoken}`),
        onError: (msg) => {
          setVoiceError(msg);
          setIsListening(false);
        },
      });
      sessionRef.current = handle;
    } catch (err) {
      setIsListening(false);
      setVoiceError(
        err instanceof Error ? err.message : "Could not access microphone"
      );
      textareaRef.current?.focus();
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
      language: snapshot.settings.speechLocale ?? "en-IN",
      onStateChange: (listening) => {
        if (!cancelled) setIsListening(listening);
      },
      onPartial: (spoken) => {
        if (!cancelled) setComposerText(spoken);
      },
      onFinal: (spoken) => {
        if (!cancelled) setComposerText(spoken);
      },
      onError: (msg) => {
        if (!cancelled) {
          setVoiceError(msg);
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
        setCaptureSource("voice");
      })
      .catch((err) => {
        if (!cancelled) {
          setIsListening(false);
          setVoiceError(
            err instanceof Error ? err.message : "Could not access microphone"
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [setComposerText, snapshot.settings.speechLocale]);

  const handleToggleMic = async () => {
    setVoiceError(null);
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
      setVoiceError("Add your Gemini API key in Vault > Security & Backup for AI Split.");
      return;
    }
    setAiLoading(true);
    setVoiceError(null);
    const { smartParseDropWithOptionalAi } = await import("@/lib/nisvoice/ai-parser");
    const res = await smartParseDropWithOptionalAi(
      clean,
      snapshot.settings.geminiApiKey,
      new Date(),
      { currency: snapshot.settings.currency ?? "INR" }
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
      const savedCount = activeDrafts.length;
      const nextDropNumber = snapshot.drops.length + 1;
      await saveDrop(composerText, activeDrafts, captureSource);
      setComposerText("");
      setExcludedState({ text: "", indices: [] });
      setDraftOverrides({ text: "", map: {} });
      setAiOverride(null);
      setCaptureSource("text");
      setVoiceError(null);

      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
      setCelebration({
        count: savedCount,
        dropNumber: nextDropNumber,
        headline:
          savedCount > 1
            ? `Auto-split into ${savedCount} organized channels`
            : "Captured & filed cleanly on device",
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

  return (
    <div className="space-y-4 pb-4" data-testid="capture-screen">
      {/* Compact Header with inline On-Device & Lock pill */}
      <header className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <h1 className="font-display text-[24px] font-bold tracking-[-0.03em] text-[#111315] dark:text-[#F3F4F6]">
            NisVoice
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#15803D]/10 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#116932] dark:text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#116932] dark:bg-emerald-400" />
            On-Device
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {snapshot.settings.lockEnabled ? (
            <button
              type="button"
              onClick={lockAppNow}
              aria-label="Lock NisVoice"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3.5 py-2 text-[11px] font-semibold text-[#111315] dark:text-[#F3F4F6] active:scale-95"
            >
              <Lock className="h-3 w-3 text-[#1648F5] dark:text-[#4D78FF]" />
              Lock
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab("vault")}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3.5 py-2 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300"
            >
              <Lock className="h-3 w-3" />
              Set PIN
            </button>
          )}
          <SettingsTriggerButton onClick={onOpenSettings} />
        </div>
      </header>

      {/* 3-Column Daily Summary Strip */}
      <section className="grid grid-cols-3 divide-x divide-[#E4E6EB] dark:divide-white/[0.08] rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] chassis-shadow">
        <button
          type="button"
          onClick={() => setActiveTab("money")}
          className="px-3 py-3 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            Today
          </p>
          <p className="font-mono-num mt-0.5 text-[15px] font-bold text-[#111315] dark:text-[#F3F4F6]">
            {formatMultiCurrencyMap(todayTotalsMap, snapshot.settings.currency ?? "INR")}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("money")}
          className="px-3 py-3 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            Splits
          </p>
          <p className="font-mono-num mt-0.5 text-[15px] font-bold text-[#1648F5] dark:text-[#4D78FF]">
            {peopleAgg.people.length} open
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("today")}
          className="px-3 py-3 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            Radar
          </p>
          <p className="font-mono-num mt-0.5 text-[15px] font-bold text-amber-700 dark:text-amber-300">
            {openRadarCount} due
          </p>
        </button>
      </section>

      {/* Post-save dark/cobalt celebration banner */}
      {celebration && (
        <div
          data-testid="save-celebration"
          className="flex items-center justify-between gap-2 rounded-2xl bg-[#111315] dark:bg-[#19233D] border border-[#1648F5]/30 px-4 py-3 text-white shadow-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1648F5] dark:bg-[#2554EB] text-white">
              <Check className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] font-bold">Drop #{celebration.dropNumber} filed</p>
              <p className="truncate text-[11px] text-white/80">{celebration.headline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCelebration(null)}
            aria-label="Close celebration"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/80 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* First-run Hero Card */}
      {!hasAnyData && !composerText.trim() && (
        <section className="rounded-2xl border border-[#1648F5]/20 dark:border-[#4D78FF]/25 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1648F5] dark:text-[#4D78FF]">
            Private &amp; Offline First
          </p>
          <h2 className="font-display mt-1 text-[17px] font-bold tracking-[-0.01em]">
            One messy line. Four calm workspaces.
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-[#575F6B] dark:text-slate-400">
            Speak or type expenses, split IOUs, free-trial exits, and private vault codes in one drop. Everything stays privately on your device.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                textareaRef.current?.focus();
                if (speechMode !== "none" && !isListening) {
                  void handleToggleMic();
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white active:scale-95"
            >
              <Mic className="h-3.5 w-3.5" />
              Tap &amp; Speak Your First Drop
            </button>
            <button
              type="button"
              onClick={() => void loadSampleDay()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[12px] font-semibold text-[#111315] dark:text-[#F3F4F6] active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#1648F5] dark:text-[#4D78FF]" />
              Experience Demo Day
            </button>
          </div>
        </section>
      )}

      {/* Voice + Text Composer */}
      <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-3.5 chassis-shadow space-y-3">
        {isListening && (
          <div className="flex items-center justify-between rounded-xl bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 px-3 py-2">
            <span className="text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]">
              Listening... speak naturally
            </span>
            <span className="flex items-end gap-1 h-4" aria-hidden="true">
              {[0, 120, 240, 80, 180].map((delay, i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${delay}ms` }}
                  className="w-1 h-4 rounded-full bg-[#1648F5] dark:bg-[#4D78FF] animate-voice-bar"
                />
              ))}
            </span>
          </div>
        )}

        <textarea
          ref={textareaRef}
          aria-label="Capture note or transaction"
          rows={3}
          maxLength={3000}
          value={composerText}
          onChange={(e) => {
            setComposerText(e.target.value);
            if (captureSource === "ai") setCaptureSource("text");
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void handleSave();
            }
          }}
          placeholder="Paid 240 petrol via UPI, Aman owes me 800 dinner, Netflix trial ends Sunday 6pm, gate code 4491 #home"
          className="w-full resize-none rounded-lg bg-transparent text-[14px] leading-relaxed text-[#111315] dark:text-[#F3F4F6] placeholder:text-[#575F6B] dark:placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1648F5] dark:focus-visible:ring-[#7FA2FF]"
        />

        {voiceError && (
          <p
            role="alert"
            className="rounded-lg bg-[#C81E1E]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#C81E1E] dark:text-red-400"
          >
            {voiceError}
          </p>
        )}

        {localParsed.warnings && localParsed.warnings.length > 0 && (
          <div
            role="alert"
            className="rounded-lg bg-amber-500/12 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 space-y-0.5"
          >
            {localParsed.warnings.map((warn, i) => (
              <p key={i}>{warn}</p>
            ))}
          </div>
        )}

        {showMicRationale && (
          <div
            role="region"
            aria-label="Microphone permission explanation"
            data-testid="mic-rationale-banner"
            className="rounded-xl border border-[#1648F5]/25 dark:border-[#4D78FF]/30 bg-[#1648F5]/[0.06] dark:bg-[#4D78FF]/10 p-3 space-y-2"
          >
            <p className="text-[12px] leading-relaxed text-[#111315] dark:text-[#F3F4F6] font-medium">
              NisVoice uses your device&apos;s speech recognizer to turn voice into expenses &amp; notes — audio is never recorded or stored.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMicRationale(false)}
                className="min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-1.5 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-mic-rationale-btn"
                onClick={() => void handleConfirmMicRationale()}
                className="min-h-[44px] rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-3.5 py-1.5 text-[11px] font-semibold text-white"
              >
                Continue to Mic
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E4E6EB] dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            {speechMode === "none" && !isListening ? (
              <span
                data-testid="voice-unavailable-pill"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-dashed border-[#E4E6EB] dark:border-white/15 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[11px] font-medium text-[#575F6B] dark:text-slate-400"
              >
                <MicOff className="h-3.5 w-3.5 shrink-0" />
                Voice unavailable in this browser — type below
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleToggleMic()}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[12px] font-semibold transition active:scale-95 ${
                  isListening
                    ? "border border-transparent bg-[#C81E1E] text-white"
                    : "border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] text-[#111315] dark:text-[#F3F4F6]"
                }`}
                title="Voice Input"
              >
                {isListening ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" />
                    Stop
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5 text-[#1648F5] dark:text-[#4D78FF]" />
                    Speak
                  </>
                )}
              </button>
            )}

            {hasAiKey && (
              <button
                type="button"
                disabled={!composerText.trim() || aiLoading}
                onClick={() => void handleAiSplit()}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300 disabled:opacity-65 disabled:cursor-not-allowed active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#1648F5] dark:text-[#4D78FF]" />
                {aiLoading ? "Splitting..." : "AI Split"}
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="save-drop-btn"
            disabled={isSaving || !composerText.trim() || activeDrafts.length === 0}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white shadow-xs active:scale-95 disabled:bg-[#D8DCE3] disabled:text-[#4A525D] dark:disabled:bg-white/10 dark:disabled:text-slate-300 disabled:shadow-none disabled:cursor-not-allowed transition"
          >
            <Check className="h-3.5 w-3.5" />
            {isSaving ? "Saving..." : `Save (${activeDrafts.length})`}
          </button>
        </div>

        {!hasAiKey && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => setActiveTab("vault")}
              className="inline-flex min-h-[44px] items-center text-[11px] font-medium text-[#575F6B] dark:text-slate-400 underline-offset-2 hover:underline"
            >
              Advanced: Add your own AI key in Vault
            </button>
          </div>
        )}
      </section>

      {/* Unified Divided Live Auto-Split Preview */}
      {previewDrafts.length > 0 && (
        <section
          data-testid="live-preview-card"
          className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] chassis-shadow overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E4E6EB] dark:border-white/[0.08] px-4 py-2.5 bg-[#F4F5F6]/50 dark:bg-[#0D0E11]/40">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
              Live Auto-Split Preview
            </span>
            <span className="font-mono-num text-[11px] font-semibold text-[#1648F5] dark:text-[#4D78FF]">
              {activeDrafts.length} / {previewDrafts.length} active
            </span>
          </div>

          <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08]">
            {previewDrafts.map((draft, idx) => {
              const skipped = excludedIndices.includes(idx);
              const meta = draftBadgeMeta(draft, snapshot.settings.currency ?? "INR");
              const editable = Boolean(onEditDraft);
              return (
                <div
                  key={`${draft.kind}-${idx}`}
                  className={`flex items-center justify-between gap-2.5 px-4 py-3 transition ${
                    skipped ? "opacity-45 bg-[#F4F5F6]/60 dark:bg-white/[0.02]" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <p
                        className={`truncate text-[13px] font-semibold ${
                          skipped ? "line-through" : ""
                        }`}
                      >
                        {meta.title}
                      </p>
                    </div>
                    <p className="font-mono-num mt-0.5 truncate text-[11px] text-[#575F6B] dark:text-slate-400">
                      {meta.detail}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {editable && !skipped && (
                      <button
                        type="button"
                        aria-label={`Edit draft ${meta.title}`}
                        onClick={() =>
                          onEditDraft?.(idx, draft, (targetIdx, nextDraft) => {
                            setDraftOverrides((prev) => ({
                              text: deferredText,
                              map: {
                                ...(prev.text === deferredText ? prev.map : {}),
                                [targetIdx]: nextDraft,
                              },
                            }));
                          })
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleExcludeDraft(idx)}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#E4E6EB] dark:border-white/10 px-3 py-2 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
                    >
                      {skipped ? "Restore" : "Skip"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2x2 Quick Starters Grid */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            Quick Starters
          </p>
          <span className="text-[10px] font-medium text-[#575F6B] dark:text-slate-400">
            Swipe combos →
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {QUICK_STARTERS.map((q) => (
            <button
              key={q.title}
              type="button"
              onClick={() => {
                setComposerText(q.text);
                textareaRef.current?.focus();
              }}
              className="flex items-start gap-2 rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-3 text-left chassis-shadow active:scale-[0.98] transition"
            >
              <span className="text-[16px] leading-none pt-0.5 shrink-0">{q.icon}</span>
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-[#111315] dark:text-[#F3F4F6]">
                  {q.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#575F6B] dark:text-slate-400 break-words">
                  {q.sub}
                </p>
              </div>
            </button>
          ))}
        </div>

        {/* Multi-Clause Combo Samples */}
        <div
          aria-label="Multi-clause combo examples"
          className="flex gap-2 overflow-x-auto no-scrollbar pt-0.5"
        >
          {COMBO_SAMPLES.map((sample, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setComposerText(sample)}
              className="shrink-0 whitespace-nowrap min-h-[44px] rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3.5 py-2.5 text-[11px] font-medium text-[#575F6B] dark:text-slate-300 hover:border-[#1648F5]"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {/* Recent Drops Feed */}
      {snapshot.drops.length > 0 && (
        <section className="space-y-2">
          <p className="px-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            Recent Drops ({snapshot.drops.length})
          </p>
          <div className="space-y-2">
            {snapshot.drops.slice(0, 10).map((drop) => (
              <div
                key={drop.id}
                className={`rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-3.5 chassis-shadow ${
                  drop.undone ? "opacity-55" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num rounded-md bg-[#F4F5F6] dark:bg-[#0D0E11] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#575F6B] dark:text-slate-400">
                      {drop.source}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#575F6B] dark:text-slate-400">
                      {formatShortTimestamp(drop.createdAt)}
                    </span>
                  </div>

                  {!drop.undone ? (
                    <button
                      type="button"
                      onClick={() => void undoDrop(drop.id)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 py-2 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Undo
                    </button>
                  ) : (
                    <span className="text-[10px] font-semibold uppercase text-[#575F6B] dark:text-slate-400">
                      Undone
                    </span>
                  )}
                </div>

                <p className="mt-1.5 text-[13px] leading-snug text-[#111315] dark:text-[#F3F4F6]">
                  {drop.rawText}
                </p>

                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  {drop.spendIds.length > 0 && (
                    <span className="rounded-full bg-[#15803D]/10 text-[#116932] dark:bg-emerald-500/15 dark:text-emerald-300 px-2 py-0.5">
                      {drop.spendIds.length} spend
                    </span>
                  )}
                  {drop.iouIds.length > 0 && (
                    <span className="rounded-full bg-[#1648F5]/10 text-[#1648F5] dark:bg-[#4D78FF]/15 dark:text-[#7FA2FF] px-2 py-0.5">
                      {drop.iouIds.length} split
                    </span>
                  )}
                  {drop.reminderIds.length > 0 && (
                    <span className="rounded-full bg-amber-500/12 text-amber-800 dark:text-amber-300 px-2 py-0.5">
                      {drop.reminderIds.length} radar
                    </span>
                  )}
                  {drop.noteIds.length > 0 && (
                    <span className="rounded-full bg-slate-500/12 text-slate-700 dark:text-slate-300 px-2 py-0.5">
                      {drop.noteIds.length} note
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

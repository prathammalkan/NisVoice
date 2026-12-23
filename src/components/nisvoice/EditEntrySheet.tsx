"use client";

import React, { useState } from "react";
import { AlertCircle, Check, X } from "lucide-react";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";
import { hideMobileKeyboard } from "@/lib/nisvoice/use-mobile-keyboard";
import type {
  IouDirection,
  IouEntry,
  ParsedActionDraft,
  PaymentMode,
  ReminderEntry,
  ReminderKind,
  SpendCategory,
  SpendDirection,
  SpendEntry,
  VaultNote,
} from "@/lib/nisvoice/types";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  NumericKeypad,
  SegmentedControl,
  formatKeypadAmount,
} from "@/components/nisvoice/shared";
import { CURRENCY_META, SPEND_CATEGORIES } from "@/lib/nisvoice/types";

export type EditSheetTarget =
  | { mode: "saved-spend"; entry: SpendEntry }
  | { mode: "saved-iou"; entry: IouEntry }
  | { mode: "saved-reminder"; entry: ReminderEntry }
  | { mode: "saved-note"; entry: VaultNote }
  | { mode: "draft"; index: number; draft: ParsedActionDraft };

interface EditEntrySheetProps {
  target: EditSheetTarget | null;
  onClose: () => void;
  onSaveSpend?: (entry: SpendEntry) => Promise<void>;
  onSaveIou?: (entry: IouEntry) => Promise<void>;
  onSaveReminder?: (entry: ReminderEntry) => Promise<void>;
  onSaveNote?: (entry: VaultNote) => Promise<void>;
  onSaveDraft?: (index: number, nextDraft: ParsedActionDraft) => void;
  onDeleteEntry?: () => Promise<void>;
}

type EditorTab = "spend" | "iou" | "reminder" | "note";

function parseNoteTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const token of raw.split(/[\s,]+/)) {
    const cleaned = token.replace(/^#+/, "").trim().toLowerCase();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags;
}

function isoToLocalInputDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isoToLocalInputDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date(Date.now() + 86_400_000);
    return fallback.toISOString().slice(0, 16);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

function deriveInitialFormState(target: EditSheetTarget) {
  let initialTab: EditorTab = "spend";
  let spendTitle = "";
  let spendAmount = "";
  let spendDirection: SpendDirection = "expense";
  let spendCategory: SpendCategory = "Other";
  let spendMode: PaymentMode = "upi";
  let spendDate = isoToLocalInputDate(new Date().toISOString());

  let iouPerson = "";
  let iouAmount = "";
  let iouDirection: IouDirection = "owed_to_me";
  let iouNote = "";

  let remTitle = "";
  let remKind: ReminderKind = "task";
  let remDueAt = isoToLocalInputDateTime(new Date(Date.now() + 86_400_000).toISOString());
  let remCompleted = false;

  let noteContent = "";
  let noteTags = "";

  if (target.mode === "saved-spend") {
    initialTab = "spend";
    spendTitle = target.entry.title;
    spendAmount = String(target.entry.amount);
    spendDirection = target.entry.direction;
    spendCategory = target.entry.category;
    spendMode = target.entry.paymentMode;
    spendDate = isoToLocalInputDate(target.entry.occurredAt);
  } else if (target.mode === "saved-iou") {
    initialTab = "iou";
    iouPerson = target.entry.person;
    iouAmount = String(target.entry.amount);
    iouDirection = target.entry.direction;
    iouNote = target.entry.note;
  } else if (target.mode === "saved-reminder") {
    initialTab = "reminder";
    remTitle = target.entry.title;
    remKind = target.entry.kind;
    remDueAt = isoToLocalInputDateTime(target.entry.dueAt);
    remCompleted = target.entry.completed;
  } else if (target.mode === "saved-note") {
    initialTab = "note";
    noteContent = target.entry.content;
    noteTags = target.entry.tags.join(", ");
  } else if (target.mode === "draft") {
    noteContent = target.draft.rawClause;
    if (target.draft.kind === "spend") {
      initialTab = "spend";
      spendTitle = target.draft.title;
      spendAmount = String(target.draft.amount);
      spendDirection = target.draft.direction;
      spendCategory = target.draft.category;
      spendMode = target.draft.paymentMode;
      spendDate = isoToLocalInputDate(target.draft.occurredAt);
      iouAmount = String(target.draft.amount);
      iouNote = target.draft.title;
      remTitle = target.draft.title;
    } else if (target.draft.kind === "iou") {
      initialTab = "iou";
      iouPerson = target.draft.person;
      iouAmount = String(target.draft.amount);
      iouDirection = target.draft.direction;
      iouNote = target.draft.note;
      spendTitle = target.draft.note || target.draft.person;
      spendAmount = String(target.draft.amount);
      remTitle = `${target.draft.person} · ${target.draft.note || "Settle"}`;
    } else if (target.draft.kind === "reminder") {
      initialTab = "reminder";
      remTitle = target.draft.title;
      remKind = target.draft.reminderKind;
      remDueAt = isoToLocalInputDateTime(target.draft.dueAt);
      remCompleted = false;
    } else {
      initialTab = "note";
      noteContent = target.draft.content;
      noteTags = target.draft.tags.join(", ");
      const previewSeed = target.draft.content.slice(0, 80);
      spendTitle = previewSeed;
      remTitle = previewSeed;
      iouNote = previewSeed;
    }
  }

  return {
    initialTab,
    spendTitle,
    spendAmount,
    spendDirection,
    spendCategory,
    spendMode,
    spendDate,
    iouPerson,
    iouAmount,
    iouDirection,
    iouNote,
    remTitle,
    remKind,
    remDueAt,
    remCompleted,
    noteContent,
    noteTags,
  };
}

function getTargetKey(target: EditSheetTarget): string {
  if (target.mode === "draft") return `draft-${target.index}-${target.draft.kind}`;
  return `${target.mode}-${target.entry.id}`;
}

export function EditEntrySheet(props: EditEntrySheetProps) {
  if (!props.target) return null;
  return (
    <EditEntrySheetInner
      key={getTargetKey(props.target)}
      target={props.target}
      onClose={props.onClose}
      onSaveSpend={props.onSaveSpend}
      onSaveIou={props.onSaveIou}
      onSaveReminder={props.onSaveReminder}
      onSaveNote={props.onSaveNote}
      onSaveDraft={props.onSaveDraft}
      onDeleteEntry={props.onDeleteEntry}
    />
  );
}

function EditEntrySheetInner({
  target,
  onClose,
  onSaveSpend,
  onSaveIou,
  onSaveReminder,
  onSaveNote,
  onSaveDraft,
  onDeleteEntry,
}: Omit<EditEntrySheetProps, "target"> & { target: EditSheetTarget }) {
  const { snapshot } = useNisVoice();
  const entryCurrency =
    target.mode === "saved-spend" || target.mode === "saved-iou"
      ? (target.entry.currency ?? snapshot.settings.currency ?? "INR")
      : target.mode === "draft" &&
          (target.draft.kind === "spend" || target.draft.kind === "iou")
        ? (target.draft.currency ?? snapshot.settings.currency ?? "INR")
        : (snapshot.settings.currency ?? "INR");
  const curSymbol = CURRENCY_META[entryCurrency]?.symbol.trim() ?? "₹";
  const init = deriveInitialFormState(target);
  const [activeTab, setActiveTab] = useState<EditorTab>(init.initialTab);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amountKeypadActive, setAmountKeypadActive] = useState(false);

  const [spendTitle, setSpendTitle] = useState(init.spendTitle);
  const [spendAmount, setSpendAmount] = useState(init.spendAmount);
  const [spendDirection, setSpendDirection] = useState<SpendDirection>(init.spendDirection);
  const [spendCategory, setSpendCategory] = useState<SpendCategory>(init.spendCategory);
  const [spendMode, setSpendMode] = useState<PaymentMode>(init.spendMode);
  const [spendDate, setSpendDate] = useState(init.spendDate);

  const [iouPerson, setIouPerson] = useState(init.iouPerson);
  const [iouAmount, setIouAmount] = useState(init.iouAmount);
  const [iouDirection, setIouDirection] = useState<IouDirection>(init.iouDirection);
  const [iouNote, setIouNote] = useState(init.iouNote);

  const [remTitle, setRemTitle] = useState(init.remTitle);
  const [remKind, setRemKind] = useState<ReminderKind>(init.remKind);
  const [remDueAt, setRemDueAt] = useState(init.remDueAt);
  const [remCompleted, setRemCompleted] = useState(init.remCompleted);

  const [noteContent, setNoteContent] = useState(init.noteContent);
  const [noteTags, setNoteTags] = useState(init.noteTags);

  const isDraftMode = target.mode === "draft";
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);

  const showAmountKeypad =
    amountKeypadActive && (activeTab === "spend" || activeTab === "iou");

  const handleKeypadInput = (input: string) => {
    setError(null);
    if (activeTab === "spend") {
      setSpendAmount((prev) => formatKeypadAmount(prev, input));
    } else if (activeTab === "iou") {
      setIouAmount((prev) => formatKeypadAmount(prev, input));
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    void hideMobileKeyboard();

    if (activeTab === "spend") {
      const cleanTitle = spendTitle.trim();
      const parsedAmt = Number(spendAmount);
      if (!cleanTitle) {
        setError("Title cannot be empty.");
        return;
      }
      if (!Number.isFinite(parsedAmt) || parsedAmt < 0.01) {
        setError("Enter an amount of at least 0.01.");
        return;
      }
      const nextIso = spendDate
        ? new Date(`${spendDate}T12:00:00`).toISOString()
        : new Date().toISOString();

      if (target.mode === "saved-spend" && onSaveSpend) {
        setSaving(true);
        try {
          await onSaveSpend({
            ...target.entry,
            title: cleanTitle,
            amount: Math.round(parsedAmt * 100) / 100,
            direction: spendDirection,
            category: spendCategory,
            paymentMode: spendMode,
            occurredAt: nextIso,
          });
          onClose();
        } finally {
          setSaving(false);
        }
        return;
      }

      if (target.mode === "draft" && onSaveDraft) {
        onSaveDraft(target.index, {
          kind: "spend",
          title: cleanTitle,
          amount: Math.round(parsedAmt * 100) / 100,
          ...(target.draft.kind === "spend" && target.draft.currency
            ? { currency: target.draft.currency }
            : {}),
          direction: spendDirection,
          category: spendCategory,
          paymentMode: spendMode,
          occurredAt: nextIso,
          confidence: 1,
          rawClause: target.draft.rawClause,
        });
        onClose();
      }
      return;
    }

    if (activeTab === "iou") {
      const cleanPerson = iouPerson.trim();
      const parsedAmt = Number(iouAmount);
      if (!cleanPerson) {
        setError("Person name cannot be empty.");
        return;
      }
      if (!Number.isFinite(parsedAmt) || parsedAmt < 0.01) {
        setError("Enter an amount of at least 0.01.");
        return;
      }

      if (target.mode === "saved-iou" && onSaveIou) {
        setSaving(true);
        try {
          await onSaveIou({
            ...target.entry,
            person: cleanPerson,
            personKey: cleanPerson.toLowerCase(),
            amount: Math.round(parsedAmt * 100) / 100,
            direction: iouDirection,
            note: iouNote.trim(),
          });
          onClose();
        } finally {
          setSaving(false);
        }
        return;
      }

      if (target.mode === "draft" && onSaveDraft) {
        onSaveDraft(target.index, {
          kind: "iou",
          person: cleanPerson,
          amount: Math.round(parsedAmt * 100) / 100,
          ...(target.draft.kind === "iou" && target.draft.currency
            ? { currency: target.draft.currency }
            : {}),
          direction: iouDirection,
          note: iouNote.trim(),
          confidence: 1,
          rawClause: target.draft.rawClause,
        });
        onClose();
      }
      return;
    }

    if (activeTab === "note") {
      const cleanContent = noteContent.trim();
      if (!cleanContent) {
        setError("Note content cannot be empty.");
        return;
      }
      const tags = parseNoteTags(noteTags);

      if (target.mode === "saved-note" && onSaveNote) {
        setSaving(true);
        try {
          await onSaveNote({
            ...target.entry,
            content: cleanContent,
            tags,
          });
          onClose();
        } finally {
          setSaving(false);
        }
        return;
      }

      if (target.mode === "draft" && onSaveDraft) {
        onSaveDraft(target.index, {
          kind: "note",
          content: cleanContent,
          tags,
          confidence: 1,
          rawClause: target.draft.rawClause,
        });
        onClose();
      }
      return;
    }

    const cleanRemTitle = remTitle.trim();
    if (!cleanRemTitle) {
      setError("Alert title cannot be empty.");
      return;
    }
    const parsedDue = remDueAt ? new Date(remDueAt) : new Date(Date.now() + 86_400_000);
    if (Number.isNaN(parsedDue.getTime())) {
      setError("Choose a valid due date and time.");
      return;
    }
    const offsets =
      remKind === "trial_exit"
        ? [48, 12, 0]
        : remKind === "warranty_expiry"
        ? [168, 48, 0]
        : [24, 2, 0];

    if (target.mode === "saved-reminder" && onSaveReminder) {
      setSaving(true);
      try {
        await onSaveReminder({
          ...target.entry,
          title: cleanRemTitle,
          kind: remKind,
          dueAt: parsedDue.toISOString(),
          alertOffsetsHours: offsets,
          completed: remCompleted,
          completedAt: remCompleted
            ? target.entry.completedAt ?? new Date().toISOString()
            : undefined,
        });
        onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    if (target.mode === "draft" && onSaveDraft) {
      onSaveDraft(target.index, {
        kind: "reminder",
        title: cleanRemTitle,
        reminderKind: remKind,
        dueAt: parsedDue.toISOString(),
        duePrecision: "exact_time",
        alertOffsetsHours: offsets,
        confidence: 1,
        rawClause: target.draft.rawClause,
      });
      onClose();
    }
  };

  const segmentOptions = [
    { id: "spend" as const, label: "Spend", disabled: !isDraftMode && activeTab !== "spend" },
    { id: "iou" as const, label: "Split/IOU", disabled: !isDraftMode && activeTab !== "iou" },
    { id: "reminder" as const, label: "Alert", disabled: !isDraftMode && activeTab !== "reminder" },
    { id: "note" as const, label: "Note", disabled: !isDraftMode && activeTab !== "note" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit entry"
      data-testid="edit-entry-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[95dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        {/* Top Sheet Handle + Title */}
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.02em]">
              {isDraftMode ? "Edit Draft" : "Edit Entry"}
            </h2>
            <p className="nv-meta-quiet">Saved privately on device</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-4">
            {isDraftMode && (
              <SegmentedControl
                ariaLabel="Entry type"
                surface="sheet"
                size="sm"
                value={activeTab}
                onChange={(next) => {
                  setActiveTab(next);
                  setAmountKeypadActive(false);
                }}
                options={segmentOptions}
              />
            )}

            {activeTab === "spend" && (
              <div className="space-y-3.5">
                <div>
                  <label htmlFor="nv-edit-spend-amount" className="nv-label-quiet block mb-1.5">
                    Amount ({curSymbol})
                  </label>
                  <div className="flex items-center gap-2 rounded-[18px] bg-[var(--nv-surface-2)] px-4 py-2">
                    <span className="font-mono-num text-[22px] font-semibold text-[var(--nv-muted)]">
                      {curSymbol}
                    </span>
                    <input
                      id="nv-edit-spend-amount"
                      type="text"
                      inputMode="none"
                      value={spendAmount}
                      onFocus={() => setAmountKeypadActive(true)}
                      onClick={() => setAmountKeypadActive(true)}
                      onChange={(e) => setSpendAmount(e.target.value)}
                      className="font-mono-num min-h-[44px] w-full bg-transparent text-[28px] font-bold tracking-[-0.02em] text-[var(--nv-ink)] focus:outline-none"
                      placeholder="0"
                    />
                    {showAmountKeypad && (
                      <button
                        type="button"
                        onClick={() => setAmountKeypadActive(false)}
                        className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-accent-ink)] shrink-0"
                      >
                        Done
                      </button>
                    )}
                  </div>
                </div>

                {!showAmountKeypad && (
                  <>
                    <div>
                      <label htmlFor="nv-edit-spend-title" className="nv-label-quiet block mb-1.5">
                        Title
                      </label>
                      <input
                        id="nv-edit-spend-title"
                        type="text"
                        enterKeyHint="done"
                        value={spendTitle}
                        onChange={(e) => setSpendTitle(e.target.value)}
                        className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                        placeholder="Coffee, Fuel, Groceries..."
                      />
                    </div>

                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="nv-edit-spend-type" className="nv-label-quiet block mb-1.5">
                          Type
                        </label>
                        <select
                          id="nv-edit-spend-type"
                          value={spendDirection}
                          onChange={(e) => setSpendDirection(e.target.value as SpendDirection)}
                          className="nv-input w-full px-3 py-2.5 text-[13px]"
                        >
                          <option value="expense">Expense</option>
                          <option value="income">Income / Refund</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="nv-edit-spend-cat" className="nv-label-quiet block mb-1.5">
                          Category
                        </label>
                        <select
                          id="nv-edit-spend-cat"
                          value={spendCategory}
                          onChange={(e) => setSpendCategory(e.target.value as SpendCategory)}
                          className="nv-input w-full px-3 py-2.5 text-[13px]"
                        >
                          {SPEND_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="nv-edit-spend-mode" className="nv-label-quiet block mb-1.5">
                          Payment Mode
                        </label>
                        <select
                          id="nv-edit-spend-mode"
                          value={spendMode}
                          onChange={(e) => setSpendMode(e.target.value as PaymentMode)}
                          className="nv-input w-full px-3 py-2.5 text-[13px]"
                        >
                          <option value="upi">UPI</option>
                          <option value="card">Card</option>
                          <option value="cash">Cash</option>
                          <option value="bank">Bank Transfer</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="nv-edit-spend-date" className="nv-label-quiet block mb-1.5">
                          Date
                        </label>
                        <input
                          id="nv-edit-spend-date"
                          type="date"
                          value={spendDate}
                          onChange={(e) => setSpendDate(e.target.value)}
                          className="nv-input font-mono-num w-full px-3 py-2.5 text-[13px]"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === "iou" && (
              <div className="space-y-3.5">
                <div>
                  <label htmlFor="nv-edit-iou-amount" className="nv-label-quiet block mb-1.5">
                    Amount ({curSymbol})
                  </label>
                  <div className="flex items-center gap-2 rounded-[18px] bg-[var(--nv-surface-2)] px-4 py-2">
                    <span className="font-mono-num text-[22px] font-semibold text-[var(--nv-muted)]">
                      {curSymbol}
                    </span>
                    <input
                      id="nv-edit-iou-amount"
                      type="text"
                      inputMode="none"
                      value={iouAmount}
                      onFocus={() => setAmountKeypadActive(true)}
                      onClick={() => setAmountKeypadActive(true)}
                      onChange={(e) => setIouAmount(e.target.value)}
                      className="font-mono-num min-h-[44px] w-full bg-transparent text-[28px] font-bold tracking-[-0.02em] text-[var(--nv-ink)] focus:outline-none"
                      placeholder="0"
                    />
                    {showAmountKeypad && (
                      <button
                        type="button"
                        onClick={() => setAmountKeypadActive(false)}
                        className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-accent-ink)] shrink-0"
                      >
                        Done
                      </button>
                    )}
                  </div>
                </div>

                {!showAmountKeypad && (
                  <>
                    <div>
                      <label htmlFor="nv-edit-iou-person" className="nv-label-quiet block mb-1.5">
                        Person
                      </label>
                      <input
                        id="nv-edit-iou-person"
                        type="text"
                        enterKeyHint="next"
                        value={iouPerson}
                        onChange={(e) => setIouPerson(e.target.value)}
                        className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                        placeholder="Aman"
                      />
                    </div>

                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="nv-edit-iou-dir" className="nv-label-quiet block mb-1.5">
                          Direction
                        </label>
                        <select
                          id="nv-edit-iou-dir"
                          value={iouDirection}
                          onChange={(e) => setIouDirection(e.target.value as IouDirection)}
                          className="nv-input w-full px-3 py-2.5 text-[13px]"
                        >
                          <option value="owed_to_me">They owe me</option>
                          <option value="i_owe">I owe them</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="nv-edit-iou-note" className="nv-label-quiet block mb-1.5">
                          Note
                        </label>
                        <input
                          id="nv-edit-iou-note"
                          type="text"
                          enterKeyHint="done"
                          value={iouNote}
                          onChange={(e) => setIouNote(e.target.value)}
                          className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                          placeholder="Dinner split, cab share..."
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === "reminder" && (
              <div className="space-y-3.5">
                <div>
                  <label htmlFor="nv-edit-rem-title" className="nv-label-quiet block mb-1.5">
                    Alert Title
                  </label>
                  <input
                    id="nv-edit-rem-title"
                    type="text"
                    enterKeyHint="done"
                    value={remTitle}
                    onChange={(e) => setRemTitle(e.target.value)}
                    className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                    placeholder="Cancel Netflix Trial"
                  />
                </div>

                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="nv-edit-rem-kind" className="nv-label-quiet block mb-1.5">
                      Alert Kind
                    </label>
                    <select
                      id="nv-edit-rem-kind"
                      value={remKind}
                      onChange={(e) => setRemKind(e.target.value as ReminderKind)}
                      className="nv-input w-full px-3 py-2.5 text-[13px]"
                    >
                      <option value="trial_exit">Trial Alert</option>
                      <option value="bill_due">Bill / EMI Due</option>
                      <option value="warranty_expiry">Warranty</option>
                      <option value="task">Task Reminder</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="nv-edit-rem-due" className="nv-label-quiet block mb-1.5">
                      Due Date &amp; Time
                    </label>
                    <input
                      id="nv-edit-rem-due"
                      type="datetime-local"
                      value={remDueAt}
                      onChange={(e) => setRemDueAt(e.target.value)}
                      className="nv-input font-mono-num w-full px-2.5 py-2.5 text-[12px]"
                    />
                  </div>
                </div>

                {target.mode === "saved-reminder" && (
                  <label className="flex min-h-[48px] items-center gap-3 rounded-[16px] bg-[var(--nv-surface-2)] px-4 py-2.5 text-[13px] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remCompleted}
                      onChange={(e) => setRemCompleted(e.target.checked)}
                      className="h-5 w-5 accent-[var(--nv-accent)]"
                    />
                    Mark alert completed
                  </label>
                )}
              </div>
            )}

            {activeTab === "note" && (
              <div className="space-y-3.5">
                <div>
                  <label htmlFor="nv-edit-note-content" className="nv-label-quiet block mb-1.5">
                    Note Content
                  </label>
                  <textarea
                    id="nv-edit-note-content"
                    rows={3}
                    enterKeyHint="send"
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing &&
                        noteContent.trim().length > 0
                      ) {
                        e.preventDefault();
                        void handleSave();
                      }
                    }}
                    className="nv-input w-full px-3.5 py-2.5 text-[14px] leading-relaxed"
                    placeholder="Wi-Fi password, locker PIN, quick note..."
                  />
                </div>

                <div>
                  <label htmlFor="nv-edit-note-tags" className="nv-label-quiet block mb-1.5">
                    Tags
                  </label>
                  <input
                    id="nv-edit-note-tags"
                    type="text"
                    enterKeyHint="done"
                    value={noteTags}
                    onChange={(e) => setNoteTags(e.target.value)}
                    className="nv-input w-full px-3.5 py-2.5 text-[13px]"
                    placeholder="bank, home, wifi"
                  />
                </div>
              </div>
            )}

            {/* Shared NumericKeypad replacing lower half when editing amount */}
            {showAmountKeypad && (
              <div className="nv-fade-enter pt-1">
                <NumericKeypad
                  testId="edit-amount-keypad"
                  surface="sheet"
                  allowDecimal
                  onDigit={(d) => handleKeypadInput(d)}
                  onDecimal={() => handleKeypadInput(".")}
                  onBackspace={() => handleKeypadInput("backspace")}
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[16px] bg-[var(--nv-danger-soft)] px-3.5 py-2.5 text-[12px] font-medium text-[var(--nv-danger)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer: Compact row keeping Save + Delete always visible above mobile keyboard */}
          <div className="shrink-0 flex items-center gap-2 px-5 pt-2 pb-3">
            {!isDraftMode && onDeleteEntry && (
              <button
                type="button"
                data-testid="edit-delete-entry-btn"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    void hideMobileKeyboard();
                    await onDeleteEntry();
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="nv-btn-tertiary px-3.5 text-[13px] text-[var(--nv-danger)]"
              >
                Delete
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="nv-btn-primary flex-1 px-5 text-[14px]"
            >
              <Check className="h-4 w-4" />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

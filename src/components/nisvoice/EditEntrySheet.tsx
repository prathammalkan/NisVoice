"use client";

import React, { useState } from "react";
import { AlertCircle, Check, X } from "lucide-react";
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
} from "@/lib/nisvoice/types";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { CURRENCY_META, SPEND_CATEGORIES } from "@/lib/nisvoice/types";

export type EditSheetTarget =
  | { mode: "saved-spend"; entry: SpendEntry }
  | { mode: "saved-iou"; entry: IouEntry }
  | { mode: "saved-reminder"; entry: ReminderEntry }
  | { mode: "draft"; index: number; draft: ParsedActionDraft };

interface EditEntrySheetProps {
  target: EditSheetTarget | null;
  onClose: () => void;
  onSaveSpend?: (entry: SpendEntry) => Promise<void>;
  onSaveIou?: (entry: IouEntry) => Promise<void>;
  onSaveReminder?: (entry: ReminderEntry) => Promise<void>;
  onSaveDraft?: (index: number, nextDraft: ParsedActionDraft) => void;
}

type EditorTab = "spend" | "iou" | "reminder";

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
  } else if (target.mode === "draft") {
    if (target.draft.kind === "spend") {
      initialTab = "spend";
      spendTitle = target.draft.title;
      spendAmount = String(target.draft.amount);
      spendDirection = target.draft.direction;
      spendCategory = target.draft.category;
      spendMode = target.draft.paymentMode;
      spendDate = isoToLocalInputDate(target.draft.occurredAt);
    } else if (target.draft.kind === "iou") {
      initialTab = "iou";
      iouPerson = target.draft.person;
      iouAmount = String(target.draft.amount);
      iouDirection = target.draft.direction;
      iouNote = target.draft.note;
    } else if (target.draft.kind === "reminder") {
      initialTab = "reminder";
      remTitle = target.draft.title;
      remKind = target.draft.reminderKind;
      remDueAt = isoToLocalInputDateTime(target.draft.dueAt);
      remCompleted = false;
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
      onSaveDraft={props.onSaveDraft}
    />
  );
}

function EditEntrySheetInner({
  target,
  onClose,
  onSaveSpend,
  onSaveIou,
  onSaveReminder,
  onSaveDraft,
}: Omit<EditEntrySheetProps, "target"> & { target: EditSheetTarget }) {
  const { snapshot } = useNisVoice();
  const entryCurrency =
    target.mode === "saved-spend" || target.mode === "saved-iou"
      ? (target.entry.currency ?? snapshot.settings.currency ?? "INR")
      : (snapshot.settings.currency ?? "INR");
  const curSymbol = CURRENCY_META[entryCurrency]?.symbol.trim() ?? "₹";
  const init = deriveInitialFormState(target);
  const [activeTab, setActiveTab] = useState<EditorTab>(init.initialTab);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const isDraftMode = target.mode === "draft";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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
          direction: iouDirection,
          note: iouNote.trim(),
          confidence: 1,
          rawClause: target.draft.rawClause,
        });
        onClose();
      }
      return;
    }

    const cleanRemTitle = remTitle.trim();
    if (!cleanRemTitle) {
      setError("Reminder title cannot be empty.");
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit entry"
      data-testid="edit-entry-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] shadow-2xl overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between border-b border-[#E4E6EB] dark:border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-[17px] font-bold tracking-[-0.01em]">
              {isDraftMode ? "Edit Draft Entry" : "Edit Entry"}
            </h2>
            <p className="text-[11px] text-[#6C737E] dark:text-slate-400">
              Updates stay saved privately on your device
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E6EB] dark:border-white/10 text-[#6C737E] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-1">
            {(
              [
                { id: "spend", label: "Spend" },
                { id: "iou", label: "Split / IOU" },
                { id: "reminder", label: "Radar Alert" },
              ] as const
            ).map((tab) => {
              const disabled = !isDraftMode && activeTab !== tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg py-1.5 text-[12px] font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] shadow-xs"
                      : "text-[#6C737E] dark:text-slate-500 disabled:opacity-40"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === "spend" && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={spendTitle}
                  onChange={(e) => setSpendTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#1648F5] dark:focus:border-[#4D78FF]"
                  placeholder="Coffee, Fuel, Groceries..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Amount ({curSymbol})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={spendAmount}
                    onChange={(e) => setSpendAmount(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#1648F5] dark:focus:border-[#4D78FF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Type
                  </label>
                  <select
                    value={spendDirection}
                    onChange={(e) => setSpendDirection(e.target.value as SpendDirection)}
                    className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[13px] outline-none focus:border-[#1648F5]"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income / Refund</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    value={spendCategory}
                    onChange={(e) => setSpendCategory(e.target.value as SpendCategory)}
                    className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[13px] outline-none focus:border-[#1648F5]"
                  >
                    {SPEND_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={spendMode}
                    onChange={(e) => setSpendMode(e.target.value as PaymentMode)}
                    className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[13px] outline-none focus:border-[#1648F5]"
                  >
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="cash">Cash</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={spendDate}
                  onChange={(e) => setSpendDate(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#1648F5]"
                />
              </div>
            </div>
          )}

          {activeTab === "iou" && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                  Person
                </label>
                <input
                  type="text"
                  value={iouPerson}
                  onChange={(e) => setIouPerson(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#1648F5]"
                  placeholder="Aman"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Amount ({curSymbol})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={iouAmount}
                    onChange={(e) => setIouAmount(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#1648F5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Direction
                  </label>
                  <select
                    value={iouDirection}
                    onChange={(e) => setIouDirection(e.target.value as IouDirection)}
                    className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[13px] outline-none focus:border-[#1648F5]"
                  >
                    <option value="owed_to_me">They owe me</option>
                    <option value="i_owe">I owe them</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                  Note
                </label>
                <input
                  type="text"
                  value={iouNote}
                  onChange={(e) => setIouNote(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#1648F5]"
                  placeholder="Dinner split, cab share..."
                />
              </div>
            </div>
          )}

          {activeTab === "reminder" && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                  Alert Title
                </label>
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#1648F5]"
                  placeholder="Cancel Netflix Trial"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Alert Kind
                  </label>
                  <select
                    value={remKind}
                    onChange={(e) => setRemKind(e.target.value as ReminderKind)}
                    className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[13px] outline-none focus:border-[#1648F5]"
                  >
                    <option value="trial_exit">Trial Guard</option>
                    <option value="bill_due">Bill / EMI Due</option>
                    <option value="warranty_expiry">Warranty</option>
                    <option value="task">Task Reminder</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C737E] dark:text-slate-400 mb-1">
                    Due Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={remDueAt}
                    onChange={(e) => setRemDueAt(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2.5 text-[12px] outline-none focus:border-[#1648F5]"
                  />
                </div>
              </div>

              {target.mode === "saved-reminder" && (
                <label className="flex items-center gap-2.5 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[13px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remCompleted}
                    onChange={(e) => setRemCompleted(e.target.checked)}
                    className="h-4 w-4 accent-[#1648F5]"
                  />
                  Mark alert completed
                </label>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-[#C81E1E]/35 bg-[#C81E1E]/10 px-3 py-2 text-[12px] font-medium text-[#C81E1E] dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          </div>

          <div className="shrink-0 flex gap-2.5 border-t border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 py-3 text-[13px] font-semibold text-[#6C737E] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1648F5] dark:bg-[#4D78FF] py-3 text-[13px] font-semibold text-white active:scale-[0.98] disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

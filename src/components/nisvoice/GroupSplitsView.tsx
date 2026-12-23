"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Edit3,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  AnimatedAmount,
  FlatListGroup,
  FlatListRow,
  NumericKeypad,
  TonalCard,
  formatKeypadAmount,
} from "@/components/nisvoice/shared";
import { simplifyGroupDebts } from "@/lib/nisvoice/ledger-math";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";
import { hideMobileKeyboard } from "@/lib/nisvoice/use-mobile-keyboard";
import {
  CURRENCY_META,
  SPEND_CATEGORIES,
  type GroupExpenseEntry,
  type SpendCategory,
  type SupportedCurrency,
} from "@/lib/nisvoice/types";

const AVATAR_TONES = [
  "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]",
  "bg-[var(--nv-success-soft)] text-[var(--nv-success)]",
  "bg-[var(--nv-warning-soft)] text-[var(--nv-warning)]",
  "bg-purple-500/15 text-purple-700 dark:text-purple-300",
];

function EditGroupExpenseModal({
  groupId,
  members,
  groupCurrency,
  expense,
  onClose,
  onSave,
  onDelete,
}: {
  groupId: string;
  members: string[];
  groupCurrency: SupportedCurrency;
  expense: GroupExpenseEntry;
  onClose: () => void;
  onSave: (groupId: string, updated: GroupExpenseEntry) => Promise<void>;
  onDelete: (groupId: string, expenseId: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(expense.title);
  const [amount, setAmount] = useState(String(expense.amount));
  const [showKeypad, setShowKeypad] = useState(false);
  const [paidBy, setPaidBy] = useState(
    members.includes(expense.paidBy) ? expense.paidBy : members[0] ?? expense.paidBy
  );
  const [category, setCategory] = useState<SpendCategory>(expense.category);
  const [dateLabel, setDateLabel] = useState(expense.dateLabel);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const curSymbol = CURRENCY_META[groupCurrency]?.symbol.trim() ?? "₹";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanTitle = title.trim();
    const parsedAmt = Number(amount);
    if (!cleanTitle) {
      setError("Expense title cannot be empty.");
      return;
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt < 0.01) {
      setError("Enter an amount of at least 0.01.");
      return;
    }
    setSaving(true);
    void hideMobileKeyboard();
    try {
      await onSave(groupId, {
        ...expense,
        title: cleanTitle,
        amount: Math.round(parsedAmt * 100) / 100,
        paidBy,
        category,
        dateLabel: dateLabel.trim() || expense.dateLabel,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit group expense"
      data-testid="edit-group-expense-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[95dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.02em]">
              Edit Group Expense
            </h2>
            <p className="nv-meta-quiet">Updates group transfers automatically</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close group expense editor"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-3.5">
            <div>
              <label htmlFor="nv-ge-amount" className="nv-label-quiet block mb-1.5">
                Amount ({curSymbol})
              </label>
              <div className="flex items-center gap-2 rounded-[18px] bg-[var(--nv-surface-2)] px-4 py-2">
                <span className="font-mono-num text-[22px] font-semibold text-[var(--nv-muted)]">
                  {curSymbol}
                </span>
                <input
                  id="nv-ge-amount"
                  type="text"
                  inputMode="none"
                  value={amount}
                  onFocus={() => setShowKeypad(true)}
                  onClick={() => setShowKeypad(true)}
                  onChange={(e) => setAmount(e.target.value)}
                  className="font-mono-num min-h-[44px] w-full bg-transparent text-[28px] font-bold text-[var(--nv-ink)] focus:outline-none"
                />
                {showKeypad && (
                  <button
                    type="button"
                    onClick={() => setShowKeypad(false)}
                    className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-accent-ink)] shrink-0"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>

            {!showKeypad ? (
              <>
                <div>
                  <label htmlFor="nv-ge-title" className="nv-label-quiet block mb-1.5">
                    Title
                  </label>
                  <input
                    id="nv-ge-title"
                    type="text"
                    enterKeyHint="next"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="nv-input w-full px-3.5 py-2.5 text-[14px]"
                  />
                </div>

                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="nv-ge-paidby" className="nv-label-quiet block mb-1.5">
                      Paid By
                    </label>
                    <select
                      id="nv-ge-paidby"
                      value={paidBy}
                      onChange={(e) => setPaidBy(e.target.value)}
                      className="nv-input w-full px-3 py-2.5 text-[13px]"
                    >
                      {members.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="nv-ge-cat" className="nv-label-quiet block mb-1.5">
                      Category
                    </label>
                    <select
                      id="nv-ge-cat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as SpendCategory)}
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

                <div>
                  <label htmlFor="nv-ge-date" className="nv-label-quiet block mb-1.5">
                    Date Label
                  </label>
                  <input
                    id="nv-ge-date"
                    type="text"
                    enterKeyHint="done"
                    value={dateLabel}
                    onChange={(e) => setDateLabel(e.target.value)}
                    className="nv-input w-full px-3.5 py-2.5 text-[13px]"
                  />
                </div>
              </>
            ) : (
              <NumericKeypad
                surface="sheet"
                allowDecimal
                onDigit={(d) => setAmount((prev) => formatKeypadAmount(prev, d))}
                onDecimal={() => setAmount((prev) => formatKeypadAmount(prev, "."))}
                onBackspace={() =>
                  setAmount((prev) => formatKeypadAmount(prev, "backspace"))
                }
              />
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

          <div className="shrink-0 flex items-center gap-2 px-5 pt-2 pb-3">
            <button
              type="button"
              data-testid="edit-delete-group-expense-btn"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  void hideMobileKeyboard();
                  await onDelete(groupId, expense.id);
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              className="nv-btn-tertiary px-3.5 text-[13px] text-[var(--nv-danger)]"
            >
              Delete Expense
            </button>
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

interface GroupSplitsViewProps {
  selectedGroupId: string;
  onSelectGroupId: (id: string) => void;
  showNewGroupForm: boolean;
  onSetShowNewGroupForm: React.Dispatch<React.SetStateAction<boolean>>;
  showAddExpenseForm: boolean;
  onSetShowAddExpenseForm: React.Dispatch<React.SetStateAction<boolean>>;
}

export function GroupSplitsView({
  selectedGroupId,
  onSelectGroupId,
  showNewGroupForm,
  onSetShowNewGroupForm,
  showAddExpenseForm,
  onSetShowAddExpenseForm,
}: GroupSplitsViewProps) {
  const {
    snapshot,
    createTripGroup,
    addGroupExpense,
    updateGroupExpense,
    deleteGroupExpense,
    deleteTripGroup,
    toggleGroupSettlementPath,
    updateSettings,
  } = useNisVoice();

  const groups = useMemo(() => snapshot.tripGroups ?? [], [snapshot.tripGroups]);
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);
  const [editingExpense, setEditingExpense] = useState<{
    groupId: string;
    expense: GroupExpenseEntry;
  } | null>(null);
  const [visibleLedgerCount, setVisibleLedgerCount] = useState(35);
  const newGroupNameRef = useRef<HTMLInputElement | null>(null);
  const addExpenseTitleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (showNewGroupForm) {
      newGroupNameRef.current?.scrollIntoView({ block: "nearest" });
      newGroupNameRef.current?.focus();
    }
  }, [showNewGroupForm]);

  useEffect(() => {
    if (showAddExpenseForm) {
      addExpenseTitleRef.current?.scrollIntoView({ block: "nearest" });
      addExpenseTitleRef.current?.focus();
    }
  }, [showAddExpenseForm]);

  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDates, setNewGroupDates] = useState("");
  const [newGroupMembers, setNewGroupMembers] = useState("You, Aman, Riya");

  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expPaidBy, setExpPaidBy] = useState("You");
  const [expCategory, setExpCategory] = useState<SpendCategory>("Travel");

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null,
    [groups, selectedGroupId]
  );
  const groupCurrency = activeGroup?.currency ?? snapshot.settings.currency ?? "INR";
  const curSymbol = CURRENCY_META[groupCurrency]?.symbol ?? "₹";

  const effectivePaidBy =
    activeGroup && activeGroup.members.includes(expPaidBy)
      ? expPaidBy
      : activeGroup?.members[0] ?? "You";

  const debtSummary = useMemo(() => {
    if (!activeGroup) return null;
    return simplifyGroupDebts(activeGroup.members, activeGroup.expenses);
  }, [activeGroup]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newGroupName.trim();
    const memberList = newGroupMembers
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!cleanName || memberList.length === 0) return;

    const created = await createTripGroup(
      cleanName,
      newGroupDates.trim() || "Weekend",
      memberList
    );
    void hideMobileKeyboard();
    onSelectGroupId(created.id);
    setNewGroupName("");
    setNewGroupDates("");
    onSetShowNewGroupForm(false);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const cleanTitle = expTitle.trim();
    const parsedAmt = Number(expAmount);
    if (!cleanTitle || !Number.isFinite(parsedAmt) || parsedAmt <= 0) return;

    const label = new Date().toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });

    await addGroupExpense(activeGroup.id, {
      title: cleanTitle,
      paidBy: effectivePaidBy,
      amount: Math.round(parsedAmt * 100) / 100,
      participants: activeGroup.members,
      dateLabel: label,
      category: expCategory,
    });
    void hideMobileKeyboard();

    setExpTitle("");
    setExpAmount("");
    onSetShowAddExpenseForm(false);
  };

  return (
    <div className="space-y-5" data-testid="group-splits-view">
      {!snapshot.settings.groupsTipSeen && (
        <TonalCard
          as="section"
          surface="accent"
          radius="md"
          padding="sm"
          ariaLabel="Group splitting guide"
          testId="groups-micro-tip"
          className="nv-fade-enter flex items-start justify-between gap-2.5"
        >
          <div className="min-w-0 space-y-0.5 px-1 py-0.5">
            <p className="text-[12px] font-semibold text-[var(--nv-ink)]">
              How Group Splits Work
            </p>
            <p className="text-[12px] leading-relaxed text-[var(--nv-muted)]">
              Log who paid what and NisVoice combines balances into the fewest &ldquo;Who Pays Whom&rdquo; transfers — tap any transfer row to mark it settled.
            </p>
          </div>
          <button
            type="button"
            data-testid="dismiss-groups-tip-btn"
            onClick={() => void updateSettings({ groupsTipSeen: true })}
            aria-label="Dismiss group splitting guide"
            className="nv-btn-tertiary shrink-0 px-3 text-[12px] font-semibold text-[var(--nv-accent-ink)]"
          >
            Got it
          </button>
        </TonalCard>
      )}
      {/* Horizontal Scroll of Quiet Tonal Group Pills */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onSelectGroupId(g.id)}
              className={`nv-press min-h-[44px] shrink-0 rounded-full px-4 py-2 text-[12px] font-semibold ${
                activeGroup?.id === g.id
                  ? "bg-[var(--nv-ink)] text-[var(--nv-canvas)]"
                  : "bg-[var(--nv-surface-1)] text-[var(--nv-muted)]"
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onSetShowNewGroupForm((v) => !v)}
          className="nv-btn-secondary shrink-0 px-3.5 text-[12px] text-[var(--nv-accent-ink)]"
        >
          {showNewGroupForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          <span>{showNewGroupForm ? "Close" : "New Group"}</span>
        </button>
      </div>

      {showNewGroupForm && (
        <TonalCard surface="base" radius="lg" padding="md">
          <form onSubmit={(e) => void handleCreateGroup(e)} className="space-y-3">
            <p className="text-[14px] font-bold text-[var(--nv-ink)]">
              Create Group Ledger
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                ref={newGroupNameRef}
                type="text"
                enterKeyHint="next"
                aria-label="Group name"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onFocus={(e) => e.currentTarget.form?.scrollIntoView({ block: "nearest" })}
                placeholder="e.g., Goa Road Trip"
                className="nv-input px-3.5 py-2 text-[13px]"
                required
              />
              <input
                type="text"
                enterKeyHint="next"
                aria-label="Date range"
                value={newGroupDates}
                onChange={(e) => setNewGroupDates(e.target.value)}
                placeholder="e.g., Dec 12–15"
                className="nv-input px-3.5 py-2 text-[13px]"
              />
            </div>
            <input
              type="text"
              enterKeyHint="done"
              aria-label="Group members"
              value={newGroupMembers}
              onChange={(e) => setNewGroupMembers(e.target.value)}
              onFocus={(e) => e.currentTarget.form?.scrollIntoView({ block: "nearest" })}
              placeholder="Members (comma separated)"
              className="nv-input w-full px-3.5 py-2 text-[13px]"
              required
            />
            <button type="submit" className="nv-btn-primary w-full text-[13px]">
              Create Group Ledger
            </button>
          </form>
        </TonalCard>
      )}

      {!activeGroup || !debtSummary ? (
        <div className="py-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
            <Users className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="font-display text-[17px] font-bold">No group ledgers yet</p>
            <p className="text-[13px] text-[var(--nv-muted)]">
              Track shared trips, flat bills, and fewest-transfer settlements offline.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSetShowNewGroupForm(true)}
            className="nv-btn-primary px-6 text-[13px]"
          >
            <Plus className="h-4 w-4" />
            Create First Group
          </button>
        </div>
      ) : (
        <>
          {/* Group Header: Name, Overlapping Initial-Circle Avatars, Currency Badge, Tertiary Settings */}
          <TonalCard surface="base" radius="lg" padding="md" className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-[18px] font-bold tracking-[-0.02em] text-[var(--nv-ink)]">
                    {activeGroup.name}
                  </h3>
                  <span className="font-mono-num rounded-full bg-[var(--nv-surface-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--nv-ink)]">
                    {groupCurrency}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex -space-x-2" aria-hidden="true">
                    {activeGroup.members.slice(0, 6).map((member, idx) => (
                      <span
                        key={member}
                        className={`font-display flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ring-2 ring-[var(--nv-surface-1)] ${
                          AVATAR_TONES[idx % AVATAR_TONES.length]
                        }`}
                      >
                        {member.slice(0, 1).toUpperCase()}
                      </span>
                    ))}
                  </div>
                  <p className="text-[12px] text-[var(--nv-muted)] truncate">
                    {activeGroup.dateRange} · {groupCurrency} · {activeGroup.members.join(", ")}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={`Delete group ${activeGroup.name}`}
                  title="Delete group"
                  onClick={() =>
                    setConfirmDeleteGroupId((prev) =>
                      prev === activeGroup.id ? null : activeGroup.id
                    )
                  }
                  className="nv-btn-tertiary min-w-[44px] text-[var(--nv-danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSetShowAddExpenseForm((v) => !v)}
                  className="nv-btn-secondary shrink-0 px-3.5 text-[12px] text-[var(--nv-accent-ink)]"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  Add Expense
                </button>
              </div>
            </div>

            {confirmDeleteGroupId === activeGroup.id && (
              <div className="nv-fade-enter flex flex-wrap items-center justify-between gap-2 rounded-[18px] bg-[var(--nv-danger-soft)] p-3.5">
                <p className="text-[12px] font-semibold text-[var(--nv-ink)]">
                  Delete &ldquo;{activeGroup.name}&rdquo; ({activeGroup.expenses.length} expenses)?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteGroupId(null)}
                    className="nv-btn-secondary px-3 text-[11px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const targetId = activeGroup.id;
                      setConfirmDeleteGroupId(null);
                      if (selectedGroupId === targetId) onSelectGroupId("");
                      await deleteTripGroup(targetId);
                    }}
                    className="nv-press min-h-[44px] rounded-full bg-[var(--nv-danger)] px-3.5 py-2 text-[11px] font-semibold text-white"
                  >
                    Confirm Delete Group
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-[18px] bg-[var(--nv-surface-2)] p-3.5">
                <p className="nv-label-quiet">Total Spend</p>
                <p className="nv-num-hero mt-1 text-[22px] font-bold text-[var(--nv-ink)]">
                  <AnimatedAmount
                    value={debtSummary.totalSpend}
                    currency={groupCurrency}
                  />
                </p>
              </div>
              <div className="rounded-[18px] bg-[var(--nv-surface-2)] p-3.5">
                <p className="nv-label-quiet">Per Person</p>
                <p className="nv-num-hero mt-1 text-[22px] font-bold text-[var(--nv-accent-ink)]">
                  <AnimatedAmount
                    value={debtSummary.perHeadAvg}
                    currency={groupCurrency}
                  />
                </p>
              </div>
            </div>

            {showAddExpenseForm && (
              <form
                onSubmit={(e) => void handleAddExpense(e)}
                className="nv-fade-enter space-y-2.5 pt-2"
              >
                <div className="grid grid-cols-3 gap-2">
                  <input
                    ref={addExpenseTitleRef}
                    type="text"
                    enterKeyHint="next"
                    aria-label="Expense title"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    onFocus={(e) => e.currentTarget.form?.scrollIntoView({ block: "nearest" })}
                    placeholder="Expense title"
                    className="nv-input col-span-2 px-3.5 py-2 text-[13px]"
                    required
                  />
                  <input
                    type="number"
                    enterKeyHint="done"
                    aria-label="Expense amount"
                    min="0.01"
                    step="any"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    onFocus={(e) => e.currentTarget.form?.scrollIntoView({ block: "nearest" })}
                    placeholder={`${curSymbol} Amt`}
                    className="nv-input font-mono-num px-3 py-2 text-[13px]"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                  <select
                    aria-label="Paid by member"
                    value={effectivePaidBy}
                    onChange={(e) => setExpPaidBy(e.target.value)}
                    className="nv-input px-3 py-2 text-[12px]"
                  >
                    {activeGroup.members.map((m) => (
                      <option key={m} value={m}>
                        Paid by {m}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Expense category"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as SpendCategory)}
                    className="nv-input px-3 py-2 text-[12px]"
                  >
                    {SPEND_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="nv-btn-primary w-full text-[13px]">
                  Save Group Expense
                </button>
              </form>
            )}
          </TonalCard>

          {/* Who Pays Whom (Fewest Transfers) as FlatListRow */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <p className="nv-label-quiet">Who Pays Whom (Fewest Transfers)</p>
              <span className="font-mono-num text-[12px] font-semibold text-[var(--nv-accent-ink)]">
                {debtSummary.transfers.length} transfer{debtSummary.transfers.length === 1 ? "" : "s"}
              </span>
            </div>

            {debtSummary.transfers.length === 0 ? (
              <p className="py-3 px-1 text-[13px] text-[var(--nv-muted)]">
                Everyone in {activeGroup.name} is balanced.
              </p>
            ) : (
              <FlatListGroup>
                {debtSummary.transfers.map((tr) => {
                  const key = `${tr.from}->${tr.to}`;
                  const isPaid = (activeGroup.settledPathKeys ?? []).includes(key);
                  return (
                    <FlatListRow
                      key={key}
                      muted={isPaid}
                      title={
                        <span className="inline-flex items-center gap-1.5">
                          <span className={isPaid ? "line-through" : ""}>{tr.from}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[var(--nv-muted)]" />
                          <span className={isPaid ? "line-through" : ""}>{tr.to}</span>
                        </span>
                      }
                      trailing={
                        <div className="flex items-center gap-2.5">
                          <AnimatedAmount
                            value={tr.amount}
                            currency={groupCurrency}
                            className="text-[15px] font-bold text-[var(--nv-ink)]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void toggleGroupSettlementPath(activeGroup.id, key)
                            }
                            className={`nv-press inline-flex min-h-[44px] items-center gap-1 rounded-full px-4 py-2 text-[12px] font-semibold ${
                              isPaid
                                ? "bg-[var(--nv-success-soft)] text-[var(--nv-success)]"
                                : "bg-[var(--nv-surface-2)] text-[var(--nv-ink)]"
                            }`}
                          >
                            {isPaid && <Check className="h-3.5 w-3.5" />}
                            {isPaid ? "Paid" : "Settle"}
                          </button>
                        </div>
                      }
                    />
                  );
                })}
              </FlatListGroup>
            )}
          </section>

          {/* Group Expense Log as FlatListRow */}
          <section className="space-y-2.5">
            <p className="nv-label-quiet px-1">
              Group Ledger ({activeGroup.expenses.length})
            </p>
            {activeGroup.expenses.length === 0 ? (
              <p className="py-2 px-1 text-[13px] text-[var(--nv-muted)]">
                No expenses logged in this group yet.
              </p>
            ) : (
              <FlatListGroup>
                {activeGroup.expenses.slice(0, visibleLedgerCount).map((ex) => (
                  <FlatListRow
                    key={ex.id}
                    title={ex.title}
                    subtitle={`Paid by ${ex.paidBy} · ${ex.participants.length} way · ${ex.dateLabel}`}
                    trailing={
                      <div className="flex items-center gap-1.5">
                        <AnimatedAmount
                          value={ex.amount}
                          currency={groupCurrency}
                          className="text-[15px] font-bold text-[var(--nv-ink)]"
                        />
                        <button
                          type="button"
                          aria-label={`Edit ${ex.title}`}
                          onClick={() =>
                            setEditingExpense({ groupId: activeGroup.id, expense: ex })
                          }
                          className="nv-icon-btn"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    }
                  />
                ))}
                {activeGroup.expenses.length > visibleLedgerCount && (
                  <div className="p-2">
                    <button
                      type="button"
                      onClick={() => setVisibleLedgerCount((c) => c + 35)}
                      className="nv-btn-tertiary w-full text-[12px] text-[var(--nv-accent-ink)]"
                    >
                      Show {Math.min(35, activeGroup.expenses.length - visibleLedgerCount)} more
                    </button>
                  </div>
                )}
              </FlatListGroup>
            )}
          </section>
        </>
      )}

      {editingExpense && (
        <EditGroupExpenseModal
          key={editingExpense.expense.id}
          groupId={editingExpense.groupId}
          members={
            groups.find((g) => g.id === editingExpense.groupId)?.members ?? [
              editingExpense.expense.paidBy,
            ]
          }
          groupCurrency={
            groups.find((g) => g.id === editingExpense.groupId)?.currency ??
            snapshot.settings.currency ??
            "INR"
          }
          expense={editingExpense.expense}
          onClose={() => setEditingExpense(null)}
          onSave={updateGroupExpense}
          onDelete={deleteGroupExpense}
        />
      )}
    </div>
  );
}

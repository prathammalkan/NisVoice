"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, ArrowRight, Check, Edit3, Plus, Trash2, Users, X } from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { formatMoney, simplifyGroupDebts } from "@/lib/nisvoice/ledger-math";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";
import {
  CURRENCY_META,
  SPEND_CATEGORIES,
  type GroupExpenseEntry,
  type SpendCategory,
  type SupportedCurrency,
} from "@/lib/nisvoice/types";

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] shadow-2xl overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between border-b border-[#E4E6EB] dark:border-white/10 px-5 py-4">
          <h2 className="font-display text-[17px] font-bold tracking-[-0.01em]">
            Edit Group Expense
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close group expense editor"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E4E6EB] dark:border-white/10 text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-3">
            <div>
              <label htmlFor="nv-ge-title" className="block text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400 mb-1">
                Title
              </label>
              <input
                id="nv-ge-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor="nv-ge-amount" className="block text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400 mb-1">
                  Amount ({curSymbol})
                </label>
                <input
                  id="nv-ge-amount"
                  type="number"
                  min="0.01"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="font-mono-num min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[14px]"
                />
              </div>
              <div>
                <label htmlFor="nv-ge-date" className="block text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400 mb-1">
                  Date Label
                </label>
                <input
                  id="nv-ge-date"
                  type="text"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[13px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor="nv-ge-paidby" className="block text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400 mb-1">
                  Paid By
                </label>
                <select
                  id="nv-ge-paidby"
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[13px]"
                >
                  {members.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nv-ge-cat" className="block text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400 mb-1">
                  Category
                </label>
                <select
                  id="nv-ge-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SpendCategory)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5 text-[13px]"
                >
                  {SPEND_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-[#C81E1E]/35 bg-[#C81E1E]/10 px-3 py-2 text-[12px] font-medium text-[#C81E1E] dark:text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="shrink-0 space-y-2 border-t border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-5 py-2.5">
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 py-2.5 text-[13px] font-semibold text-[#575F6B] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] py-2.5 text-[13px] font-semibold text-white"
              >
                <Check className="h-4 w-4" />
                Save Changes
              </button>
            </div>
            <button
              type="button"
              data-testid="edit-delete-group-expense-btn"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onDelete(groupId, expense.id);
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C81E1E]/35 bg-[#C81E1E]/5 py-2 text-[12px] font-semibold text-[#C81E1E] dark:text-red-400 hover:bg-[#C81E1E]/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Expense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function GroupSplitsView() {
  const {
    snapshot,
    createTripGroup,
    addGroupExpense,
    updateGroupExpense,
    deleteGroupExpense,
    deleteTripGroup,
    toggleGroupSettlementPath,
  } = useNisVoice();

  const groups = useMemo(() => snapshot.tripGroups ?? [], [snapshot.tripGroups]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);
  const [editingExpense, setEditingExpense] = useState<{
    groupId: string;
    expense: GroupExpenseEntry;
  } | null>(null);
  const [visibleLedgerCount, setVisibleLedgerCount] = useState(35);
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [showAddExpenseForm, setShowAddExpenseForm] = useState(false);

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
    setSelectedGroupId(created.id);
    setNewGroupName("");
    setNewGroupDates("");
    setShowNewGroupForm(false);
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

    setExpTitle("");
    setExpAmount("");
    setShowAddExpenseForm(false);
  };

  return (
    <div className="space-y-3" data-testid="group-splits-view">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGroupId(g.id)}
              className={`min-h-[44px] shrink-0 rounded-full px-3.5 py-2.5 text-[12px] font-semibold transition ${
                activeGroup?.id === g.id
                  ? "bg-[#111315] dark:bg-[#2554EB] text-white"
                  : "border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#575F6B] dark:text-slate-300"
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowNewGroupForm((v) => !v)}
          className="min-h-[44px] shrink-0 inline-flex items-center gap-1 rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3.5 py-2.5 text-[11px] font-semibold text-[#1648F5] dark:text-[#4D78FF]"
        >
          {showNewGroupForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          <span>{showNewGroupForm ? "Close" : "New Group"}</span>
        </button>
      </div>

      {showNewGroupForm && (
        <form
          onSubmit={(e) => void handleCreateGroup(e)}
          className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-3.5 space-y-2.5 chassis-shadow"
        >
          <p className="text-[12px] font-bold text-[#111315] dark:text-[#F3F4F6]">
            Create Trip or Flat Group
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              aria-label="Group name"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g., Goa Road Trip"
              className="min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
              required
            />
            <input
              type="text"
              aria-label="Date range"
              value={newGroupDates}
              onChange={(e) => setNewGroupDates(e.target.value)}
              placeholder="e.g., Dec 12–15"
              className="min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
            />
          </div>
          <input
            type="text"
            aria-label="Group members"
            value={newGroupMembers}
            onChange={(e) => setNewGroupMembers(e.target.value)}
            placeholder="Members (comma separated)"
            className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
            required
          />
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] py-2.5 text-[12px] font-semibold text-white"
          >
            Create Group Ledger
          </button>
        </form>
      )}

      {!activeGroup || !debtSummary ? (
        <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-6 text-center chassis-shadow">
          <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 text-[#1648F5] dark:text-[#7FA2FF]">
            <Users className="h-5 w-5" />
          </div>
          <p className="font-display text-[15px] font-bold">No trip or group ledgers yet</p>
          <p className="mt-1 text-[12px] text-[#575F6B] dark:text-slate-400">
            Track shared trips, flat bills, and auto-simplified settle-up paths offline.
          </p>
          <button
            type="button"
            onClick={() => setShowNewGroupForm(true)}
            className="mt-3.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Create First Group
          </button>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-[16px] font-bold tracking-[-0.01em] text-[#111315] dark:text-[#F3F4F6]">
                  {activeGroup.name}
                </h3>
                <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                  {activeGroup.dateRange} · {groupCurrency} · {activeGroup.members.join(", ")}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label={`Delete group ${activeGroup.name}`}
                  onClick={() =>
                    setConfirmDeleteGroupId((prev) =>
                      prev === activeGroup.id ? null : activeGroup.id
                    )
                  }
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E4E6EB] dark:border-white/10 text-[#575F6B] dark:text-slate-300 hover:text-[#C81E1E]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddExpenseForm((v) => !v)}
                  className="min-h-[44px] shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-full border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-3.5 py-2 text-[11px] font-semibold text-white active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  Add Expense
                </button>
              </div>
            </div>

            {confirmDeleteGroupId === activeGroup.id && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C81E1E]/35 bg-[#C81E1E]/10 px-3 py-2.5">
                <p className="text-[12px] font-medium text-[#111315] dark:text-[#F3F4F6]">
                  Delete &ldquo;{activeGroup.name}&rdquo; ({activeGroup.expenses.length} expenses)?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteGroupId(null)}
                    className="min-h-[44px] rounded-lg border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-1.5 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const targetId = activeGroup.id;
                      setConfirmDeleteGroupId(null);
                      if (selectedGroupId === targetId) setSelectedGroupId("");
                      await deleteTripGroup(targetId);
                    }}
                    className="min-h-[44px] rounded-lg border border-transparent bg-[#C81E1E] px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    Confirm Delete Group
                  </button>
                </div>
              </div>
            )}

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                  Total Trip Spend
                </p>
                <p className="font-mono-num mt-0.5 text-[18px] font-bold text-[#111315] dark:text-[#F3F4F6]">
                  {formatMoney(debtSummary.totalSpend, groupCurrency)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                  Per Person Share
                </p>
                <p className="font-mono-num mt-0.5 text-[18px] font-bold text-[#1648F5] dark:text-[#4D78FF]">
                  {formatMoney(debtSummary.perHeadAvg, groupCurrency)}
                </p>
              </div>
            </div>

            {showAddExpenseForm && (
              <form
                onSubmit={(e) => void handleAddExpense(e)}
                className="mt-3.5 space-y-2.5 border-t border-[#E4E6EB] dark:border-white/10 pt-3"
              >
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    aria-label="Expense title"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="Expense title"
                    className="col-span-2 min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
                    required
                  />
                  <input
                    type="number"
                    aria-label="Expense amount"
                    min="0.01"
                    step="any"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder={`${curSymbol} Amt`}
                    className="font-mono-num min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                  <select
                    aria-label="Paid by member"
                    value={effectivePaidBy}
                    onChange={(e) => setExpPaidBy(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2 text-[12px]"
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
                    className="min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2 text-[12px]"
                  >
                    {SPEND_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] py-2.5 text-[12px] font-semibold text-white"
                >
                  Save Group Expense
                </button>
              </form>
            )}
          </div>

          <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow">
            <div className="flex items-center justify-between pb-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                Simplified Settle-Up (Min paths)
              </p>
              <span className="font-mono-num text-[11px] font-semibold text-[#1648F5] dark:text-[#4D78FF]">
                {debtSummary.transfers.length} transfer{debtSummary.transfers.length === 1 ? "" : "s"}
              </span>
            </div>

            {debtSummary.transfers.length === 0 ? (
              <p className="py-2 text-[12px] text-[#575F6B] dark:text-slate-400">
                Everyone in {activeGroup.name} is balanced.
              </p>
            ) : (
              <div className="space-y-2">
                {debtSummary.transfers.map((tr) => {
                  const key = `${tr.from}->${tr.to}`;
                  const isPaid = (activeGroup.settledPathKeys ?? []).includes(key);
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E4E6EB] dark:border-white/[0.08] bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                        <span className={isPaid ? "line-through text-[#575F6B]" : ""}>
                          {tr.from}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#575F6B]" />
                        <span className={isPaid ? "line-through text-[#575F6B]" : ""}>
                          {tr.to}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-[13px] font-bold text-[#111315] dark:text-[#F3F4F6]">
                          {formatMoney(tr.amount, groupCurrency)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleGroupSettlementPath(activeGroup.id, key)
                          }
                          className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3.5 py-2 text-[11px] font-semibold ${
                            isPaid
                              ? "border border-[#15803D]/30 bg-[#15803D]/12 text-[#116932] dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-300"
                              : "border border-transparent bg-[#111315] dark:bg-[#2554EB] text-white"
                          }`}
                        >
                          {isPaid && <Check className="h-3 w-3" />}
                          {isPaid ? "Paid" : "Settle"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow">
            <p className="pb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
              Group Ledger ({activeGroup.expenses.length})
            </p>
            {activeGroup.expenses.length === 0 ? (
              <p className="text-[12px] text-[#575F6B] dark:text-slate-400">
                No expenses logged in this group yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08]">
                {activeGroup.expenses.slice(0, visibleLedgerCount).map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[#111315] dark:text-[#F3F4F6]">
                        {ex.title}
                      </p>
                      <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                        Paid by {ex.paidBy} · {ex.participants.length} way · {ex.dateLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono-num text-[13px] font-bold text-[#111315] dark:text-[#F3F4F6]">
                        {formatMoney(ex.amount, groupCurrency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Edit ${ex.title}`}
                        onClick={() =>
                          setEditingExpense({ groupId: activeGroup.id, expense: ex })
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {activeGroup.expenses.length > visibleLedgerCount && (
                  <div className="pt-2.5">
                    <button
                      type="button"
                      onClick={() => setVisibleLedgerCount((c) => c + 35)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 py-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
                    >
                      Show {Math.min(35, activeGroup.expenses.length - visibleLedgerCount)} more (
                      {activeGroup.expenses.length - visibleLedgerCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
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

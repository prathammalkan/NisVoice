"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  ArrowDownLeft,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Film,
  HeartPulse,
  Lock,
  MoreHorizontal,
  Plane,
  Plus,
  Receipt,
  Repeat,
  Search,
  ShoppingBag,
  ShoppingCart,
  Utensils,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { GroupSplitsView } from "@/components/nisvoice/GroupSplitsView";
import { SettingsTriggerButton } from "@/components/nisvoice/SettingsControls";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  AnimatedAmount,
  AnimatedMultiCurrency,
  FlatListGroup,
  FlatListRow,
  SegmentedControl,
} from "@/components/nisvoice/shared";
import { prefersReducedMotion } from "@/components/nisvoice/shared/motion-utils";
import { formatShortTimestamp } from "@/lib/nisvoice/format";
import {
  aggregatePeopleBalances,
  buildSevenDayMetrics,
  formatMoney,
  formatSettleMessage,
  summarizeSpends,
} from "@/lib/nisvoice/ledger-math";
import type {
  IouEntry,
  SpendCategory,
  SpendEntry,
  SupportedCurrency,
} from "@/lib/nisvoice/types";

interface MoneyTabProps {
  onEditSpend: (entry: SpendEntry) => void;
  onEditIou: (entry: IouEntry) => void;
  onOpenSettings?: () => void;
  onOpenNew?: (kind: "spend" | "split") => void;
}

type MoneyView = "spending" | "splits" | "groups";

const CATEGORY_VISUALS: Record<
  SpendCategory,
  { icon: LucideIcon; tone: string; bar: string }
> = {
  "Food & Dining": {
    icon: Utensils,
    tone: "bg-[var(--nv-warning-soft)] text-[var(--nv-warning)]",
    bar: "bg-amber-500",
  },
  "Transport & Fuel": {
    icon: Car,
    tone: "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]",
    bar: "bg-[var(--nv-accent)]",
  },
  Groceries: {
    icon: ShoppingCart,
    tone: "bg-[var(--nv-success-soft)] text-[var(--nv-success)]",
    bar: "bg-[#15803D] dark:bg-emerald-400",
  },
  Shopping: {
    icon: ShoppingBag,
    tone: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    bar: "bg-indigo-500",
  },
  "Bills & Utilities": {
    icon: Receipt,
    tone: "bg-[var(--nv-danger-soft)] text-[var(--nv-danger)]",
    bar: "bg-[#C81E1E] dark:bg-red-400",
  },
  "Health & Meds": {
    icon: HeartPulse,
    tone: "bg-teal-500/12 text-teal-800 dark:text-teal-300",
    bar: "bg-teal-500",
  },
  Subscriptions: {
    icon: Repeat,
    tone: "bg-purple-500/12 text-purple-800 dark:text-purple-300",
    bar: "bg-purple-500",
  },
  Entertainment: {
    icon: Film,
    tone: "bg-pink-500/12 text-pink-800 dark:text-pink-300",
    bar: "bg-pink-500",
  },
  Travel: {
    icon: Plane,
    tone: "bg-sky-500/12 text-sky-800 dark:text-sky-300",
    bar: "bg-sky-500",
  },
  Income: {
    icon: ArrowDownLeft,
    tone: "bg-[var(--nv-success-soft)] text-[var(--nv-success)]",
    bar: "bg-[#15803D] dark:bg-emerald-400",
  },
  Other: {
    icon: MoreHorizontal,
    tone: "bg-[var(--nv-surface-2)] text-[var(--nv-muted)]",
    bar: "bg-slate-400",
  },
};

const AVATAR_COLORS = [
  "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]",
  "bg-[var(--nv-success-soft)] text-[var(--nv-success)]",
  "bg-[var(--nv-warning-soft)] text-[var(--nv-warning)]",
  "bg-purple-500/15 text-purple-700 dark:text-purple-300",
];

export function MoneyTab({ onEditSpend, onEditIou, onOpenSettings, onOpenNew }: MoneyTabProps) {
  const {
    snapshot,
    settlePerson,
    shareMessage,
    lockAppNow,
  } = useNisVoice();

  const activeCurrency = snapshot.settings.currency ?? "INR";

  const [view, setView] = useState<MoneyView>("spending");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [showAddGroupExpenseForm, setShowAddGroupExpenseForm] = useState(false);
  const [selectedDayIso, setSelectedDayIso] = useState<string>("");
  const [inspectedCurrency, setInspectedCurrency] = useState<SupportedCurrency | null>(
    null
  );
  const [showFilter, setShowFilter] = useState(false);
  const [spendQuery, setSpendQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<SpendCategory | "ALL">("ALL");
  const [visibleSpendCount, setVisibleSpendCount] = useState(40);
  const [visiblePeopleCount, setVisiblePeopleCount] = useState(25);
  const [expandedPeople, setExpandedPeople] = useState<Record<string, boolean>>({});
  const [showSettledHistory, setShowSettledHistory] = useState(false);

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const reducedMotion = prefersReducedMotion();

  const summary = useMemo(
    () => summarizeSpends(snapshot.spends, undefined, inspectedCurrency ?? activeCurrency),
    [snapshot.spends, inspectedCurrency, activeCurrency]
  );
  const displayCurrency: SupportedCurrency =
    inspectedCurrency && summary.byCurrency[inspectedCurrency]
      ? inspectedCurrency
      : summary.primaryCurrency;
  const activeCurrencySummary = summary.byCurrency[displayCurrency] ?? summary;

  const monthExpenseByCurrency = useMemo(() => {
    const out: Partial<Record<SupportedCurrency, number>> = {};
    for (const cur of summary.currencies) {
      const val = summary.byCurrency[cur]?.monthExpense ?? 0;
      if (val > 0) out[cur] = val;
    }
    return out;
  }, [summary]);

  const monthIncomeByCurrency = useMemo(() => {
    const out: Partial<Record<SupportedCurrency, number>> = {};
    for (const cur of summary.currencies) {
      const val = summary.byCurrency[cur]?.monthIncome ?? 0;
      if (val > 0) out[cur] = val;
    }
    return out;
  }, [summary]);

  const sevenDayMetrics = useMemo(
    () => buildSevenDayMetrics(snapshot.spends, undefined, displayCurrency),
    [snapshot.spends, displayCurrency]
  );
  const peopleAgg = useMemo(
    () => aggregatePeopleBalances(snapshot.ious, activeCurrency),
    [snapshot.ious, activeCurrency]
  );
  const settledIous = useMemo(
    () =>
      snapshot.ious
        .filter((i) => i.settled)
        .sort(
          (a, b) =>
            Date.parse(b.settledAt ?? b.createdAt) -
            Date.parse(a.settledAt ?? a.createdAt)
        ),
    [snapshot.ious]
  );

  const activeDayPoint = useMemo(() => {
    const found = sevenDayMetrics.find((m) => m.dateISO === selectedDayIso);
    return found ?? sevenDayMetrics[sevenDayMetrics.length - 1];
  }, [selectedDayIso, sevenDayMetrics]);

  const availableCategories = useMemo(() => {
    const set = new Set<SpendCategory>();
    for (const s of snapshot.spends) set.add(s.category);
    return Array.from(set);
  }, [snapshot.spends]);

  const filteredSpends = useMemo(() => {
    const q = spendQuery.trim().toLowerCase();
    return snapshot.spends.filter((s) => {
      if (categoryFilter !== "ALL" && s.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.paymentMode.toLowerCase().includes(q) ||
        String(s.amount).includes(q)
      );
    });
  }, [categoryFilter, snapshot.spends, spendQuery]);

  const groups = useMemo(() => snapshot.tripGroups ?? [], [snapshot.tripGroups]);
  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null,
    [groups, selectedGroupId]
  );

  const openNewSheet = () => {
    if (view === "groups") {
      if (activeGroup) {
        setShowNewGroupForm(false);
        setShowAddGroupExpenseForm(true);
      } else {
        setShowAddGroupExpenseForm(false);
        setShowNewGroupForm(true);
      }
      return;
    }
    onOpenNew?.(view === "splits" ? "split" : "spend");
  };

  return (
    <div className="space-y-5 pb-4" data-testid="money-screen">
      {/* Quiet Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--nv-ink)]">
            Money
          </h1>
          <p className="nv-meta-quiet truncate">
            Spends &amp; splits
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="money-new-btn"
            onClick={openNewSheet}
            className="nv-btn-secondary px-3 text-[12px] text-[var(--nv-accent-ink)]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            New
          </button>
          {snapshot.settings.lockEnabled && (
            <button
              type="button"
              onClick={lockAppNow}
              aria-label="Lock NisVoice"
              className="nv-btn-secondary px-3 text-[12px]"
            >
              <Lock className="h-3.5 w-3.5 text-[var(--nv-accent-ink)]" />
              Lock
            </button>
          )}
          <SettingsTriggerButton onClick={onOpenSettings} />
        </div>
      </header>

      {/* SegmentedControl (Spending | Friends | Groups) */}
      <SegmentedControl
        ariaLabel="Money view"
        surface="canvas"
        value={view}
        onChange={setView}
        options={[
          { id: "spending", label: "Spending" },
          { id: "splits", label: "Friends" },
          { id: "groups", label: "Groups" },
        ]}
      />

      {view === "groups" && (
        <GroupSplitsView
          selectedGroupId={selectedGroupId}
          onSelectGroupId={(id) => {
            setSelectedGroupId(id);
            setShowAddGroupExpenseForm(false);
          }}
          showNewGroupForm={showNewGroupForm}
          onSetShowNewGroupForm={setShowNewGroupForm}
          showAddExpenseForm={showAddGroupExpenseForm}
          onSetShowAddExpenseForm={setShowAddGroupExpenseForm}
        />
      )}

      {view === "spending" && (
        <div className="space-y-6">
          {/* Oversized Hero Month Total (No Card Frame) */}
          <section className="px-1 pt-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="nv-label-quiet">This Month Spent</p>
                <div
                  data-testid="money-month-total"
                  className="font-display nv-num-hero mt-1 text-[38px] sm:text-[42px] font-bold text-[var(--nv-ink)]"
                >
                  <AnimatedMultiCurrency
                    amounts={monthExpenseByCurrency}
                    fallbackCurrency={displayCurrency}
                  />
                </div>
                <p className="mt-1 text-[12px] text-[var(--nv-muted)]">
                  Income / Refunds{" "}
                  <span className="font-mono-num font-semibold text-[var(--nv-success)]">
                    <AnimatedMultiCurrency
                      amounts={monthIncomeByCurrency}
                      fallbackCurrency={displayCurrency}
                      prefix="+"
                    />
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Search spending activity"
                  aria-expanded={showFilter}
                  data-testid="money-search-toggle"
                  onClick={() => setShowFilter((v) => !v)}
                  className="nv-icon-btn"
                >
                  <Search className="h-4 w-4" />
                </button>
              </div>
            </div>

            {summary.currencies.length > 1 && (
              <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Filter chart currency">
                {summary.currencies.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setInspectedCurrency(cur)}
                    className={`nv-press min-h-[44px] rounded-full px-3.5 py-2 text-[12px] font-semibold ${
                      displayCurrency === cur
                        ? "bg-[var(--nv-ink)] text-[var(--nv-canvas)]"
                        : "bg-[var(--nv-surface-1)] text-[var(--nv-muted)]"
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Expandable Local Search & Category Filter */}
          {showFilter && (
            <section className="nv-fade-enter space-y-2.5">
              <div className="flex min-h-[46px] items-center gap-2 rounded-full bg-[var(--nv-surface-1)] px-4">
                <Search className="h-4 w-4 shrink-0 text-[var(--nv-muted)]" />
                <input
                  type="search"
                  enterKeyHint="search"
                  aria-label="Filter Recent Activity"
                  value={spendQuery}
                  onChange={(e) => setSpendQuery(e.target.value)}
                  placeholder="Filter by title, category, or UPI/card..."
                  className="min-h-[44px] w-full bg-transparent text-[13px] text-[var(--nv-ink)] placeholder:text-[var(--nv-muted)] focus:outline-none"
                />
                {(spendQuery || categoryFilter !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSpendQuery("");
                      setCategoryFilter("ALL");
                    }}
                    className="nv-btn-tertiary px-2 text-[12px]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {availableCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("ALL")}
                    className={`nv-press min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-[11px] font-semibold ${
                      categoryFilter === "ALL"
                        ? "bg-[var(--nv-ink)] text-[var(--nv-canvas)]"
                        : "bg-[var(--nv-surface-1)] text-[var(--nv-muted)]"
                    }`}
                  >
                    All
                  </button>
                  {availableCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setCategoryFilter((prev) => (prev === cat ? "ALL" : cat))
                      }
                      className={`nv-press min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-[11px] font-semibold ${
                        categoryFilter === cat
                          ? "bg-[var(--nv-accent)] text-white"
                          : "bg-[var(--nv-surface-1)] text-[var(--nv-muted)]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 7-Day Flat Tonal Bar Chart (No axis lines, continuous animation) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="nv-label-quiet">Last 7 Days</span>
              {activeDayPoint && (
                <span className="font-mono-num text-[12px] font-semibold text-[var(--nv-accent-ink)]">
                  {activeDayPoint.day} {activeDayPoint.num} ·{" "}
                  <AnimatedAmount
                    value={activeDayPoint.amount}
                    currency={displayCurrency}
                  />
                </span>
              )}
            </div>

            <div className="h-[120px] w-full min-w-0">
              {mounted ? (
                sevenDayMetrics.some((pt) => pt.amount > 0) ? (
                  <ResponsiveContainer width="100%" height={118}>
                    <BarChart
                      data={sevenDayMetrics}
                      margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
                    >
                      <XAxis
                        dataKey="day"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "var(--nv-muted)" }}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(22, 72, 245, 0.06)" }}
                        contentStyle={{
                          backgroundColor: "#181C24",
                          border: "none",
                          borderRadius: "14px",
                          fontSize: "12px",
                          color: "#FFFFFF",
                          padding: "8px 12px",
                        }}
                        formatter={(val) => [
                          formatMoney(Number(val ?? 0), displayCurrency),
                          "Spent",
                        ]}
                      />
                      <Bar
                        dataKey="amount"
                        radius={[10, 10, 4, 4]}
                        isAnimationActive={!reducedMotion}
                        animationDuration={360}
                      >
                        {sevenDayMetrics.map((pt) => {
                          const isSelected = activeDayPoint?.dateISO === pt.dateISO;
                          return (
                            <Cell
                              key={pt.dateISO}
                              cursor="pointer"
                              onClick={() => setSelectedDayIso(pt.dateISO)}
                              fill={isSelected ? "#1648F5" : "#9BB3FA"}
                            />
                          );
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div
                    data-testid="seven-day-empty-baseline"
                    className="flex h-[118px] flex-col justify-between pt-3 pb-1"
                  >
                    <p className="my-auto text-center text-[12px] text-[var(--nv-muted)]">
                      0 logged across the last 7 days
                    </p>
                    <div className="grid grid-cols-7 text-center text-[11px] font-medium text-[var(--nv-muted)]">
                      {sevenDayMetrics.map((pt) => (
                        <span key={pt.dateISO}>{pt.day}</span>
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <div className="h-full w-full rounded-[22px] bg-[var(--nv-surface-1)]" />
              )}
            </div>

            {/* Interactive Day Pill Strip */}
            <div className="grid grid-cols-7 gap-1">
              {sevenDayMetrics.map((pt) => {
                const isSelected = activeDayPoint?.dateISO === pt.dateISO;
                return (
                  <button
                    key={pt.dateISO}
                    type="button"
                    aria-label={`${pt.day} ${pt.num}`}
                    onClick={() => setSelectedDayIso(pt.dateISO)}
                    className={`nv-press min-h-[44px] rounded-full py-2 text-center font-mono-num text-[12px] font-semibold ${
                      isSelected
                        ? "bg-[var(--nv-accent)] text-white"
                        : "text-[var(--nv-muted)] hover:bg-[var(--nv-surface-1)]"
                    }`}
                  >
                    {pt.num}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Categories This Month (Animated scaleX horizontal flat tonal bars) */}
          {activeCurrencySummary.byCategory.length > 0 && (
            <section className="space-y-3 px-1">
              <p className="nv-label-quiet">
                Categories This Month ({displayCurrency})
              </p>
              <div className="space-y-3">
                {activeCurrencySummary.byCategory.map((cat) => {
                  const vis = CATEGORY_VISUALS[cat.category] ?? CATEGORY_VISUALS.Other;
                  return (
                    <div key={cat.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[var(--nv-ink)]">
                          {cat.category}
                        </span>
                        <span className="font-mono-num text-[var(--nv-muted)]">
                          <strong className="text-[var(--nv-ink)] font-semibold">
                            <AnimatedAmount
                              value={cat.amount}
                              currency={displayCurrency}
                            />
                          </strong>{" "}
                          · {cat.sharePercent}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--nv-surface-2)]">
                        <div
                          className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${vis.bar}`}
                          style={{
                            transform: `scaleX(${Math.max(0.04, cat.sharePercent / 100)})`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Recent Activity Feed (FlatListRow) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="nv-label-quiet">
                Recent Activity ({filteredSpends.length})
              </span>
            </div>

            {filteredSpends.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="font-display text-[17px] font-bold">
                    {snapshot.spends.length === 0
                      ? "No expenses logged yet"
                      : "No matching expenses"}
                  </p>
                  <p className="text-[13px] text-[var(--nv-muted)]">
                    {snapshot.spends.length === 0
                      ? "Tap New above or log directly from Capture."
                      : "Try clearing your filter or search term."}
                  </p>
                </div>
                {snapshot.spends.length === 0 ? (
                  <button
                    type="button"
                    onClick={openNewSheet}
                    className="nv-btn-primary px-6 text-[13px]"
                  >
                    <Plus className="h-4 w-4" />
                    Log First Expense
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSpendQuery("");
                      setCategoryFilter("ALL");
                    }}
                    className="nv-btn-tertiary px-4 text-[13px] text-[var(--nv-accent-ink)]"
                  >
                    Clear Search
                  </button>
                )}
              </div>
            ) : (
              <FlatListGroup>
                {filteredSpends.slice(0, visibleSpendCount).map((item) => {
                  const vis = CATEGORY_VISUALS[item.category] ?? CATEGORY_VISUALS.Other;
                  const Icon = vis.icon;
                  const isIncome = item.direction === "income";
                  return (
                    <FlatListRow
                      key={item.id}
                      leading={
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-[14px] ${vis.tone}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                      }
                      title={<span className="block truncate">{item.title}</span>}
                      subtitle={
                        <span className="font-mono-num">
                          {item.paymentMode.toUpperCase()} · {item.category} ·{" "}
                          {formatShortTimestamp(item.occurredAt)}
                        </span>
                      }
                      trailing={
                        <div className="flex items-center gap-1.5">
                          <AnimatedAmount
                            value={item.amount}
                            currency={item.currency ?? "INR"}
                            prefix={isIncome ? "+" : "-"}
                            className={`text-[15px] font-bold ${
                              isIncome
                                ? "text-[var(--nv-success)]"
                                : "text-[var(--nv-ink)]"
                            }`}
                          />
                          <button
                            type="button"
                            aria-label={`Edit ${item.title}`}
                            onClick={() => onEditSpend(item)}
                            className="nv-icon-btn"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      }
                    />
                  );
                })}
                {filteredSpends.length > visibleSpendCount && (
                  <div className="p-2">
                    <button
                      type="button"
                      data-testid="money-load-more-spends"
                      onClick={() => setVisibleSpendCount((c) => c + 40)}
                      className="nv-btn-tertiary w-full text-[12px] text-[var(--nv-accent-ink)]"
                    >
                      Show {Math.min(40, filteredSpends.length - visibleSpendCount)} more
                    </button>
                  </div>
                )}
              </FlatListGroup>
            )}
          </section>
        </div>
      )}

      {view === "splits" && (
        <div className="space-y-6">
          {/* Side-by-side Large AnimatedAmount Numerals (No card boxes) */}
          <section className="grid grid-cols-2 gap-4 px-1 pt-1">
            <div>
              <p className="nv-label-quiet">They Owe You</p>
              <p className="nv-num-hero mt-1 text-[28px] sm:text-[32px] font-bold text-[var(--nv-success)]">
                <AnimatedMultiCurrency
                  amounts={peopleAgg.owedToMeByCurrency}
                  fallbackCurrency={activeCurrency}
                />
              </p>
            </div>
            <div>
              <p className="nv-label-quiet">You Owe</p>
              <p className="nv-num-hero mt-1 text-[28px] sm:text-[32px] font-bold text-[var(--nv-danger)]">
                <AnimatedMultiCurrency
                  amounts={peopleAgg.iOweByCurrency}
                  fallbackCurrency={activeCurrency}
                />
              </p>
            </div>
          </section>

          {peopleAgg.people.length === 0 ? (
            <div className="py-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nv-success-soft)] text-[var(--nv-success)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-[17px] font-bold">All squared up</h2>
                <p className="text-[13px] text-[var(--nv-muted)]">
                  0 open friend balances.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewSheet}
                className="nv-btn-primary px-6 text-[13px]"
              >
                <Plus className="h-4 w-4" />
                Log a Split
              </button>
            </div>
          ) : (
            <FlatListGroup>
              {peopleAgg.people.slice(0, visiblePeopleCount).map((person, idx) => {
                const theyOweMe = person.netAmount > 0;
                const cardKey = `${person.personKey}-${person.currency ?? "INR"}`;
                const isExpanded = Boolean(expandedPeople[cardKey]);
                const avatarTone = AVATAR_COLORS[idx % AVATAR_COLORS.length];

                return (
                  <div
                    key={cardKey}
                    className="border-b border-[var(--nv-divider)] last:border-b-0"
                  >
                    <FlatListRow
                      divider={false}
                      leading={
                        <span
                          className={`font-display flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-bold ${avatarTone}`}
                        >
                          {person.person.slice(0, 1).toUpperCase()}
                        </span>
                      }
                      title={
                        <h3 className="text-[15px] font-semibold text-[var(--nv-ink)]">
                          {person.person}
                        </h3>
                      }
                      subtitle={
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPeople((prev) => ({
                                ...prev,
                                [cardKey]: !isExpanded,
                              }))
                            }
                            className="nv-press inline-flex min-h-[44px] items-center text-[12px] font-medium text-[var(--nv-muted)] hover:text-[var(--nv-ink)] -my-2"
                          >
                            {person.openCount} split{person.openCount === 1 ? "" : "s"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void shareMessage(
                                `Settle balance with ${person.person}`,
                                formatSettleMessage(
                                  person,
                                  person.currency ?? activeCurrency
                                )
                              )
                            }
                            className="nv-btn-tertiary px-1.5 text-[12px] text-[var(--nv-accent-ink)] -my-2"
                          >
                            Remind
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void settlePerson(person.personKey, person.person)
                            }
                            className="nv-btn-tertiary px-1.5 text-[12px] text-[var(--nv-success)] -my-2"
                          >
                            Settle
                          </button>
                        </div>
                      }
                      trailing={
                        <div className="text-right">
                          <AnimatedAmount
                            value={Math.abs(person.netAmount)}
                            currency={person.currency ?? activeCurrency}
                            prefix={theyOweMe ? "+" : "-"}
                            className={`text-[17px] font-bold ${
                              theyOweMe
                                ? "text-[var(--nv-success)]"
                                : "text-[var(--nv-danger)]"
                            }`}
                          />
                          <p className="text-[10px] font-medium text-[var(--nv-muted)]">
                            {theyOweMe ? "Owes you" : "You owe"}
                          </p>
                        </div>
                      }
                    />

                    {isExpanded && (
                      <div className="nv-fade-enter bg-[var(--nv-surface-2)]/50 px-4 py-2 space-y-1">
                        {person.entries.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 py-1"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-medium text-[var(--nv-ink)]">
                                {entry.note || "Split"}
                              </p>
                              <p className="font-mono-num text-[11px] text-[var(--nv-muted)]">
                                {entry.direction === "owed_to_me"
                                  ? "Owes you"
                                  : "You owe"}{" "}
                                · {formatMoney(entry.amount, entry.currency ?? "INR")}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label={`Edit split with ${entry.person}`}
                              onClick={() => onEditIou(entry)}
                              className="nv-icon-btn"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {peopleAgg.people.length > visiblePeopleCount && (
                <div className="p-2">
                  <button
                    type="button"
                    onClick={() => setVisiblePeopleCount((c) => c + 25)}
                    className="nv-btn-tertiary w-full text-[12px] text-[var(--nv-accent-ink)]"
                  >
                    Show {Math.min(25, peopleAgg.people.length - visiblePeopleCount)} more friends
                  </button>
                </div>
              )}
            </FlatListGroup>
          )}

          {/* Collapsible Settled History */}
          {settledIous.length > 0 && (
            <section className="space-y-2">
              <button
                type="button"
                aria-expanded={showSettledHistory}
                onClick={() => setShowSettledHistory((v) => !v)}
                className="nv-btn-tertiary w-full justify-between px-2 text-[13px]"
              >
                <span>Settled History ({settledIous.length})</span>
                {showSettledHistory ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>

              {showSettledHistory && (
                <FlatListGroup>
                  {settledIous.slice(0, 30).map((entry) => (
                    <FlatListRow
                      key={entry.id}
                      muted
                      title={entry.person}
                      subtitle={
                        <span>
                          {entry.note || "Split"} · Settled{" "}
                          {formatShortTimestamp(entry.settledAt ?? entry.createdAt)}
                        </span>
                      }
                      trailing={
                        <div className="flex items-center gap-1.5">
                          <AnimatedAmount
                            value={entry.amount}
                            currency={entry.currency ?? activeCurrency}
                            className="text-[14px] font-semibold text-[var(--nv-muted)]"
                          />
                          <button
                            type="button"
                            aria-label={`Edit settled split with ${entry.person}`}
                            onClick={() => onEditIou(entry)}
                            className="nv-icon-btn"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      }
                    />
                  ))}
                </FlatListGroup>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

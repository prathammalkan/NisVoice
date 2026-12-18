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
  Edit3,
  Film,
  HeartPulse,
  MoreHorizontal,
  Plane,
  Plus,
  Receipt,
  Repeat,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { GroupSplitsView } from "@/components/nisvoice/GroupSplitsView";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { formatShortTimestamp } from "@/lib/nisvoice/format";
import {
  aggregatePeopleBalances,
  buildSevenDayMetrics,
  formatMoney,
  formatMultiCurrencyMap,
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
}

type MoneyView = "spending" | "splits" | "groups";

const CATEGORY_VISUALS: Record<
  SpendCategory,
  { icon: LucideIcon; tone: string; bar: string }
> = {
  "Food & Dining": {
    icon: Utensils,
    tone: "bg-amber-500/12 text-amber-800 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  "Transport & Fuel": {
    icon: Car,
    tone: "bg-[#1648F5]/12 text-[#1648F5] dark:text-[#7FA2FF]",
    bar: "bg-[#1648F5] dark:bg-[#4D78FF]",
  },
  Groceries: {
    icon: ShoppingCart,
    tone: "bg-[#15803D]/12 text-[#116932] dark:text-emerald-300",
    bar: "bg-[#15803D]",
  },
  Shopping: {
    icon: ShoppingBag,
    tone: "bg-indigo-500/12 text-indigo-800 dark:text-indigo-300",
    bar: "bg-indigo-500",
  },
  "Bills & Utilities": {
    icon: Receipt,
    tone: "bg-[#C81E1E]/12 text-[#A91818] dark:text-red-300",
    bar: "bg-[#C81E1E]",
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
    tone: "bg-[#15803D]/12 text-[#116932] dark:text-emerald-300",
    bar: "bg-[#15803D]",
  },
  Other: {
    icon: MoreHorizontal,
    tone: "bg-slate-500/12 text-slate-700 dark:text-slate-300",
    bar: "bg-slate-500",
  },
};

export function MoneyTab({ onEditSpend, onEditIou }: MoneyTabProps) {
  const {
    snapshot,
    settlePerson,
    shareMessage,
    deleteEntry,
    prefillCapture,
  } = useNisVoice();

  const activeCurrency = snapshot.settings.currency ?? "INR";

  const [view, setView] = useState<MoneyView>("spending");
  const [selectedDayIso, setSelectedDayIso] = useState<string>("");
  const [inspectedCurrency, setInspectedCurrency] = useState<SupportedCurrency | null>(
    null
  );
  const [visibleSpendCount, setVisibleSpendCount] = useState(40);
  const [visiblePeopleCount, setVisiblePeopleCount] = useState(25);
  const [expandedPeople, setExpandedPeople] = useState<Record<string, boolean>>({});

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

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

  const activeDayPoint = useMemo(() => {
    const found = sevenDayMetrics.find((m) => m.dateISO === selectedDayIso);
    return found ?? sevenDayMetrics[sevenDayMetrics.length - 1];
  }, [selectedDayIso, sevenDayMetrics]);

  return (
    <div className="space-y-4 pb-4" data-testid="money-screen">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-[-0.03em] text-[#111315] dark:text-[#F3F4F6]">
            Money
          </h1>
          <p className="text-[12px] text-[#575F6B] dark:text-slate-400">
            Monthly outflow, friend splits &amp; trip settlements
          </p>
        </div>

        <button
          type="button"
          onClick={() => prefillCapture("Paid 250 lunch via UPI")}
          className="shrink-0 whitespace-nowrap inline-flex min-h-[44px] items-center gap-1 rounded-full border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white active:scale-95"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          Quick Add
        </button>
      </header>

      {/* Proportional 3-Way Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-1">
        {(
          [
            { id: "spending", label: "Spending Flow" },
            { id: "splits", label: `People Splits (${peopleAgg.people.length})` },
            { id: "groups", label: "Trip Groups" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setView(tab.id)}
            className={`min-h-[44px] rounded-lg px-1 py-2 text-[11px] font-semibold tracking-tight ${
              view === tab.id
                ? "bg-[#111315] dark:bg-[#2554EB] text-white"
                : "text-[#575F6B] dark:text-slate-400"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {view === "groups" && <GroupSplitsView />}

      {view === "spending" && (
        <div className="space-y-3">
          {/* Monthly Spend + Interactive 7-Day BarChart */}
          <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                  This Month Spent
                </p>
                <p
                  data-testid="money-month-total"
                  className="font-display font-mono-num mt-0.5 text-[24px] font-bold tracking-[-0.02em] text-[#111315] dark:text-[#F3F4F6]"
                >
                  {formatMultiCurrencyMap(monthExpenseByCurrency, displayCurrency)}
                </p>
                {summary.currencies.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Filter chart currency">
                    {summary.currencies.map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setInspectedCurrency(cur)}
                        className={`min-h-[44px] rounded-md px-3 py-2 text-[11px] font-semibold transition ${
                          displayCurrency === cur
                            ? "bg-[#111315] dark:bg-[#2554EB] text-white"
                            : "bg-[#F4F5F6] dark:bg-[#0D0E11] text-[#575F6B] dark:text-slate-400"
                        }`}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeDayPoint && (
                <div className="rounded-xl bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 px-3 py-1.5 text-right">
                  <p className="text-[10px] font-semibold uppercase text-[#1648F5] dark:text-[#7FA2FF]">
                    {activeDayPoint.day} {activeDayPoint.num}
                  </p>
                  <p className="font-mono-num text-[13px] font-bold text-[#1648F5] dark:text-[#7FA2FF]">
                    {formatMoney(activeDayPoint.amount, displayCurrency)}
                  </p>
                </div>
              )}
            </div>

            {/* Responsive 7-Day Chart */}
            <div className="mt-3 h-[118px] w-full min-w-0">
              {mounted ? (
                sevenDayMetrics.some((pt) => pt.amount > 0) ? (
                  <ResponsiveContainer width="100%" height={116}>
                    <BarChart
                      data={sevenDayMetrics}
                      margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
                    >
                      <XAxis
                        dataKey="day"
                        axisLine={{ stroke: "#D1D5DB" }}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "#575F6B" }}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(22, 72, 245, 0.08)" }}
                        contentStyle={{
                          backgroundColor: "#111315",
                          border: "none",
                          borderRadius: "10px",
                          fontSize: "11px",
                          color: "#FFFFFF",
                          padding: "6px 10px",
                        }}
                        formatter={(val) => [formatMoney(Number(val ?? 0), displayCurrency), "Spent"]}
                      />
                      <Bar
                        dataKey="amount"
                        radius={[6, 6, 2, 2]}
                        isAnimationActive={false}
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
                    className="flex h-[116px] flex-col justify-between pt-3 pb-1"
                  >
                    <p className="my-auto text-center text-[11px] font-medium text-[#575F6B] dark:text-slate-400">
                      0 logged across the last 7 days
                    </p>
                    <div>
                      <div className="h-[2px] w-full rounded-full bg-[#E4E6EB] dark:bg-white/10" />
                      <div className="mt-1.5 grid grid-cols-7 text-center text-[10px] font-medium text-[#575F6B] dark:text-slate-400">
                        {sevenDayMetrics.map((pt) => (
                          <span key={pt.dateISO}>{pt.day}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div className="h-full w-full rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11]" />
              )}
            </div>

            {/* Interactive Day Pill Strip */}
            <div className="mt-2 -mx-1.5 grid grid-cols-7 gap-0.5">
              {sevenDayMetrics.map((pt) => {
                const isSelected = activeDayPoint?.dateISO === pt.dateISO;
                return (
                  <button
                    key={pt.dateISO}
                    type="button"
                    aria-label={`${pt.day} ${pt.num}`}
                    onClick={() => setSelectedDayIso(pt.dateISO)}
                    className={`min-h-[44px] rounded-lg py-2 text-center font-mono-num text-[11px] font-semibold transition ${
                      isSelected
                        ? "bg-[#111315] dark:bg-[#2554EB] text-white"
                        : "text-[#575F6B] dark:text-slate-400 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
                    }`}
                  >
                    {pt.num}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#E4E6EB] dark:border-white/[0.08] pt-3 text-[12px]">
              <span className="text-[#575F6B] dark:text-slate-400">
                Income / Refunds
              </span>
              <span className="font-mono-num font-bold text-[#15803D] dark:text-emerald-400">
                {formatMultiCurrencyMap(monthIncomeByCurrency, displayCurrency, "+")}
              </span>
            </div>
          </section>

          {/* Categories This Month */}
          {activeCurrencySummary.byCategory.length > 0 && (
            <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                Categories This Month ({displayCurrency})
              </p>
              <div className="space-y-2.5">
                {activeCurrencySummary.byCategory.map((cat) => {
                  const vis = CATEGORY_VISUALS[cat.category] ?? CATEGORY_VISUALS.Other;
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-semibold text-[#111315] dark:text-[#F3F4F6]">
                          {cat.category}
                        </span>
                        <span className="font-mono-num text-[#575F6B] dark:text-slate-300">
                          <strong className="text-[#111315] dark:text-[#F3F4F6]">
                            {formatMoney(cat.amount, displayCurrency)}
                          </strong>{" "}
                          ({cat.sharePercent}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4F5F6] dark:bg-[#0D0E11]">
                        <div
                          className={`h-full rounded-full ${vis.bar}`}
                          style={{ width: `${Math.max(4, cat.sharePercent)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Recent Activity Feed */}
          <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] chassis-shadow overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E4E6EB] dark:border-white/[0.08] px-4 py-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                Recent Activity ({snapshot.spends.length})
              </span>
            </div>

            {snapshot.spends.length === 0 ? (
              <div className="p-6 text-center">
                <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#1648F5]/10 text-[#1648F5] dark:text-[#4D78FF]">
                  <Wallet className="h-5 w-5" />
                </div>
                <p className="font-display text-[15px] font-bold">
                  No expenses logged yet
                </p>
                <p className="mt-1 text-[12px] text-[#575F6B] dark:text-slate-400">
                  Say &ldquo;Paid 240 petrol via UPI&rdquo; on Capture to log your first entry.
                </p>
                <button
                  type="button"
                  onClick={() => prefillCapture("Paid 240 petrol via UPI")}
                  className="mt-3.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Log First Expense
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08]">
                {snapshot.spends.slice(0, visibleSpendCount).map((item) => {
                  const vis = CATEGORY_VISUALS[item.category] ?? CATEGORY_VISUALS.Other;
                  const Icon = vis.icon;
                  const isIncome = item.direction === "income";
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2.5 px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${vis.tone}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[#111315] dark:text-[#F3F4F6]">
                            {item.title}
                          </p>
                          <p className="font-mono-num truncate text-[11px] text-[#575F6B] dark:text-slate-400">
                            {item.paymentMode.toUpperCase()} · {item.category} ·{" "}
                            {formatShortTimestamp(item.occurredAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`font-mono-num mr-1 text-[13px] font-bold ${
                            isIncome
                              ? "text-[#15803D] dark:text-emerald-400"
                              : "text-[#111315] dark:text-[#F3F4F6]"
                          }`}
                        >
                          {isIncome ? "+" : "-"}
                          {formatMoney(item.amount, item.currency ?? "INR")}
                        </span>
                        <button
                          type="button"
                          aria-label={`Edit ${item.title}`}
                          onClick={() => onEditSpend(item)}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.title}`}
                          onClick={() => void deleteEntry("spend", item.id)}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:text-[#C81E1E]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {snapshot.spends.length > visibleSpendCount && (
                  <div className="p-3">
                    <button
                      type="button"
                      data-testid="money-load-more-spends"
                      onClick={() => setVisibleSpendCount((c) => c + 40)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 py-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
                    >
                      Show {Math.min(40, snapshot.spends.length - visibleSpendCount)} more (
                      {snapshot.spends.length - visibleSpendCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {view === "splits" && (
        <div className="space-y-3">
          {/* Owed To You | You Owe Header Card */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-3.5 chassis-shadow">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                They Owe You
              </p>
              <p className="font-mono-num mt-0.5 text-[20px] font-bold text-[#15803D] dark:text-emerald-400">
                {formatMultiCurrencyMap(peopleAgg.owedToMeByCurrency, activeCurrency)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-3.5 chassis-shadow">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                You Owe
              </p>
              <p className="font-mono-num mt-0.5 text-[20px] font-bold text-[#C81E1E] dark:text-red-400">
                {formatMultiCurrencyMap(peopleAgg.iOweByCurrency, activeCurrency)}
              </p>
            </div>
          </div>

          {peopleAgg.people.length === 0 ? (
            <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-6 text-center chassis-shadow">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#15803D]/10 text-[#15803D] dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h2 className="font-display text-[16px] font-bold">All squared up</h2>
              <p className="mt-1 text-[12px] text-[#575F6B] dark:text-slate-400">
                0 open IOU balances. Tap below to record a quick friend split.
              </p>
              <button
                type="button"
                onClick={() => prefillCapture("Aman owes me 600 dinner")}
                className="mt-3.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Log a Split
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {peopleAgg.people.slice(0, visiblePeopleCount).map((person) => {
                const theyOweMe = person.netAmount > 0;
                const cardKey = `${person.personKey}-${person.currency ?? "INR"}`;
                const isExpanded = Boolean(expandedPeople[cardKey]);
                const shownEntries = isExpanded
                  ? person.entries
                  : person.entries.slice(0, 8);
                return (
                  <section
                    key={cardKey}
                    className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-display flex h-9 w-9 items-center justify-center rounded-xl bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 text-[15px] font-bold text-[#1648F5] dark:text-[#7FA2FF]">
                          {person.person.slice(0, 1).toUpperCase()}
                        </span>
                        <div>
                          <h3 className="text-[14px] font-bold text-[#111315] dark:text-[#F3F4F6]">
                            {person.person}
                          </h3>
                          <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                            {person.openCount} open split{person.openCount === 1 ? "" : "s"}
                            {person.currency ? ` · ${person.currency}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p
                          className={`font-mono-num text-[15px] font-bold ${
                            theyOweMe
                              ? "text-[#15803D] dark:text-emerald-400"
                              : "text-[#C81E1E] dark:text-red-400"
                          }`}
                        >
                          {theyOweMe ? "+" : "-"}
                          {formatMoney(Math.abs(person.netAmount), person.currency ?? activeCurrency)}
                        </p>
                        <p className="text-[10px] font-semibold uppercase text-[#575F6B] dark:text-slate-400">
                          {theyOweMe ? "Owes you" : "You owe"}
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08] rounded-xl border border-[#E4E6EB] dark:border-white/[0.08] bg-[#F4F5F6]/70 dark:bg-[#0D0E11] px-3">
                      {shownEntries.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-medium text-[#111315] dark:text-[#F3F4F6]">
                              {entry.note || "Split"}
                            </p>
                            <p className="font-mono-num text-[10px] text-[#575F6B] dark:text-slate-400">
                              {entry.direction === "owed_to_me"
                                ? "Owes you"
                                : "You owe"}{" "}
                              · {formatMoney(entry.amount, entry.currency ?? "INR")}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Edit split with ${entry.person}`}
                              onClick={() => onEditIou(entry)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete split with ${entry.person}`}
                              onClick={() => void deleteEntry("iou", entry.id)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:text-[#C81E1E]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {person.entries.length > 8 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPeople((prev) => ({
                              ...prev,
                              [cardKey]: !isExpanded,
                            }))
                          }
                          className="min-h-[44px] w-full text-center text-[11px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
                        >
                          {isExpanded
                            ? "Show fewer entries"
                            : `Show all ${person.entries.length} entries`}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void shareMessage(
                            `Settle balance with ${person.person}`,
                            formatSettleMessage(person, person.currency ?? activeCurrency)
                          )
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E4E6EB] dark:border-white/10 py-2.5 text-[12px] font-semibold text-[#111315] dark:text-[#F3F4F6] hover:bg-[#F4F5F6] dark:hover:bg-white/5"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Remind
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void settlePerson(person.personKey, person.person)
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] py-2.5 text-[12px] font-semibold text-white active:scale-[0.98]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Settled
                      </button>
                    </div>
                  </section>
                );
              })}
              {peopleAgg.people.length > visiblePeopleCount && (
                <button
                  type="button"
                  onClick={() => setVisiblePeopleCount((c) => c + 25)}
                  className="min-h-[44px] w-full rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] py-2.5 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF] chassis-shadow"
                >
                  Show {Math.min(25, peopleAgg.people.length - visiblePeopleCount)} more people (
                  {peopleAgg.people.length - visiblePeopleCount} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import {
  CURRENCY_META,
  type CurrencySpendSummary,
  type GroupDebtSummary,
  type GroupExpenseEntry,
  type IouEntry,
  type PersonBalanceSummary,
  type RecurringEvent,
  type RecurringEventType,
  type ReminderBuckets,
  type ReminderEntry,
  type ReminderKind,
  type SimplifiedTransfer,
  type SpendCategory,
  type SpendEntry,
  type SpendSummary,
  type SupportedCurrency,
} from './types.ts';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizePersonKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function formatMoney(
  amount: number,
  currency: SupportedCurrency = 'INR'
): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.INR;
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat(meta.locale, {
    maximumFractionDigits: abs % 1 === 0 ? 0 : 2,
  }).format(abs);
  return `${amount < 0 ? '-' : ''}${meta.symbol}${formatted}`;
}

export function formatInr(amount: number): string {
  return formatMoney(amount, 'INR');
}

export function formatMultiCurrencyMap(
  amountsByCurrency: Partial<Record<SupportedCurrency, number>>,
  fallbackCurrency: SupportedCurrency = 'INR',
  prefix = ''
): string {
  const entries = (Object.entries(amountsByCurrency) as Array<[SupportedCurrency, number]>).filter(
    ([, val]) => Number.isFinite(val) && Math.abs(val) > 0
  );
  if (entries.length === 0) {
    return `${prefix}${formatMoney(0, fallbackCurrency)}`;
  }
  return entries.map(([cur, val]) => `${prefix}${formatMoney(val, cur)}`).join(' · ');
}

export function summarizeSpends(
  spends: SpendEntry[],
  now: Date = new Date(),
  preferredCurrency?: SupportedCurrency
): SpendSummary {
  const todayStart = startOfLocalDay(now).getTime();
  const tomorrowStart = todayStart + MS_PER_DAY;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();

  const perCurrency = new Map<
    SupportedCurrency,
    {
      todayExpense: number;
      monthExpense: number;
      monthIncome: number;
      totalExpenseCount: number;
      categoryTotals: Map<SpendCategory, number>;
    }
  >();

  for (const entry of spends) {
    const ts = new Date(entry.occurredAt).getTime();
    if (!Number.isFinite(ts)) continue;
    const cur: SupportedCurrency = entry.currency ?? 'INR';
    let acc = perCurrency.get(cur);
    if (!acc) {
      acc = {
        todayExpense: 0,
        monthExpense: 0,
        monthIncome: 0,
        totalExpenseCount: 0,
        categoryTotals: new Map<SpendCategory, number>(),
      };
      perCurrency.set(cur, acc);
    }

    if (entry.direction === 'expense') {
      acc.totalExpenseCount += 1;
      if (ts >= todayStart && ts < tomorrowStart) {
        acc.todayExpense += entry.amount;
      }
      if (ts >= monthStart && ts < nextMonthStart) {
        acc.monthExpense += entry.amount;
        acc.categoryTotals.set(
          entry.category,
          (acc.categoryTotals.get(entry.category) ?? 0) + entry.amount
        );
      }
    } else if (ts >= monthStart && ts < nextMonthStart) {
      acc.monthIncome += entry.amount;
    }
  }

  const byCurrency: Partial<Record<SupportedCurrency, CurrencySpendSummary>> = {};
  const currencies: SupportedCurrency[] = [];

  for (const [cur, acc] of perCurrency.entries()) {
    const cleanMonthExpense = roundMoney(acc.monthExpense);
    const byCategory = Array.from(acc.categoryTotals.entries())
      .map(([category, amount]) => ({
        category,
        amount: roundMoney(amount),
        sharePercent:
          cleanMonthExpense > 0 ? Math.round((amount / cleanMonthExpense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    currencies.push(cur);
    byCurrency[cur] = {
      currency: cur,
      todayExpense: roundMoney(acc.todayExpense),
      monthExpense: cleanMonthExpense,
      monthIncome: roundMoney(acc.monthIncome),
      netMonthFlow: roundMoney(acc.monthIncome - cleanMonthExpense),
      totalExpenseCount: acc.totalExpenseCount,
      byCategory,
    };
  }

  const primaryCurrency: SupportedCurrency =
    preferredCurrency && byCurrency[preferredCurrency]
      ? preferredCurrency
      : (currencies[0] ?? preferredCurrency ?? 'INR');

  const primary = byCurrency[primaryCurrency] ?? {
    currency: primaryCurrency,
    todayExpense: 0,
    monthExpense: 0,
    monthIncome: 0,
    netMonthFlow: 0,
    totalExpenseCount: 0,
    byCategory: [],
  };

  return {
    primaryCurrency,
    todayExpense: primary.todayExpense,
    monthExpense: primary.monthExpense,
    monthIncome: primary.monthIncome,
    netMonthFlow: primary.netMonthFlow,
    totalExpenseCount: primary.totalExpenseCount,
    byCategory: primary.byCategory,
    byCurrency,
    currencies,
  };
}

export function aggregatePeopleBalances(
  ious: IouEntry[],
  preferredCurrency?: SupportedCurrency
): {
  people: PersonBalanceSummary[];
  totalOwedToMe: number;
  totalIOwe: number;
  netBalance: number;
  owedToMeByCurrency: Partial<Record<SupportedCurrency, number>>;
  iOweByCurrency: Partial<Record<SupportedCurrency, number>>;
} {
  const map = new Map<string, PersonBalanceSummary>();

  for (const iou of ious) {
    if (iou.settled) continue;
    const key = iou.personKey || normalizePersonKey(iou.person);
    if (!key) continue;
    const cur: SupportedCurrency = iou.currency ?? 'INR';
    const mapKey = `${key}::${cur}`;

    let current = map.get(mapKey);
    if (!current) {
      current = {
        personKey: key,
        person: iou.person,
        currency: cur,
        netAmount: 0,
        owedToMeTotal: 0,
        iOweTotal: 0,
        openCount: 0,
        entries: [],
      };
      map.set(mapKey, current);
    }

    if (iou.direction === 'owed_to_me') {
      current.owedToMeTotal = roundMoney(current.owedToMeTotal + iou.amount);
      current.netAmount = roundMoney(current.netAmount + iou.amount);
    } else {
      current.iOweTotal = roundMoney(current.iOweTotal + iou.amount);
      current.netAmount = roundMoney(current.netAmount - iou.amount);
    }
    current.openCount += 1;
    current.entries.push(iou);
  }

  const people = Array.from(map.values())
    .filter((summary) => Math.abs(summary.netAmount) >= 0.01)
    .sort((a, b) => Math.abs(b.netAmount) - Math.abs(a.netAmount));

  const owedToMeByCurrency: Partial<Record<SupportedCurrency, number>> = {};
  const iOweByCurrency: Partial<Record<SupportedCurrency, number>> = {};

  for (const person of people) {
    const cur: SupportedCurrency = person.currency ?? 'INR';
    if (person.netAmount > 0) {
      owedToMeByCurrency[cur] = roundMoney((owedToMeByCurrency[cur] ?? 0) + person.netAmount);
    } else {
      iOweByCurrency[cur] = roundMoney((iOweByCurrency[cur] ?? 0) + Math.abs(person.netAmount));
    }
  }

  const primaryCur: SupportedCurrency =
    preferredCurrency && (owedToMeByCurrency[preferredCurrency] || iOweByCurrency[preferredCurrency])
      ? preferredCurrency
      : (people[0]?.currency ?? preferredCurrency ?? 'INR');

  const totalOwedToMe = roundMoney(owedToMeByCurrency[primaryCur] ?? 0);
  const totalIOwe = roundMoney(iOweByCurrency[primaryCur] ?? 0);

  return {
    people,
    totalOwedToMe,
    totalIOwe,
    netBalance: roundMoney(totalOwedToMe - totalIOwe),
    owedToMeByCurrency,
    iOweByCurrency,
  };
}

export function formatSettleMessage(
  summary: PersonBalanceSummary,
  currency: SupportedCurrency = 'INR'
): string {
  const effectiveCurrency = summary.currency ?? currency;
  const absFormatted = formatMoney(Math.abs(summary.netAmount), effectiveCurrency);
  const recentNotes = summary.entries
    .slice(0, 3)
    .map((e) => e.note)
    .filter(Boolean)
    .join(', ');

  if (summary.netAmount > 0) {
    return `Hey ${summary.person}, quick reminder from NisVoice — net balance is ${absFormatted} pending${recentNotes ? ` (${recentNotes})` : ''}. You can settle whenever free!`;
  }
  return `Hey ${summary.person}, I owe you ${absFormatted}${recentNotes ? ` (${recentNotes})` : ''}. Sending it over shortly!`;
}

export function bucketReminders(
  reminders: ReminderEntry[],
  now: Date = new Date()
): ReminderBuckets {
  const nowMs = now.getTime();
  const todayStart = startOfLocalDay(now).getTime();
  const tomorrowStart = todayStart + MS_PER_DAY;
  const sevenDaysEnd = todayStart + 7 * MS_PER_DAY;

  const overdue: ReminderEntry[] = [];
  const today: ReminderEntry[] = [];
  const next7Days: ReminderEntry[] = [];
  const later: ReminderEntry[] = [];
  const completed: ReminderEntry[] = [];

  let activeTrialsCount = 0;
  let activeWarrantiesCount = 0;

  for (const item of reminders) {
    if (item.completed) {
      completed.push(item);
      continue;
    }

    if (item.kind === 'trial_exit') activeTrialsCount += 1;
    if (item.kind === 'warranty_expiry') activeWarrantiesCount += 1;

    const dueMs = new Date(item.dueAt).getTime();
    if (!Number.isFinite(dueMs)) {
      later.push(item);
      continue;
    }

    if (dueMs < nowMs) {
      overdue.push(item);
    } else if (dueMs < tomorrowStart) {
      today.push(item);
    } else if (dueMs < sevenDaysEnd) {
      next7Days.push(item);
    } else {
      later.push(item);
    }
  }

  const byDueAsc = (a: ReminderEntry, b: ReminderEntry) =>
    new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();

  overdue.sort(byDueAsc);
  today.sort(byDueAsc);
  next7Days.sort(byDueAsc);
  later.sort(byDueAsc);
  completed.sort(
    (a, b) =>
      new Date(b.completedAt ?? b.dueAt).getTime() -
      new Date(a.completedAt ?? a.dueAt).getTime()
  );

  return {
    overdue,
    today,
    next7Days,
    later,
    completed,
    activeTrialsCount,
    activeWarrantiesCount,
  };
}

export type ScheduleTimelineItem =
  | {
      source: 'reminder';
      id: string;
      title: string;
      dueAt: string;
      reminder: ReminderEntry;
    }
  | {
      source: 'recurring';
      id: string;
      title: string;
      dueAt: string;
      recurring: RecurringEvent;
    };

export interface ScheduleTimelineBuckets {
  overdue: ScheduleTimelineItem[];
  today: ScheduleTimelineItem[];
  next7Days: ScheduleTimelineItem[];
  later: ScheduleTimelineItem[];
  completed: ReminderEntry[];
  activeTrialsCount: number;
  activeWarrantiesCount: number;
}

export function bucketScheduleItems(
  reminders: ReminderEntry[],
  recurringEvents: RecurringEvent[] = [],
  now: Date = new Date()
): ScheduleTimelineBuckets {
  const nowMs = now.getTime();
  const todayStart = startOfLocalDay(now).getTime();
  const tomorrowStart = todayStart + MS_PER_DAY;
  const sevenDaysEnd = todayStart + 7 * MS_PER_DAY;

  const overdue: ScheduleTimelineItem[] = [];
  const today: ScheduleTimelineItem[] = [];
  const next7Days: ScheduleTimelineItem[] = [];
  const later: ScheduleTimelineItem[] = [];
  const completed: ReminderEntry[] = [];

  let activeTrialsCount = 0;
  let activeWarrantiesCount = 0;

  const placeItem = (item: ScheduleTimelineItem) => {
    const dueMs = new Date(item.dueAt).getTime();
    if (!Number.isFinite(dueMs)) {
      later.push(item);
      return;
    }
    if (dueMs < nowMs) {
      overdue.push(item);
    } else if (dueMs < tomorrowStart) {
      today.push(item);
    } else if (dueMs < sevenDaysEnd) {
      next7Days.push(item);
    } else {
      later.push(item);
    }
  };

  for (const rem of reminders) {
    if (rem.completed) {
      completed.push(rem);
      continue;
    }
    if (rem.kind === 'trial_exit') activeTrialsCount += 1;
    if (rem.kind === 'warranty_expiry') activeWarrantiesCount += 1;
    placeItem({
      source: 'reminder',
      id: rem.id,
      title: rem.title,
      dueAt: rem.dueAt,
      reminder: rem,
    });
  }

  for (const ev of recurringEvents) {
    const spec = getRecurringAlertSpec(ev.type);
    if (spec.kind === 'trial_exit') activeTrialsCount += 1;
    if (spec.kind === 'warranty_expiry') activeWarrantiesCount += 1;
    const dueIso = getNextOccurrence(ev, now).toISOString();
    placeItem({
      source: 'recurring',
      id: ev.id,
      title: ev.title,
      dueAt: dueIso,
      recurring: ev,
    });
  }

  const byDueAsc = (a: ScheduleTimelineItem, b: ScheduleTimelineItem) =>
    new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();

  overdue.sort(byDueAsc);
  today.sort(byDueAsc);
  next7Days.sort(byDueAsc);
  later.sort(byDueAsc);
  completed.sort(
    (a, b) =>
      new Date(b.completedAt ?? b.dueAt).getTime() -
      new Date(a.completedAt ?? a.dueAt).getTime()
  );

  return {
    overdue,
    today,
    next7Days,
    later,
    completed,
    activeTrialsCount,
    activeWarrantiesCount,
  };
}

export function computeAlertSchedule(
  dueAtIso: string,
  offsetsHours: number[],
  now: Date = new Date(),
  kind?: ReminderKind
): Date[] {
  const dueMs = new Date(dueAtIso).getTime();
  if (!Number.isFinite(dueMs)) return [];

  const minFutureMs = now.getTime() + 5_000;
  const uniqueMs = new Set<number>();

  for (const hoursBefore of offsetsHours) {
    const triggerMs = dueMs - hoursBefore * MS_PER_HOUR;
    if (triggerMs > minFutureMs) {
      uniqueMs.add(triggerMs);
    }
  }

  // Ensure at least one immediate/due reminder if dueAt itself is still in the future
  if (uniqueMs.size === 0 && dueMs > minFutureMs) {
    uniqueMs.add(dueMs);
  } else if (uniqueMs.size === 0 && kind === 'trial_exit' && dueMs > now.getTime()) {
    uniqueMs.add(minFutureMs);
  }

  return Array.from(uniqueMs)
    .sort((a, b) => a - b)
    .map((ms) => new Date(ms));
}

function buildClampedLocalOccurrenceDate(
  year: number,
  monthIndex: number,
  dayOfMonth: number,
  hour = 23,
  minute = 30
): Date {
  const safeDay = Number.isFinite(dayOfMonth) ? Math.trunc(dayOfMonth) : 1;
  const maxDayInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const clampedDay = Math.max(1, Math.min(safeDay, maxDayInMonth));
  return new Date(year, monthIndex, clampedDay, hour, minute, 0, 0);
}

/**
 * Computes the next upcoming local occurrence Date (at 23:30) for a RecurringEvent.
 * - Monthly (default): uses this month's clamped dayOfMonth if still in the future vs `now`;
 *   otherwise rolls over to the next month (e.g. day earlier in month, or today after 23:30).
 * - Yearly: uses `monthOfYear` (1-12, or createdAt's month) if still in the future; else next year.
 */
export function getNextOccurrence(
  event: Pick<RecurringEvent, 'dayOfMonth' | 'cadence' | 'monthOfYear' | 'createdAt'>,
  now: Date = new Date()
): Date {
  const year = now.getFullYear();
  const month = now.getMonth();

  if (event.cadence === 'yearly') {
    let targetMonth = month;
    if (typeof event.monthOfYear === 'number' && Number.isFinite(event.monthOfYear)) {
      targetMonth = Math.max(0, Math.min(11, Math.trunc(event.monthOfYear) - 1));
    } else if (event.createdAt) {
      const created = new Date(event.createdAt);
      if (!Number.isNaN(created.getTime())) {
        targetMonth = created.getMonth();
      }
    }
    const thisYear = buildClampedLocalOccurrenceDate(year, targetMonth, event.dayOfMonth);
    if (thisYear.getTime() > now.getTime()) {
      return thisYear;
    }
    return buildClampedLocalOccurrenceDate(year + 1, targetMonth, event.dayOfMonth);
  }

  const thisMonth = buildClampedLocalOccurrenceDate(year, month, event.dayOfMonth);
  if (thisMonth.getTime() > now.getTime()) {
    return thisMonth;
  }

  const nextMonth = (month + 1) % 12;
  const nextYear = month === 11 ? year + 1 : year;
  return buildClampedLocalOccurrenceDate(nextYear, nextMonth, event.dayOfMonth);
}

export function getRecurringAlertSpec(type: RecurringEventType): {
  kind: ReminderKind;
  offsets: number[];
} {
  if (type === 'Trial Exit' || type === 'Subscription') {
    return { kind: 'trial_exit', offsets: [48, 12, 0] };
  }
  if (type === 'Warranty') {
    return { kind: 'warranty_expiry', offsets: [24, 2, 0] };
  }
  return { kind: 'bill_due', offsets: [24, 2, 0] };
}

export const RECURRING_EVENT_TYPES: readonly RecurringEventType[] = [
  'Trial Exit',
  'Subscription',
  'Warranty',
  'EMI / Bill',
];

export const CALENDAR_MONTH_NAMES: readonly string[] = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function reminderKindToRecurringType(kind: ReminderKind): RecurringEventType {
  if (kind === 'trial_exit') return 'Trial Exit';
  if (kind === 'warranty_expiry') return 'Warranty';
  if (kind === 'bill_due') return 'EMI / Bill';
  return 'Subscription';
}

export function formatRecurringTypeLabel(type: RecurringEventType): string {
  return type === 'Trial Exit' ? 'Trial Alert' : type;
}

/**
 * Adapts a RecurringEvent's next upcoming occurrence into a transient ReminderEntry
 * so the existing native notification bridge schedules and formats alarms identically.
 */
export function recurringEventToReminderEntry(
  event: RecurringEvent,
  now: Date = new Date()
): ReminderEntry {
  const spec = getRecurringAlertSpec(event.type);
  const nextDue = getNextOccurrence(event, now);
  return {
    id: event.id,
    dropId: event.id,
    title: event.title,
    kind: spec.kind,
    dueAt: nextDue.toISOString(),
    duePrecision: 'exact_time',
    alertOffsetsHours: [...spec.offsets],
    completed: false,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
    notificationIds: [...(event.notificationIds ?? [])],
    rawClause: event.title,
    isDemo: event.isDemo,
  };
}

export function formatIsoDateLocal(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface SevenDayMetricPoint {
  dateISO: string;
  day: string;
  num: string;
  amount: number;
}

export function buildSevenDayMetrics(
  spends: SpendEntry[],
  now: Date = new Date(),
  currency?: SupportedCurrency
): SevenDayMetricPoint[] {
  const targetCurrency =
    currency ?? spends.find((s) => s.direction === 'expense')?.currency;
  const totalsByDay = new Map<string, number>();
  for (const s of spends) {
    if (s.direction !== 'expense') continue;
    if (targetCurrency && (s.currency ?? 'INR') !== targetCurrency) continue;
    const d = new Date(s.occurredAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = formatIsoDateLocal(d);
    totalsByDay.set(key, roundMoney((totalsByDay.get(key) ?? 0) + s.amount));
  }

  const points: SevenDayMetricPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dateISO = formatIsoDateLocal(dt);
    points.push({
      dateISO,
      day: dt.toLocaleDateString([], { weekday: 'short' }).slice(0, 3),
      num: String(dt.getDate()),
      amount: totalsByDay.get(dateISO) ?? 0,
    });
  }
  return points;
}

/**
 * Greedy minimum-transfer group debt simplification across trip/shared participants.
 */
export function simplifyGroupDebts(
  members: string[],
  expenses: GroupExpenseEntry[]
): GroupDebtSummary {
  const balancesMinor: Record<string, number> = {};
  for (const m of members) balancesMinor[m] = 0;

  let totalMinor = 0;
  for (const exp of expenses) {
    const expMinor = Math.round(exp.amount * 100);
    if (!Number.isFinite(expMinor) || expMinor <= 0) continue;
    totalMinor += expMinor;
    const participantCount = Math.max(1, exp.participants.length);
    const baseShare = Math.trunc(expMinor / participantCount);
    let remainder = expMinor - baseShare * participantCount;

    balancesMinor[exp.paidBy] = (balancesMinor[exp.paidBy] ?? 0) + expMinor;
    for (const p of exp.participants) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      balancesMinor[p] = (balancesMinor[p] ?? 0) - (baseShare + extra);
    }
  }

  const balances: Record<string, number> = {};
  const debtors: Array<{ name: string; minor: number }> = [];
  const creditors: Array<{ name: string; minor: number }> = [];

  for (const [name, minor] of Object.entries(balancesMinor)) {
    balances[name] = minor / 100;
    if (minor < 0) debtors.push({ name, minor: -minor });
    else if (minor > 0) creditors.push({ name, minor });
  }

  debtors.sort((a, b) => b.minor - a.minor);
  creditors.sort((a, b) => b.minor - a.minor);

  const transfers: SimplifiedTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const transferMinor = Math.min(debtors[i].minor, creditors[j].minor);
    if (transferMinor > 0) {
      transfers.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount: transferMinor / 100,
      });
    }
    debtors[i].minor -= transferMinor;
    creditors[j].minor -= transferMinor;
    if (debtors[i].minor === 0) i += 1;
    if (creditors[j].minor === 0) j += 1;
  }

  return {
    totalSpend: roundMoney(totalMinor / 100),
    perHeadAvg: members.length > 0 ? roundMoney(totalMinor / 100 / members.length) : 0,
    balances,
    transfers,
  };
}

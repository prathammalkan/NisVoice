import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregatePeopleBalances,
  bucketReminders,
  bucketScheduleItems,
  buildSevenDayMetrics,
  computeAlertSchedule,
  formatInr,
  formatMoney,
  formatIsoDateLocal,
  formatSettleMessage,
  getNextOccurrence,
  simplifyGroupDebts,
  summarizeSpends,
} from '../src/lib/nisvoice/ledger-math.ts';
import { getNextOccurrence as getNextOccurrenceFromStore } from '../src/lib/nisvoice/store.ts';
import type {
  GroupExpenseEntry,
  IouEntry,
  RecurringEvent,
  ReminderEntry,
  SpendEntry,
} from '../src/lib/nisvoice/types.ts';

const NOW = new Date('2026-12-16T10:00:00.000Z');

test('NV-M01: summarizes daily, monthly expense, income, and category shares accurately', () => {
  const spends: SpendEntry[] = [
    {
      id: 's1',
      dropId: 'd1',
      title: 'Petrol',
      amount: 600,
      currency: 'INR',
      direction: 'expense',
      category: 'Transport & Fuel',
      paymentMode: 'upi',
      occurredAt: '2026-12-16T09:00:00.000Z',
      rawClause: 'Paid 600 petrol',
    },
    {
      id: 's2',
      dropId: 'd2',
      title: 'Dinner',
      amount: 400,
      currency: 'INR',
      direction: 'expense',
      category: 'Food & Dining',
      paymentMode: 'card',
      occurredAt: '2026-12-10T20:00:00.000Z',
      rawClause: 'Dinner 400',
    },
    {
      id: 's3',
      dropId: 'd3',
      title: 'Freelance payout',
      amount: 5000,
      currency: 'INR',
      direction: 'income',
      category: 'Income',
      paymentMode: 'bank',
      occurredAt: '2026-12-12T12:00:00.000Z',
      rawClause: 'Received 5000',
    },
    {
      id: 's4',
      dropId: 'd4',
      title: 'Old November item',
      amount: 999,
      currency: 'INR',
      direction: 'expense',
      category: 'Other',
      paymentMode: 'cash',
      occurredAt: '2026-11-25T10:00:00.000Z',
      rawClause: 'Old 999',
    },
  ];

  const summary = summarizeSpends(spends, NOW);
  assert.equal(summary.todayExpense, 600);
  assert.equal(summary.monthExpense, 1000);
  assert.equal(summary.monthIncome, 5000);
  assert.equal(summary.netMonthFlow, 4000);
  assert.equal(summary.byCategory[0].category, 'Transport & Fuel');
  assert.equal(summary.byCategory[0].sharePercent, 60);
  assert.equal(formatInr(summary.monthExpense), '₹1,000');
});

test('NV-M02: consolidates bidirectional IOUs per person and excludes settled records', () => {
  const ious: IouEntry[] = [
    {
      id: 'i1',
      dropId: 'd1',
      person: 'Aman',
      personKey: 'aman',
      direction: 'owed_to_me',
      amount: 800,
      currency: 'INR',
      note: 'Dinner',
      settled: false,
      createdAt: NOW.toISOString(),
      rawClause: 'Aman owes me 800 dinner',
    },
    {
      id: 'i2',
      dropId: 'd2',
      person: 'aman',
      personKey: 'aman',
      direction: 'i_owe',
      amount: 300,
      currency: 'INR',
      note: 'Cab',
      settled: false,
      createdAt: NOW.toISOString(),
      rawClause: 'I owe Aman 300 cab',
    },
    {
      id: 'i3',
      dropId: 'd3',
      person: 'Riya',
      personKey: 'riya',
      direction: 'i_owe',
      amount: 450,
      currency: 'INR',
      note: 'Coffee',
      settled: false,
      createdAt: NOW.toISOString(),
      rawClause: 'I owe Riya 450',
    },
    {
      id: 'i4',
      dropId: 'd4',
      person: 'Vikram',
      personKey: 'vikram',
      direction: 'owed_to_me',
      amount: 1000,
      currency: 'INR',
      note: 'Old loan',
      settled: true,
      createdAt: NOW.toISOString(),
      settledAt: NOW.toISOString(),
      rawClause: 'Vikram owes 1000',
    },
  ];

  const agg = aggregatePeopleBalances(ious);
  assert.equal(agg.people.length, 2);
  assert.equal(agg.totalOwedToMe, 500); // Aman net 800 - 300 = 500
  assert.equal(agg.totalIOwe, 450); // Riya -450
  assert.equal(agg.netBalance, 50);

  const settleMsg = formatSettleMessage(agg.people[0]);
  assert.match(settleMsg, /Aman/);
  assert.match(settleMsg, /₹500/);
});

test('NV-M03: buckets reminders cleanly and skips past alert offsets', () => {
  const reminders: ReminderEntry[] = [
    {
      id: 'r1',
      dropId: 'd1',
      title: 'Overdue bill',
      kind: 'bill_due',
      dueAt: '2026-12-16T08:00:00.000Z',
      duePrecision: 'exact_time',
      alertOffsetsHours: [0],
      completed: false,
      createdAt: NOW.toISOString(),
      notificationIds: [],
      rawClause: 'Pay bill',
    },
    {
      id: 'r2',
      dropId: 'd2',
      title: 'Cancel Netflix trial',
      kind: 'trial_exit',
      dueAt: '2026-12-18T18:00:00.000Z',
      duePrecision: 'exact_time',
      alertOffsetsHours: [48, 12, 0],
      completed: false,
      createdAt: NOW.toISOString(),
      notificationIds: [],
      rawClause: 'Cancel Netflix trial',
    },
  ];

  const buckets = bucketReminders(reminders, NOW);
  assert.equal(buckets.overdue.length, 1);
  assert.equal(buckets.next7Days.length, 1);
  assert.equal(buckets.activeTrialsCount, 1);

  // For r2 (56 hours from NOW), 48h before (8h from NOW), 12h before, and 0h before are all future!
  const alerts = computeAlertSchedule(reminders[1].dueAt, reminders[1].alertOffsetsHours, NOW, 'trial_exit');
  assert.equal(alerts.length, 3);
  assert.ok(alerts[0].getTime() > NOW.getTime());
});

test('NV-M04: buildSevenDayMetrics produces 7 ordered daily buckets ending today and sums daily expenses', () => {
  const todayLocal = formatIsoDateLocal(NOW);
  const yesterday = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - 1, 14, 0, 0);
  const spends: SpendEntry[] = [
    {
      id: 's1',
      dropId: 'd1',
      title: 'Chai',
      amount: 120,
      currency: 'INR',
      direction: 'expense',
      category: 'Food & Dining',
      paymentMode: 'upi',
      occurredAt: NOW.toISOString(),
      rawClause: '120 chai',
    },
    {
      id: 's2',
      dropId: 'd1',
      title: 'Refund',
      amount: 500,
      currency: 'INR',
      direction: 'income',
      category: 'Shopping',
      paymentMode: 'bank',
      occurredAt: NOW.toISOString(),
      rawClause: '500 refund',
    },
    {
      id: 's3',
      dropId: 'd2',
      title: 'Fuel',
      amount: 750,
      currency: 'INR',
      direction: 'expense',
      category: 'Transport & Fuel',
      paymentMode: 'upi',
      occurredAt: yesterday.toISOString(),
      rawClause: '750 fuel',
    },
  ];

  const metrics = buildSevenDayMetrics(spends, NOW);
  assert.equal(metrics.length, 7);
  assert.equal(metrics[6].dateISO, todayLocal);
  assert.equal(metrics[6].amount, 120);
  assert.equal(metrics[5].amount, 750);
  assert.equal(metrics[0].amount, 0);
});

test('NV-M05: simplifyGroupDebts minimizes multi-person trip settlement paths accurately', () => {
  const members = ['You', 'Aman', 'Riya'];
  const expenses: GroupExpenseEntry[] = [
    {
      id: 'ge1',
      title: 'Villa stay',
      amount: 3000,
      paidBy: 'You',
      participants: ['You', 'Aman', 'Riya'],
      dateLabel: '16 Dec',
      category: 'Travel',
    },
    {
      id: 'ge2',
      title: 'Dinner',
      amount: 1500,
      paidBy: 'Aman',
      participants: ['You', 'Aman', 'Riya'],
      dateLabel: '16 Dec',
      category: 'Food & Dining',
    },
  ];

  const summary = simplifyGroupDebts(members, expenses);
  assert.equal(summary.totalSpend, 4500);
  assert.equal(summary.perHeadAvg, 1500);
  assert.equal(summary.balances.You, 1500);
  assert.equal(summary.balances.Aman, 0);
  assert.equal(summary.balances.Riya, -1500);
  assert.equal(summary.transfers.length, 1);
  assert.deepEqual(summary.transfers[0], { from: 'Riya', to: 'You', amount: 1500 });
});

test('NV-M06: formats multi-currency amounts and settlement reminders cleanly', () => {
  assert.equal(formatMoney(1250, 'INR'), '₹1,250');
  assert.equal(formatMoney(1250.5, 'USD'), '$1,250.5');
  assert.equal(formatMoney(98, 'EUR'), '€98');
  assert.equal(formatMoney(45, 'GBP'), '£45');
  assert.equal(formatMoney(300, 'AED'), 'AED 300');

  const msg = formatSettleMessage(
    {
      person: 'Sam',
      personKey: 'sam',
      netAmount: 120,
      openCount: 1,
      entries: [],
    },
    'USD'
  );
  assert.match(msg, /\$120/);
});

test('NV-M07: AUD-003 summarizes mixed currencies separately without cross-currency summing', () => {
  const mixedSpends: SpendEntry[] = [
    {
      id: 'ms1',
      dropId: 'd1',
      title: 'Mumbai Petrol',
      amount: 240,
      currency: 'INR',
      direction: 'expense',
      category: 'Transport & Fuel',
      paymentMode: 'upi',
      occurredAt: NOW.toISOString(),
      rawClause: '240 petrol',
    },
    {
      id: 'ms2',
      dropId: 'd2',
      title: 'NYC Cab',
      amount: 50,
      currency: 'USD',
      direction: 'expense',
      category: 'Transport & Fuel',
      paymentMode: 'card',
      occurredAt: NOW.toISOString(),
      rawClause: '50 cab',
    },
  ];

  const sumDefaultUsd = summarizeSpends(mixedSpends, NOW, 'USD');
  assert.deepEqual(sumDefaultUsd.currencies, ['INR', 'USD']);
  assert.equal(sumDefaultUsd.byCurrency.INR?.monthExpense, 240);
  assert.equal(sumDefaultUsd.byCurrency.USD?.monthExpense, 50);
  assert.equal(sumDefaultUsd.monthExpense, 50); // Never sums 240 + 50 = 290

  const mixedIous: IouEntry[] = [
    {
      id: 'mi1',
      dropId: 'd1',
      person: 'Aman',
      personKey: 'aman',
      direction: 'owed_to_me',
      amount: 800,
      currency: 'INR',
      note: 'Dinner',
      settled: false,
      createdAt: NOW.toISOString(),
      rawClause: 'Aman owes 800',
    },
    {
      id: 'mi2',
      dropId: 'd2',
      person: 'Aman',
      personKey: 'aman',
      direction: 'i_owe',
      amount: 20,
      currency: 'USD',
      note: 'Uber',
      settled: false,
      createdAt: NOW.toISOString(),
      rawClause: 'I owe Aman 20',
    },
  ];
  const agg = aggregatePeopleBalances(mixedIous, 'USD');
  assert.equal(agg.people.length, 2);
  assert.equal(agg.owedToMeByCurrency.INR, 800);
  assert.equal(agg.iOweByCurrency.USD, 20);
});

test('NV-M08: AUD-014 preserves sub-unit (<1) group debt transfers using minor units', () => {
  const members = ['You', 'Aman'];
  const expenses: GroupExpenseEntry[] = [
    {
      id: 'ge_sub1',
      title: 'Small tip',
      amount: 1.5,
      paidBy: 'You',
      participants: ['You', 'Aman'],
      dateLabel: '18 Dec',
      category: 'Other',
    },
  ];
  const debt = simplifyGroupDebts(members, expenses);
  assert.equal(debt.transfers.length, 1);
  assert.deepEqual(debt.transfers[0], { from: 'Aman', to: 'You', amount: 0.75 });
});

test('NV-M09: RECUR-01 getNextOccurrence computes upcoming dates for earlier, later, same-day, month-end, and yearly recurring events', () => {
  const dec16Morning = new Date(2026, 11, 16, 10, 0, 0, 0);

  // 1. Day earlier in current month (10th when today is Dec 16) -> rolls to Jan 10, 2027
  const earlier = getNextOccurrence(
    { dayOfMonth: 10, createdAt: '2026-12-01T00:00:00.000Z' },
    dec16Morning
  );
  assert.equal(earlier.getFullYear(), 2027);
  assert.equal(earlier.getMonth(), 0);
  assert.equal(earlier.getDate(), 10);

  // 2. Day later in current month (25th when today is Dec 16) -> stays Dec 25, 2026
  const later = getNextOccurrenceFromStore(
    { dayOfMonth: 25, createdAt: '2026-12-01T00:00:00.000Z' },
    dec16Morning
  );
  assert.equal(later.getFullYear(), 2026);
  assert.equal(later.getMonth(), 11);
  assert.equal(later.getDate(), 25);

  // 3. Day equal to today (16th): counts as upcoming before 23:30, rolls over after 23:30
  const todayUpcoming = getNextOccurrence(
    { dayOfMonth: 16, createdAt: '2026-12-01T00:00:00.000Z' },
    dec16Morning
  );
  assert.equal(todayUpcoming.getFullYear(), 2026);
  assert.equal(todayUpcoming.getMonth(), 11);
  assert.equal(todayUpcoming.getDate(), 16);
  assert.equal(todayUpcoming.getHours(), 23);
  assert.equal(todayUpcoming.getMinutes(), 30);

  const dec16Late = new Date(2026, 11, 16, 23, 45, 0, 0);
  const todayPassed = getNextOccurrence(
    { dayOfMonth: 16, createdAt: '2026-12-01T00:00:00.000Z' },
    dec16Late
  );
  assert.equal(todayPassed.getFullYear(), 2027);
  assert.equal(todayPassed.getMonth(), 0);
  assert.equal(todayPassed.getDate(), 16);

  // 4. Month-end clamping (31st in Feb 2026 -> Feb 28; once past Feb 28 -> Mar 31)
  const febMid = new Date(2026, 1, 10, 12, 0, 0, 0);
  const febClamped = getNextOccurrence(
    { dayOfMonth: 31, createdAt: '2026-01-31T00:00:00.000Z' },
    febMid
  );
  assert.equal(febClamped.getMonth(), 1);
  assert.equal(febClamped.getDate(), 28);

  const febLate = new Date(2026, 1, 28, 23, 45, 0, 0);
  const marRestored = getNextOccurrence(
    { dayOfMonth: 31, createdAt: '2026-01-31T00:00:00.000Z' },
    febLate
  );
  assert.equal(marRestored.getMonth(), 2);
  assert.equal(marRestored.getDate(), 31);

  // 5. Yearly cadence
  const yearlyLater = getNextOccurrence(
    { dayOfMonth: 20, cadence: 'yearly', monthOfYear: 12, createdAt: '2025-12-20T00:00:00.000Z' },
    dec16Morning
  );
  assert.equal(yearlyLater.getFullYear(), 2026);
  assert.equal(yearlyLater.getMonth(), 11);
  assert.equal(yearlyLater.getDate(), 20);

  const yearlyPassed = getNextOccurrence(
    { dayOfMonth: 10, cadence: 'yearly', monthOfYear: 12, createdAt: '2025-12-10T00:00:00.000Z' },
    dec16Morning
  );
  assert.equal(yearlyPassed.getFullYear(), 2027);
  assert.equal(yearlyPassed.getMonth(), 11);
  assert.equal(yearlyPassed.getDate(), 10);
});

test('NV-M10: RECUR-03 bucketScheduleItems places RecurringEvent next occurrences alongside ReminderEntry items', () => {
  const localMorning = new Date(2026, 11, 16, 10, 0, 0, 0);
  const reminders: ReminderEntry[] = [
    {
      id: 'rem_today',
      dropId: 'd1',
      title: 'Pay electricity',
      kind: 'bill_due',
      dueAt: new Date(2026, 11, 16, 18, 0, 0, 0).toISOString(),
      duePrecision: 'exact_time',
      alertOffsetsHours: [0],
      completed: false,
      createdAt: localMorning.toISOString(),
      notificationIds: [],
      rawClause: 'Pay electricity',
    },
  ];
  const recurring: RecurringEvent[] = [
    {
      id: 'rec_today',
      dayOfMonth: 16,
      title: 'Spotify Duo',
      type: 'Subscription',
      createdAt: localMorning.toISOString(),
    },
    {
      id: 'rec_next7',
      dayOfMonth: 20,
      title: 'iCloud+',
      type: 'Trial Exit',
      createdAt: localMorning.toISOString(),
    },
    {
      id: 'rec_later',
      dayOfMonth: 5,
      title: 'Rent',
      type: 'EMI / Bill',
      createdAt: localMorning.toISOString(),
    },
  ];

  // Original bucketReminders remains strictly ReminderEntry-only
  const plain = bucketReminders(reminders, localMorning);
  assert.equal(plain.today.length, 1);
  assert.equal(plain.next7Days.length, 0);

  // Unified bucketScheduleItems surfaces both
  const unified = bucketScheduleItems(reminders, recurring, localMorning);
  assert.equal(unified.today.length, 2);
  assert.equal(unified.today[1].source, 'recurring');
  assert.equal(unified.today[1].title, 'Spotify Duo');
  assert.equal(unified.next7Days.length, 1);
  assert.equal(unified.next7Days[0].title, 'iCloud+');
  assert.equal(unified.later.length, 1);
  assert.equal(unified.later[0].title, 'Rent');
  assert.equal(unified.activeTrialsCount, 2);
});

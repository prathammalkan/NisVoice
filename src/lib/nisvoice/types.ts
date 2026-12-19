export type SupportedCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED';

export const CURRENCY_META: Record<
  SupportedCurrency,
  { symbol: string; locale: string; label: string }
> = {
  INR: { symbol: '₹', locale: 'en-IN', label: 'INR ₹' },
  USD: { symbol: '$', locale: 'en-US', label: 'USD $' },
  EUR: { symbol: '€', locale: 'en-IE', label: 'EUR €' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'GBP £' },
  AED: { symbol: 'AED ', locale: 'en-AE', label: 'AED' },
};

export type SupportedSpeechLocale = 'en-IN' | 'hi-IN' | 'en-US' | 'en-GB';

export const SPEECH_LOCALE_OPTIONS: ReadonlyArray<{
  code: SupportedSpeechLocale;
  label: string;
}> = [
  { code: 'en-IN', label: 'English (IN)' },
  { code: 'hi-IN', label: 'हिन्दी (IN)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
];

export type SpendDirection = 'expense' | 'income';

export type PaymentMode = 'upi' | 'card' | 'cash' | 'bank' | 'other';

export type SpendCategory =
  | 'Food & Dining'
  | 'Transport & Fuel'
  | 'Groceries'
  | 'Shopping'
  | 'Bills & Utilities'
  | 'Health & Meds'
  | 'Subscriptions'
  | 'Entertainment'
  | 'Travel'
  | 'Income'
  | 'Other';

export type IouDirection = 'owed_to_me' | 'i_owe';

export type ReminderKind = 'task' | 'trial_exit' | 'bill_due' | 'warranty_expiry';

export type DuePrecision = 'exact_time' | 'date_only' | 'duration_end';

export interface SpendEntry {
  id: string;
  dropId: string;
  title: string;
  amount: number;
  currency: SupportedCurrency;
  direction: SpendDirection;
  category: SpendCategory;
  paymentMode: PaymentMode;
  occurredAt: string; // ISO string
  updatedAt?: string;
  rawClause: string;
  isDemo?: boolean;
}

export interface IouEntry {
  id: string;
  dropId: string;
  person: string;
  personKey: string;
  direction: IouDirection;
  amount: number;
  currency: SupportedCurrency;
  note: string;
  settled: boolean;
  createdAt: string;
  settledAt?: string;
  updatedAt?: string;
  rawClause: string;
  isDemo?: boolean;
}

export interface ReminderEntry {
  id: string;
  dropId: string;
  title: string;
  kind: ReminderKind;
  dueAt: string; // ISO string
  duePrecision: DuePrecision;
  alertOffsetsHours: number[]; // e.g. [48, 12, 0] before dueAt
  completed: boolean;
  createdAt: string;
  completedAt?: string;
  updatedAt?: string;
  notificationIds: number[];
  rawClause: string;
  isDemo?: boolean;
}

export interface VaultNote {
  id: string;
  dropId: string;
  content: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt?: string;
  rawClause: string;
  isDemo?: boolean;
}

export interface CaptureDrop {
  id: string;
  rawText: string;
  source: 'voice' | 'text' | 'ai';
  createdAt: string;
  updatedAt?: string;
  spendIds: string[];
  iouIds: string[];
  reminderIds: string[];
  noteIds: string[];
  undone?: boolean;
  isDemo?: boolean;
}

export type ParsedActionDraft =
  | {
      kind: 'spend';
      title: string;
      amount: number;
      currency?: SupportedCurrency;
      direction: SpendDirection;
      category: SpendCategory;
      paymentMode: PaymentMode;
      occurredAt: string;
      confidence: number;
      rawClause: string;
    }
  | {
      kind: 'iou';
      person: string;
      direction: IouDirection;
      amount: number;
      currency?: SupportedCurrency;
      note: string;
      confidence: number;
      rawClause: string;
    }
  | {
      kind: 'reminder';
      title: string;
      reminderKind: ReminderKind;
      dueAt: string;
      duePrecision: DuePrecision;
      alertOffsetsHours: number[];
      confidence: number;
      rawClause: string;
    }
  | {
      kind: 'note';
      content: string;
      tags: string[];
      confidence: number;
      rawClause: string;
    };

export interface ParseDropResult {
  rawText: string;
  clauses: string[];
  drafts: ParsedActionDraft[];
  warnings?: string[];
}

export interface PersonBalanceSummary {
  personKey: string;
  person: string;
  currency?: SupportedCurrency;
  netAmount: number; // > 0 means they owe you; < 0 means you owe them
  owedToMeTotal: number;
  iOweTotal: number;
  openCount: number;
  entries: IouEntry[];
}

export interface CurrencySpendSummary {
  currency: SupportedCurrency;
  todayExpense: number;
  monthExpense: number;
  monthIncome: number;
  netMonthFlow: number;
  totalExpenseCount: number;
  byCategory: Array<{
    category: SpendCategory;
    amount: number;
    sharePercent: number;
  }>;
}

export interface SpendSummary {
  primaryCurrency: SupportedCurrency;
  todayExpense: number;
  monthExpense: number;
  monthIncome: number;
  netMonthFlow: number;
  totalExpenseCount: number;
  byCategory: Array<{
    category: SpendCategory;
    amount: number;
    sharePercent: number;
  }>;
  byCurrency: Partial<Record<SupportedCurrency, CurrencySpendSummary>>;
  currencies: SupportedCurrency[];
}

export interface ReminderBuckets {
  overdue: ReminderEntry[];
  today: ReminderEntry[];
  next7Days: ReminderEntry[];
  later: ReminderEntry[];
  completed: ReminderEntry[];
  activeTrialsCount: number;
  activeWarrantiesCount: number;
}

export interface GroupExpenseEntry {
  id: string;
  title: string;
  paidBy: string;
  amount: number;
  participants: string[];
  dateLabel: string;
  category: SpendCategory;
}

export interface TripGroup {
  id: string;
  name: string;
  dateRange: string;
  currency?: SupportedCurrency;
  members: string[];
  expenses: GroupExpenseEntry[];
  settledPathKeys?: string[];
  updatedAt?: string;
  isDemo?: boolean;
}

export type RecurringEventType =
  | 'Trial Exit'
  | 'Subscription'
  | 'Warranty'
  | 'EMI / Bill';

export type RecurringCadence = 'monthly' | 'yearly';

export interface RecurringEvent {
  id: string;
  dayOfMonth: number;
  cadence?: RecurringCadence;
  monthOfYear?: number; // 1-12 when cadence is yearly
  title: string;
  amount?: number;
  type: RecurringEventType;
  autopayMode?: PaymentMode;
  createdAt: string;
  updatedAt?: string;
  notificationIds?: number[];
  scheduledForOccurrenceAt?: string;
  isDemo?: boolean;
}

export interface SimplifiedTransfer {
  from: string;
  to: string;
  amount: number;
}

export interface GroupDebtSummary {
  totalSpend: number;
  perHeadAvg: number;
  balances: Record<string, number>;
  transfers: SimplifiedTransfer[];
}

export const SPEND_CATEGORIES: readonly SpendCategory[] = [
  'Food & Dining',
  'Transport & Fuel',
  'Groceries',
  'Shopping',
  'Bills & Utilities',
  'Health & Meds',
  'Subscriptions',
  'Entertainment',
  'Travel',
  'Income',
  'Other',
];

import { z } from 'zod';

export const EncryptedEnvelopeSchema = z.object({
  format: z.literal('nisvoice-e2e-v1'),
  kdf: z.literal('PBKDF2-SHA256'),
  iterations: z.number().int().min(100_000).max(2_000_000),
  salt: z.string().min(8).max(256),
  iv: z.string().min(8).max(128),
  ciphertext: z.string().min(8),
});

export const SyncEncryptedItemSchema = z.object({
  format: z.literal('nisvoice-sync-e2ee-v1'),
  alg: z.literal('AES-GCM'),
  iv: z.string().min(8).max(128),
  ciphertext: z.string().min(8),
});

export type SyncEncryptedItem = z.infer<typeof SyncEncryptedItemSchema>;

export const SpendEntrySchema = z.object({
  id: z.string().min(1).max(80),
  dropId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  amount: z.number().finite().positive().max(100_000_000),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED']).default('INR'),
  direction: z.enum(['expense', 'income']),
  category: z.enum([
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
  ]),
  paymentMode: z.enum(['upi', 'card', 'cash', 'bank', 'other']),
  occurredAt: z.string().min(8).max(64),
  updatedAt: z.string().max(64).optional(),
  rawClause: z.string().max(600),
  isDemo: z.boolean().optional(),
});

export const IouEntrySchema = z.object({
  id: z.string().min(1).max(80),
  dropId: z.string().min(1).max(80),
  person: z.string().min(1).max(80),
  personKey: z.string().min(1).max(80),
  direction: z.enum(['owed_to_me', 'i_owe']),
  amount: z.number().finite().positive().max(100_000_000),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED']).default('INR'),
  note: z.string().max(300),
  settled: z.boolean(),
  createdAt: z.string().min(8).max(64),
  settledAt: z.string().max(64).optional(),
  updatedAt: z.string().max(64).optional(),
  rawClause: z.string().max(600),
  isDemo: z.boolean().optional(),
});

export const ReminderEntrySchema = z.object({
  id: z.string().min(1).max(80),
  dropId: z.string().min(1).max(80),
  title: z.string().min(1).max(240),
  kind: z.enum(['task', 'trial_exit', 'bill_due', 'warranty_expiry']),
  dueAt: z.string().min(8).max(64),
  duePrecision: z.enum(['exact_time', 'date_only', 'duration_end']),
  alertOffsetsHours: z.array(z.number().finite().min(0).max(8760)).max(6),
  completed: z.boolean(),
  createdAt: z.string().min(8).max(64),
  completedAt: z.string().max(64).optional(),
  updatedAt: z.string().max(64).optional(),
  notificationIds: z.array(z.number().int().nonnegative()).max(12).optional().default([]),
  rawClause: z.string().max(600),
  isDemo: z.boolean().optional(),
});

export const VaultNoteSchema = z.object({
  id: z.string().min(1).max(80),
  dropId: z.string().min(1).max(80),
  content: z.string().min(1).max(4000),
  tags: z.array(z.string().min(1).max(40)).max(20),
  pinned: z.boolean(),
  createdAt: z.string().min(8).max(64),
  updatedAt: z.string().max(64).optional(),
  rawClause: z.string().max(600),
  isDemo: z.boolean().optional(),
});

export const CaptureDropSchema = z.object({
  id: z.string().min(1).max(80),
  rawText: z.string().min(1).max(4000),
  source: z.enum(['voice', 'text', 'ai']),
  createdAt: z.string().min(8).max(64),
  updatedAt: z.string().max(64).optional(),
  spendIds: z.array(z.string().max(80)).max(50),
  iouIds: z.array(z.string().max(80)).max(50),
  reminderIds: z.array(z.string().max(80)).max(50),
  noteIds: z.array(z.string().max(80)).max(50),
  undone: z.boolean().optional(),
  isDemo: z.boolean().optional(),
});

export const GroupExpenseSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  paidBy: z.string().min(1).max(80),
  amount: z.number().finite().positive().max(100_000_000),
  participants: z.array(z.string().min(1).max(80)).min(1).max(40),
  dateLabel: z.string().min(1).max(64),
  category: z.enum([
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
  ]),
});

export const TripGroupSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  dateRange: z.string().min(1).max(80),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED']).optional(),
  members: z.array(z.string().min(1).max(80)).min(1).max(40),
  expenses: z.array(GroupExpenseSchema).max(1000),
  settledPathKeys: z.array(z.string().max(160)).max(500).optional(),
  updatedAt: z.string().max(64).optional(),
  isDemo: z.boolean().optional(),
});

export const RecurringEventSchema = z.object({
  id: z.string().min(1).max(80),
  dayOfMonth: z.number().int().min(1).max(31),
  cadence: z.enum(['monthly', 'yearly']).optional(),
  monthOfYear: z.number().int().min(1).max(12).optional(),
  title: z.string().min(1).max(200),
  amount: z.number().finite().positive().max(100_000_000).optional(),
  type: z.enum(['Trial Exit', 'Subscription', 'Warranty', 'EMI / Bill']),
  autopayMode: z.enum(['upi', 'card', 'cash', 'bank', 'other']).optional(),
  createdAt: z.string().min(8).max(64),
  updatedAt: z.string().max(64).optional(),
  notificationIds: z.array(z.number().int().nonnegative()).max(12).optional(),
  scheduledForOccurrenceAt: z.string().max(64).optional(),
  isDemo: z.boolean().optional(),
});

export const SnapshotStrictSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: z.string().max(64).optional(),
  spends: z.array(SpendEntrySchema).max(10_000),
  ious: z.array(IouEntrySchema).max(10_000),
  reminders: z.array(ReminderEntrySchema).max(10_000),
  notes: z.array(VaultNoteSchema).max(10_000),
  drops: z.array(CaptureDropSchema).max(500),
  tripGroups: z.array(TripGroupSchema).max(200).optional(),
  recurringEvents: z.array(RecurringEventSchema).max(500).optional(),
  deletedItemIds: z.array(z.string().max(80)).max(500).optional(),
});

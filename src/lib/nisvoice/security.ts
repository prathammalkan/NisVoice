import { z } from 'zod';

const PBKDF2_ITERATIONS = 120_000;

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error('Web Crypto API is unavailable in this runtime.');
}

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(encoded: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(encoded, 'base64'));
  }
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function sanitizePlainText(value: string, maxLength = 2000): string {
  // Strip NUL and C0/C1 control chars except tab/newline
  const cleaned = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '');
  return cleaned.trim().slice(0, maxLength);
}

export function escapeXmlPromptText(value: string): string {
  return sanitizePlainText(value, 3000)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const POISONED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeParsedJsonTree<T>(input: T, depth = 0): T {
  if (depth > 16 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeParsedJsonTree(item, depth + 1)) as unknown as T;
  }
  const cleanObj: Record<string, unknown> = Object.create(null);
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (POISONED_KEYS.has(key)) continue;
    cleanObj[key] = sanitizeParsedJsonTree(val, depth + 1);
  }
  return cleanObj as T;
}

export async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  usages: KeyUsage[],
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function hashDevicePin(pin: string): Promise<{
  salt: string;
  hash: string;
  iterations: number;
}> {
  const trimmed = pin.trim();
  if (!/^\d{4,8}$/.test(trimmed)) {
    throw new Error('PIN must be 4 to 8 digits.');
  }
  const subtle = getSubtleCrypto();
  const salt = getRandomBytes(16);
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(trimmed),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );

  return {
    salt: toBase64(salt),
    hash: toBase64(new Uint8Array(bits)),
    iterations: PBKDF2_ITERATIONS,
  };
}

export async function verifyDevicePin(
  candidatePin: string,
  storedSalt: string,
  storedHash: string,
  iterations = PBKDF2_ITERATIONS
): Promise<boolean> {
  const trimmed = candidatePin.trim();
  if (!/^\d{4,8}$/.test(trimmed) || !storedSalt || !storedHash) return false;
  try {
    const subtle = getSubtleCrypto();
    const salt = fromBase64(storedSalt);
    const expected = fromBase64(storedHash);
    const enc = new TextEncoder();
    const baseKey = await subtle.importKey(
      'raw',
      enc.encode(trimmed),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as unknown as BufferSource,
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      256
    );
    return constantTimeEqual(new Uint8Array(bits), expected);
  } catch {
    return false;
  }
}

export interface EncryptedEnvelope {
  format: 'nisvoice-e2e-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export const EncryptedEnvelopeSchema = z.object({
  format: z.literal('nisvoice-e2e-v1'),
  kdf: z.literal('PBKDF2-SHA256'),
  iterations: z.number().int().min(100_000).max(2_000_000),
  salt: z.string().min(8).max(256),
  iv: z.string().min(8).max(128),
  ciphertext: z.string().min(8),
});

export function generateVaultMasterKey(): string {
  return toBase64(getRandomBytes(32));
}

async function encryptWithSecretRaw(
  plaintext: string,
  secret: string
): Promise<EncryptedEnvelope> {
  const subtle = getSubtleCrypto();
  const salt = getRandomBytes(16);
  const iv = getRandomBytes(12);
  const key = await deriveAesKey(secret, salt, ['encrypt'], PBKDF2_ITERATIONS);
  const encoded = new TextEncoder().encode(plaintext);

  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoded
  );

  return {
    format: 'nisvoice-e2e-v1',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuf)),
  };
}

export async function encryptSecretWithPin(
  secret: string,
  pin: string
): Promise<EncryptedEnvelope> {
  const trimmed = pin.trim();
  if (!/^\d{4,8}$/.test(trimmed)) {
    throw new Error('PIN must be 4 to 8 digits.');
  }
  return encryptWithSecretRaw(secret, trimmed);
}

export async function decryptSecretWithPin(
  envelope: EncryptedEnvelope,
  pin: string
): Promise<string> {
  const trimmed = pin.trim();
  if (!/^\d{4,8}$/.test(trimmed)) {
    throw new Error('Invalid PIN format.');
  }
  return decryptWithPassphrase(envelope, trimmed);
}

export async function encryptWithPassphrase(
  plaintext: string,
  passphrase: string
): Promise<EncryptedEnvelope> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error('Passphrase must be at least 8 characters.');
  }
  return encryptWithSecretRaw(plaintext, passphrase);
}

export async function decryptWithPassphrase(
  envelope: EncryptedEnvelope,
  passphrase: string
): Promise<string> {
  if (envelope.format !== 'nisvoice-e2e-v1') {
    throw new Error('Unsupported encrypted backup format.');
  }
  const iters =
    typeof envelope.iterations === 'number' &&
    Number.isFinite(envelope.iterations) &&
    envelope.iterations >= 100_000 &&
    envelope.iterations <= 2_000_000
      ? Math.trunc(envelope.iterations)
      : PBKDF2_ITERATIONS;

  const subtle = getSubtleCrypto();
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const cipherBytes = fromBase64(envelope.ciphertext);
  const key = await deriveAesKey(passphrase, salt, ['decrypt'], iters);

  const plainBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    cipherBytes as unknown as BufferSource
  );
  return new TextDecoder().decode(plainBuf);
}

export const SyncEncryptedItemSchema = z.object({
  format: z.literal('nisvoice-sync-e2ee-v1'),
  alg: z.literal('AES-GCM'),
  iv: z.string().min(8).max(128),
  ciphertext: z.string().min(8),
});

export type SyncEncryptedItem = z.infer<typeof SyncEncryptedItemSchema>;

export function generateEncryptionSalt(): string {
  return toBase64(getRandomBytes(16));
}

export async function deriveSyncAesKey(
  passphrase: string,
  saltBase64: string
): Promise<CryptoKey> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error('Sync E2EE passphrase must be at least 8 characters.');
  }
  const salt = fromBase64(saltBase64);
  if (salt.length < 8) {
    throw new Error('Invalid cloud encryption salt.');
  }
  return deriveAesKey(passphrase, salt, ['encrypt', 'decrypt'], PBKDF2_ITERATIONS);
}

export async function encryptSyncPayload(
  payload: unknown,
  syncKey: CryptoKey
): Promise<SyncEncryptedItem> {
  const subtle = getSubtleCrypto();
  const iv = getRandomBytes(12);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    syncKey,
    encoded
  );
  return {
    format: 'nisvoice-sync-e2ee-v1',
    alg: 'AES-GCM',
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptSyncPayload(
  envelope: SyncEncryptedItem,
  syncKey: CryptoKey
): Promise<unknown> {
  const subtle = getSubtleCrypto();
  const iv = fromBase64(envelope.iv);
  const cipherBytes = fromBase64(envelope.ciphertext);
  const plainBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    syncKey,
    cipherBytes as unknown as BufferSource
  );
  const plainText = new TextDecoder().decode(plainBuf);
  return sanitizeParsedJsonTree(JSON.parse(plainText));
}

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
  notificationIds: z.array(z.number().int().nonnegative()).max(12),
  rawClause: z.string().max(600),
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
  members: z.array(z.string().min(1).max(80)).min(1).max(40),
  expenses: z.array(GroupExpenseSchema).max(1000),
  settledPathKeys: z.array(z.string().max(160)).max(500).optional(),
  updatedAt: z.string().max(64).optional(),
});

export const RecurringEventSchema = z.object({
  id: z.string().min(1).max(80),
  dayOfMonth: z.number().int().min(1).max(31),
  title: z.string().min(1).max(200),
  amount: z.number().finite().positive().max(100_000_000).optional(),
  type: z.enum(['Trial Exit', 'Subscription', 'Warranty', 'EMI / Bill']),
  autopayMode: z.enum(['upi', 'card', 'cash', 'bank', 'other']).optional(),
  createdAt: z.string().min(8).max(64),
  updatedAt: z.string().max(64).optional(),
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

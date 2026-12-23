import type {
  CaptureDrop,
  IouEntry,
  RecurringEvent,
  ReminderEntry,
  SpendEntry,
  SupportedCurrency,
  SupportedSpeechLocale,
  TripGroup,
  VaultNote,
} from './types.ts';
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
  sanitizeParsedJsonTree,
  type EncryptedEnvelope,
} from './security.ts';

export interface NisVoiceSettings {
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  privacyScreenEnabled: boolean;
  lockEnabled: boolean;
  biometricLockEnabled: boolean;
  biometricMethod: 'strong' | 'face';
  autoLockGraceSeconds: 0 | 30 | 120;
  clipboardClearSeconds: 0 | 30;
  currency: SupportedCurrency;
  speechLocale: SupportedSpeechLocale;
  pinSalt: string;
  pinHash: string;
  pinIterations: number;
  geminiApiKey: string;
  cloudSyncPassphrase: string;
  userName: string;
  onboardingSeen: boolean;
  onboardingWalkthroughSeen: boolean;
  groupsTipSeen: boolean;
  vaultSecurityTipSeen: boolean;
  batteryWhitelistPromptShown: boolean;
  hinglishHintSeen: boolean;
  syncOwnerUserId: string;
}

export interface NisVoiceSnapshot {
  schemaVersion: 1;
  updatedAt: string;
  spends: SpendEntry[];
  ious: IouEntry[];
  reminders: ReminderEntry[];
  notes: VaultNote[];
  drops: CaptureDrop[];
  tripGroups: TripGroup[];
  recurringEvents: RecurringEvent[];
  deletedItemIds: string[];
  settings: NisVoiceSettings;
}

export interface SealedPublicSettings {
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  privacyScreenEnabled: boolean;
  lockEnabled: boolean;
  biometricLockEnabled: boolean;
  biometricMethod: 'strong' | 'face';
  autoLockGraceSeconds: 0 | 30 | 120;
  clipboardClearSeconds: 0 | 30;
  currency: SupportedCurrency;
  speechLocale: SupportedSpeechLocale;
  pinSalt: string;
  pinHash: string;
  pinIterations: number;
  syncOwnerUserId: string;
}

export interface SealedWorkspaceRecord {
  kind: 'nisvoice-sealed-v1';
  publicSettings: SealedPublicSettings;
  wrappedKeyPin: EncryptedEnvelope;
  encryptedSnapshot: EncryptedEnvelope;
}

export interface SealContext {
  vaultKey: string;
  wrappedKeyPin: EncryptedEnvelope;
}

export interface LockGuardState {
  failedAttempts: number;
  cooldownUntil: number | null;
}

export interface SaveOptions {
  replace?: boolean;
  prunedTombstoneIds?: string[];
}

export interface StorageDriver {
  load(): Promise<NisVoiceSnapshot | null>;
  save(snapshot: NisVoiceSnapshot, options?: SaveOptions): Promise<void>;
  clear(): Promise<void>;
}

const DB_LOCK_NAME = 'nisvoice-db';
const SYNC_CHANNEL_NAME = 'nisvoice-workspace-sync';
const TAB_INSTANCE_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Math.random().toString(36).slice(2, 10)}`;

export function resolveItemTimestampMs(item: {
  updatedAt?: string;
  settledAt?: string;
  completedAt?: string;
  createdAt?: string;
  occurredAt?: string;
}): number {
  const candidates = [
    item.updatedAt,
    item.settledAt,
    item.completedAt,
    item.createdAt,
    item.occurredAt,
  ];
  let best = 0;
  for (const field of candidates) {
    if (typeof field === 'string') {
      const parsed = Date.parse(field);
      if (Number.isFinite(parsed) && parsed > best) {
        best = parsed;
      }
    }
  }
  return best;
}

/**
 * Combines an existing persisted snapshot with an incoming mutation snapshot so
 * concurrent tabs writing without a reload preserve each other's additions,
 * latest item edits (Last-Write-Wins), and deletion tombstones.
 */
export function mergeSnapshotsForSave(
  onDisk: NisVoiceSnapshot,
  incoming: NisVoiceSnapshot,
  options?: SaveOptions
): NisVoiceSnapshot {
  const prunedSet = new Set(options?.prunedTombstoneIds ?? []);
  const deletedItemIds = Array.from(
    new Set([...(incoming.deletedItemIds ?? []), ...(onDisk.deletedItemIds ?? [])])
  )
    .filter((id) => !prunedSet.has(id))
    .slice(0, 500);
  const deletedSet = new Set(deletedItemIds);

  const mergeCollection = <
    T extends {
      id: string;
      updatedAt?: string;
      settledAt?: string;
      completedAt?: string;
      createdAt?: string;
      occurredAt?: string;
    },
  >(
    diskItems: T[],
    incomingItems: T[]
  ): T[] => {
    const incomingIds = new Set<string>();
    const incomingById = new Map<string, T>();
    for (const item of incomingItems) {
      if (deletedSet.has(item.id)) continue;
      incomingIds.add(item.id);
      incomingById.set(item.id, item);
    }

    const diskOnly: T[] = [];
    const resolvedById = new Map<string, T>();
    for (const item of diskItems) {
      if (deletedSet.has(item.id)) continue;
      const inc = incomingById.get(item.id);
      if (!inc) {
        diskOnly.push(item);
      } else {
        resolvedById.set(
          item.id,
          resolveItemTimestampMs(inc) >= resolveItemTimestampMs(item) ? inc : item
        );
      }
    }

    const orderedIncoming: T[] = [];
    const seen = new Set<string>();
    for (const item of incomingItems) {
      if (!incomingIds.has(item.id) || seen.has(item.id)) continue;
      seen.add(item.id);
      orderedIncoming.push(resolvedById.get(item.id) ?? item);
    }
    return [...diskOnly, ...orderedIncoming];
  };

  return {
    schemaVersion: 1,
    updatedAt: incoming.updatedAt || onDisk.updatedAt,
    spends: mergeCollection(onDisk.spends, incoming.spends),
    ious: mergeCollection(onDisk.ious, incoming.ious),
    reminders: mergeCollection(onDisk.reminders, incoming.reminders),
    notes: mergeCollection(onDisk.notes, incoming.notes),
    drops: mergeCollection(onDisk.drops, incoming.drops).slice(0, 150),
    tripGroups: mergeCollection(onDisk.tripGroups ?? [], incoming.tripGroups ?? []),
    recurringEvents: mergeCollection(
      onDisk.recurringEvents ?? [],
      incoming.recurringEvents ?? []
    ),
    deletedItemIds,
    settings: { ...incoming.settings },
  };
}

export function getSyncChannelName(): string {
  return SYNC_CHANNEL_NAME;
}

export function getTabInstanceId(): string {
  return TAB_INSTANCE_ID;
}

function postWorkspaceBroadcast(type: 'updated' | 'cleared'): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.postMessage({ senderId: TAB_INSTANCE_ID, type, ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore when BroadcastChannel is unsupported or closed
  }
}

async function withDbLock<T>(fn: () => Promise<T>): Promise<T> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.locks &&
    typeof navigator.locks.request === 'function'
  ) {
    return navigator.locks.request(DB_LOCK_NAME, fn);
  }
  return fn();
}

export const DEFAULT_SETTINGS: NisVoiceSettings = {
  hapticsEnabled: true,
  notificationsEnabled: true,
  privacyScreenEnabled: true,
  lockEnabled: false,
  biometricLockEnabled: false,
  biometricMethod: 'strong',
  autoLockGraceSeconds: 0,
  clipboardClearSeconds: 30,
  currency: 'INR',
  speechLocale: 'en-IN',
  pinSalt: '',
  pinHash: '',
  pinIterations: 120_000,
  geminiApiKey: '',
  cloudSyncPassphrase: '',
  userName: '',
  onboardingSeen: false,
  onboardingWalkthroughSeen: false,
  groupsTipSeen: false,
  vaultSecurityTipSeen: false,
  batteryWhitelistPromptShown: false,
  hinglishHintSeen: false,
  syncOwnerUserId: '',
};

export function createEmptySnapshot(now: Date = new Date()): NisVoiceSnapshot {
  return {
    schemaVersion: 1,
    updatedAt: now.toISOString(),
    spends: [],
    ious: [],
    reminders: [],
    notes: [],
    drops: [],
    tripGroups: [],
    recurringEvents: [],
    deletedItemIds: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function cloneSnapshot(snapshot: NisVoiceSnapshot): NisVoiceSnapshot {
  return {
    schemaVersion: 1,
    updatedAt: snapshot.updatedAt,
    spends: snapshot.spends.map((s) => ({ ...s })),
    ious: snapshot.ious.map((i) => ({ ...i })),
    reminders: snapshot.reminders.map((r) => ({
      ...r,
      alertOffsetsHours: [...r.alertOffsetsHours],
      notificationIds: [...r.notificationIds],
    })),
    notes: snapshot.notes.map((n) => ({ ...n, tags: [...n.tags] })),
    drops: snapshot.drops.map((d) => ({
      ...d,
      spendIds: [...d.spendIds],
      iouIds: [...d.iouIds],
      reminderIds: [...d.reminderIds],
      noteIds: [...d.noteIds],
    })),
    tripGroups: (snapshot.tripGroups ?? []).map((g) => ({
      ...g,
      members: [...g.members],
      settledPathKeys: [...(g.settledPathKeys ?? [])],
      expenses: g.expenses.map((ex) => ({
        ...ex,
        participants: [...ex.participants],
      })),
    })),
    recurringEvents: (snapshot.recurringEvents ?? []).map((ev) => ({
      ...ev,
      ...(Array.isArray(ev.notificationIds)
        ? { notificationIds: [...ev.notificationIds] }
        : {}),
    })),
    deletedItemIds: [...(snapshot.deletedItemIds ?? [])].slice(0, 500),
    settings: { ...snapshot.settings },
  };
}

export function validateSnapshotShape(raw: unknown): NisVoiceSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<NisVoiceSnapshot>;

  if (
    !Array.isArray(candidate.spends) ||
    !Array.isArray(candidate.ious) ||
    !Array.isArray(candidate.reminders) ||
    !Array.isArray(candidate.notes) ||
    !Array.isArray(candidate.drops)
  ) {
    return null;
  }

  const rawSettings = (candidate.settings ?? {}) as Partial<NisVoiceSettings>;

  return {
    schemaVersion: 1,
    updatedAt:
      typeof candidate.updatedAt === 'string'
        ? candidate.updatedAt
        : new Date().toISOString(),
    spends: candidate.spends.map((s) => ({ ...s })),
    ious: candidate.ious.map((i) => ({ ...i })),
    reminders: candidate.reminders.map((r) => ({
      ...r,
      alertOffsetsHours: Array.isArray(r.alertOffsetsHours)
        ? [...r.alertOffsetsHours]
        : [0],
      notificationIds: Array.isArray(r.notificationIds)
        ? [...r.notificationIds]
        : [],
    })),
    notes: candidate.notes.map((n) => ({
      ...n,
      tags: Array.isArray(n.tags) ? [...n.tags] : ['note'],
    })),
    drops: candidate.drops.map((d) => ({
      ...d,
      spendIds: Array.isArray(d.spendIds) ? [...d.spendIds] : [],
      iouIds: Array.isArray(d.iouIds) ? [...d.iouIds] : [],
      reminderIds: Array.isArray(d.reminderIds) ? [...d.reminderIds] : [],
      noteIds: Array.isArray(d.noteIds) ? [...d.noteIds] : [],
    })),
    tripGroups: Array.isArray(candidate.tripGroups)
      ? candidate.tripGroups.map((g) => ({
          ...g,
          currency:
            g.currency === 'USD' ||
            g.currency === 'EUR' ||
            g.currency === 'GBP' ||
            g.currency === 'AED' ||
            g.currency === 'INR'
              ? g.currency
              : undefined,
          members: Array.isArray(g.members) ? [...g.members] : [],
          settledPathKeys: Array.isArray(g.settledPathKeys)
            ? [...g.settledPathKeys]
            : [],
          expenses: Array.isArray(g.expenses)
            ? g.expenses.map((ex) => ({
                ...ex,
                participants: Array.isArray(ex.participants)
                  ? [...ex.participants]
                  : [],
              }))
            : [],
        }))
      : [],
    recurringEvents: Array.isArray(candidate.recurringEvents)
      ? candidate.recurringEvents.map((ev) => ({
          ...ev,
          ...(Array.isArray(ev.notificationIds)
            ? { notificationIds: [...ev.notificationIds] }
            : {}),
        }))
      : [],
    deletedItemIds: Array.isArray(candidate.deletedItemIds)
      ? candidate.deletedItemIds
          .filter((id): id is string => typeof id === 'string')
          .slice(0, 500)
      : [],
    settings: {
      hapticsEnabled:
        typeof rawSettings.hapticsEnabled === 'boolean'
          ? rawSettings.hapticsEnabled
          : DEFAULT_SETTINGS.hapticsEnabled,
      notificationsEnabled:
        typeof rawSettings.notificationsEnabled === 'boolean'
          ? rawSettings.notificationsEnabled
          : DEFAULT_SETTINGS.notificationsEnabled,
      privacyScreenEnabled:
        typeof rawSettings.privacyScreenEnabled === 'boolean'
          ? rawSettings.privacyScreenEnabled
          : DEFAULT_SETTINGS.privacyScreenEnabled,
      lockEnabled:
        typeof rawSettings.lockEnabled === 'boolean'
          ? rawSettings.lockEnabled
          : DEFAULT_SETTINGS.lockEnabled,
      biometricLockEnabled:
        typeof rawSettings.biometricLockEnabled === 'boolean'
          ? rawSettings.biometricLockEnabled
          : DEFAULT_SETTINGS.biometricLockEnabled,
      biometricMethod:
        rawSettings.biometricMethod === 'face' ? 'face' : DEFAULT_SETTINGS.biometricMethod,
      autoLockGraceSeconds:
        rawSettings.autoLockGraceSeconds === 30 || rawSettings.autoLockGraceSeconds === 120
          ? rawSettings.autoLockGraceSeconds
          : DEFAULT_SETTINGS.autoLockGraceSeconds,
      clipboardClearSeconds:
        rawSettings.clipboardClearSeconds === 0 ? 0 : DEFAULT_SETTINGS.clipboardClearSeconds,
      currency:
        rawSettings.currency === 'USD' ||
        rawSettings.currency === 'EUR' ||
        rawSettings.currency === 'GBP' ||
        rawSettings.currency === 'AED'
          ? rawSettings.currency
          : DEFAULT_SETTINGS.currency,
      speechLocale:
        rawSettings.speechLocale === 'hi-IN' ||
        rawSettings.speechLocale === 'en-US' ||
        rawSettings.speechLocale === 'en-GB'
          ? rawSettings.speechLocale
          : DEFAULT_SETTINGS.speechLocale,
      pinSalt:
        typeof rawSettings.pinSalt === 'string' ? rawSettings.pinSalt : '',
      pinHash:
        typeof rawSettings.pinHash === 'string' ? rawSettings.pinHash : '',
      pinIterations:
        typeof rawSettings.pinIterations === 'number' &&
        rawSettings.pinIterations >= 10_000
          ? rawSettings.pinIterations
          : DEFAULT_SETTINGS.pinIterations,
      geminiApiKey:
        typeof rawSettings.geminiApiKey === 'string' ? rawSettings.geminiApiKey : '',
      cloudSyncPassphrase:
        typeof rawSettings.cloudSyncPassphrase === 'string'
          ? rawSettings.cloudSyncPassphrase
          : '',
      userName:
        typeof rawSettings.userName === 'string' ? rawSettings.userName : '',
      onboardingSeen:
        typeof rawSettings.onboardingSeen === 'boolean'
          ? rawSettings.onboardingSeen
          : DEFAULT_SETTINGS.onboardingSeen,
      onboardingWalkthroughSeen:
        typeof rawSettings.onboardingWalkthroughSeen === 'boolean'
          ? rawSettings.onboardingWalkthroughSeen
          : DEFAULT_SETTINGS.onboardingWalkthroughSeen,
      groupsTipSeen:
        typeof rawSettings.groupsTipSeen === 'boolean'
          ? rawSettings.groupsTipSeen
          : DEFAULT_SETTINGS.groupsTipSeen,
      vaultSecurityTipSeen:
        typeof rawSettings.vaultSecurityTipSeen === 'boolean'
          ? rawSettings.vaultSecurityTipSeen
          : DEFAULT_SETTINGS.vaultSecurityTipSeen,
      batteryWhitelistPromptShown:
        typeof rawSettings.batteryWhitelistPromptShown === 'boolean'
          ? rawSettings.batteryWhitelistPromptShown
          : DEFAULT_SETTINGS.batteryWhitelistPromptShown,
      hinglishHintSeen:
        typeof rawSettings.hinglishHintSeen === 'boolean'
          ? rawSettings.hinglishHintSeen
          : DEFAULT_SETTINGS.hinglishHintSeen,
      syncOwnerUserId:
        typeof rawSettings.syncOwnerUserId === 'string'
          ? rawSettings.syncOwnerUserId
          : '',
    },
  };
}

export class MemoryStorageDriver implements StorageDriver {
  private data: NisVoiceSnapshot | null;

  constructor(initial: NisVoiceSnapshot | null = null) {
    this.data = initial ? cloneSnapshot(initial) : null;
  }

  async load(): Promise<NisVoiceSnapshot | null> {
    return this.data ? cloneSnapshot(this.data) : null;
  }

  async save(snapshot: NisVoiceSnapshot, options?: SaveOptions): Promise<void> {
    const incoming = cloneSnapshot(snapshot);
    this.data =
      !options?.replace && this.data
        ? mergeSnapshotsForSave(this.data, incoming, options)
        : incoming;
  }

  async clear(): Promise<void> {
    this.data = null;
  }
}

const DB_NAME = 'nisvoice-local-db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const SNAPSHOT_KEY = 'primary';
const LOCK_GUARD_KEY = 'lock_guard';
const LEGACY_LS_KEY = 'nisvoice_snapshot_v1';
const LOCK_GUARD_LS_KEY = 'nisvoice_lock_guard_v1';

function isValidEncryptedEnvelopeShape(raw: unknown): raw is EncryptedEnvelope {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as Partial<EncryptedEnvelope>;
  return (
    e.format === 'nisvoice-e2e-v1' &&
    e.kdf === 'PBKDF2-SHA256' &&
    typeof e.iterations === 'number' &&
    Number.isInteger(e.iterations) &&
    e.iterations >= 100_000 &&
    e.iterations <= 2_000_000 &&
    typeof e.salt === 'string' &&
    e.salt.length >= 8 &&
    e.salt.length <= 256 &&
    typeof e.iv === 'string' &&
    e.iv.length >= 8 &&
    e.iv.length <= 128 &&
    typeof e.ciphertext === 'string' &&
    e.ciphertext.length >= 8
  );
}

function isSealedRecord(raw: unknown): raw is SealedWorkspaceRecord {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Partial<SealedWorkspaceRecord>;
  return (
    r.kind === 'nisvoice-sealed-v1' &&
    Boolean(r.publicSettings) &&
    isValidEncryptedEnvelopeShape(r.wrappedKeyPin) &&
    isValidEncryptedEnvelopeShape(r.encryptedSnapshot)
  );
}

function clearLegacyLocalStorageSnapshot(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LEGACY_LS_KEY);
    }
  } catch {
    // Ignore
  }
}

async function readLegacyLocalStorageOnce(): Promise<NisVoiceSnapshot | null> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) return null;
    const clean = sanitizeParsedJsonTree(JSON.parse(raw));
    const { SnapshotStrictSchema } = await import('./schemas.ts');
    const strict = SnapshotStrictSchema.safeParse(clean);
    if (!strict.success) return null;
    const candidate = {
      ...strict.data,
      settings: (clean as { settings?: unknown })?.settings,
    };
    return validateSnapshotShape(candidate);
  } catch {
    return null;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function buildPublicSettings(settings: NisVoiceSettings): SealedPublicSettings {
  return {
    hapticsEnabled: settings.hapticsEnabled,
    notificationsEnabled: settings.notificationsEnabled,
    privacyScreenEnabled: settings.privacyScreenEnabled,
    lockEnabled: settings.lockEnabled,
    biometricLockEnabled: settings.biometricLockEnabled,
    biometricMethod: settings.biometricMethod,
    autoLockGraceSeconds: settings.autoLockGraceSeconds,
    clipboardClearSeconds: settings.clipboardClearSeconds,
    currency: settings.currency,
    speechLocale: settings.speechLocale,
    pinSalt: settings.pinSalt,
    pinHash: settings.pinHash,
    pinIterations: settings.pinIterations,
    syncOwnerUserId: settings.syncOwnerUserId ?? '',
  };
}

export class IndexedDbStorageDriver implements StorageDriver {
  private writeQueue: Promise<void> = Promise.resolve();
  private sealContext: SealContext | null = null;

  setSealContext(ctx: SealContext | null): void {
    this.sealContext = ctx ? { ...ctx } : null;
  }

  getSealContext(): SealContext | null {
    return this.sealContext ? { ...this.sealContext } : null;
  }

  private async readIdbKey(key: string): Promise<unknown> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
    const db = await openDatabase();
    try {
      return await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  }

  private async writeIdbKey(key: string, value: unknown): Promise<void> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) return;
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async peekSealedState(): Promise<SealedWorkspaceRecord | null> {
    try {
      const loaded = await this.readIdbKey(SNAPSHOT_KEY);
      return isSealedRecord(loaded) ? loaded : null;
    } catch {
      return null;
    }
  }

  async loadLockGuard(): Promise<LockGuardState> {
    let fromLs: LockGuardState = { failedAttempts: 0, cooldownUntil: null };
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(LOCK_GUARD_LS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<LockGuardState>;
          fromLs = {
            failedAttempts:
              typeof parsed.failedAttempts === 'number' && parsed.failedAttempts >= 0
                ? parsed.failedAttempts
                : 0,
            cooldownUntil:
              typeof parsed.cooldownUntil === 'number' ? parsed.cooldownUntil : null,
          };
        }
      }
    } catch {
      // Ignore
    }

    try {
      const rawIdb = (await this.readIdbKey(LOCK_GUARD_KEY)) as Partial<LockGuardState> | null;
      const fromIdb: LockGuardState = {
        failedAttempts:
          typeof rawIdb?.failedAttempts === 'number' && rawIdb.failedAttempts >= 0
            ? rawIdb.failedAttempts
            : 0,
        cooldownUntil:
          typeof rawIdb?.cooldownUntil === 'number' ? rawIdb.cooldownUntil : null,
      };
      // Take the stricter of IDB and localStorage so wiping one cannot clear attempts
      const failedAttempts = Math.max(fromLs.failedAttempts, fromIdb.failedAttempts);
      const cooldownUntil =
        Math.max(fromLs.cooldownUntil ?? 0, fromIdb.cooldownUntil ?? 0) || null;
      return { failedAttempts, cooldownUntil };
    } catch {
      return fromLs;
    }
  }

  async saveLockGuard(state: LockGuardState): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LOCK_GUARD_LS_KEY, JSON.stringify(state));
      }
    } catch {
      // Ignore
    }
    try {
      await this.writeIdbKey(LOCK_GUARD_KEY, state);
    } catch {
      // Ignore
    }
  }

  private async readUnlockedSnapshotFromIdb(
    activeSeal: SealContext | null
  ): Promise<NisVoiceSnapshot | null> {
    const loaded = await this.readIdbKey(SNAPSHOT_KEY);
    if (!loaded) return null;

    if (isSealedRecord(loaded)) {
      if (!activeSeal) {
        throw new Error('Workspace sealed on disk; unlock required before saving.');
      }
      const jsonText = await decryptWithPassphrase(
        loaded.encryptedSnapshot,
        activeSeal.vaultKey
      );
      const clean = sanitizeParsedJsonTree(JSON.parse(jsonText));
      return validateSnapshotShape(clean);
    }

    return validateSnapshotShape(loaded);
  }

  async load(): Promise<NisVoiceSnapshot | null> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return readLegacyLocalStorageOnce();
    }
    try {
      const loaded = await this.readIdbKey(SNAPSHOT_KEY);

      if (isSealedRecord(loaded)) {
        if (!this.sealContext) {
          // Locked: do NOT hydrate spends, notes, IOUs, or API key into RAM
          const lockedStub = createEmptySnapshot();
          lockedStub.settings = {
            ...DEFAULT_SETTINGS,
            ...loaded.publicSettings,
          };
          return lockedStub;
        }
        const jsonText = await decryptWithPassphrase(
          loaded.encryptedSnapshot,
          this.sealContext.vaultKey
        );
        const clean = sanitizeParsedJsonTree(JSON.parse(jsonText));
        const validSealed = validateSnapshotShape(clean);
        clearLegacyLocalStorageSnapshot();
        return validSealed;
      }

      const valid = validateSnapshotShape(loaded);
      if (valid) {
        // Purge any legacy plaintext mirror from localStorage
        clearLegacyLocalStorageSnapshot();
        return valid;
      }

      const migratedLegacy = await readLegacyLocalStorageOnce();
      if (migratedLegacy) {
        await this.save(migratedLegacy);
        clearLegacyLocalStorageSnapshot();
      }
      return migratedLegacy;
    } catch {
      return null;
    }
  }

  async save(snapshot: NisVoiceSnapshot, options?: SaveOptions): Promise<void> {
    const copy = cloneSnapshot(snapshot);
    const activeSeal = this.sealContext;
    this.writeQueue = this.writeQueue.then(async () => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) return;
      try {
        await withDbLock(async () => {
          let snapshotToWrite = copy;
          if (!options?.replace) {
            const onDisk = await this.readUnlockedSnapshotFromIdb(activeSeal);
            if (onDisk) {
              snapshotToWrite = mergeSnapshotsForSave(onDisk, copy, options);
            }
          }

          if (snapshotToWrite.settings.lockEnabled && activeSeal) {
            const encryptedSnapshot = await encryptWithPassphrase(
              JSON.stringify(snapshotToWrite),
              activeSeal.vaultKey
            );
            const sealedRecord: SealedWorkspaceRecord = {
              kind: 'nisvoice-sealed-v1',
              publicSettings: buildPublicSettings(snapshotToWrite.settings),
              wrappedKeyPin: activeSeal.wrappedKeyPin,
              encryptedSnapshot,
            };
            await this.writeIdbKey(SNAPSHOT_KEY, sealedRecord);
          } else {
            await this.writeIdbKey(SNAPSHOT_KEY, snapshotToWrite);
          }
          clearLegacyLocalStorageSnapshot();
        });
        postWorkspaceBroadcast('updated');
      } catch {
        // Ignore IDB or sealed-tab failure cleanly
      }
    });
    return this.writeQueue;
  }

  async clear(): Promise<void> {
    this.sealContext = null;
    this.writeQueue = this.writeQueue.then(async () => {
      clearLegacyLocalStorageSnapshot();
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(LOCK_GUARD_LS_KEY);
        }
      } catch {
        // Ignore
      }
      if (typeof window === 'undefined' || !('indexedDB' in window)) return;
      try {
        await withDbLock(async () => {
          const db = await openDatabase();
          await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).delete(SNAPSHOT_KEY);
            tx.objectStore(STORE_NAME).delete(LOCK_GUARD_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
          db.close();
        });
        postWorkspaceBroadcast('cleared');
      } catch {
        // Ignore
      }
    });
    return this.writeQueue;
  }
}

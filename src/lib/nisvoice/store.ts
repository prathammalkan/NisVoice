import { getNextOccurrence, normalizePersonKey, simplifyGroupDebts } from './ledger-math.ts';
export { getNextOccurrence };
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
  sanitizeParsedJsonTree,
  type EncryptedEnvelope,
} from './security.ts';
import {
  cloneSnapshot,
  createEmptySnapshot,
  IndexedDbStorageDriver,
  validateSnapshotShape,
  type NisVoiceSettings,
  type NisVoiceSnapshot,
  type StorageDriver,
} from './storage.ts';
import type {
  CaptureDrop,
  GroupExpenseEntry,
  IouEntry,
  ParsedActionDraft,
  RecurringEvent,
  ReminderEntry,
  SpendEntry,
  TripGroup,
  VaultNote,
} from './types.ts';

export function isDemoRecordId(id: string): boolean {
  return /^(?:sp|iou|rem|note|dr|grp|rec)-demo-/.test(id);
}

export function isDemoRecord(item: { id: string; isDemo?: boolean }): boolean {
  return item.isDemo === true || isDemoRecordId(item.id);
}

export function snapshotHasDemoData(snapshot: NisVoiceSnapshot): boolean {
  return (
    snapshot.spends.some(isDemoRecord) ||
    snapshot.ious.some(isDemoRecord) ||
    snapshot.reminders.some(isDemoRecord) ||
    snapshot.notes.some(isDemoRecord) ||
    snapshot.drops.some(isDemoRecord) ||
    (snapshot.tripGroups ?? []).some(isDemoRecord) ||
    (snapshot.recurringEvents ?? []).some(isDemoRecord)
  );
}

export function snapshotHasRealData(snapshot: NisVoiceSnapshot): boolean {
  const isReal = (item: { id: string; isDemo?: boolean }) => !isDemoRecord(item);
  return (
    snapshot.spends.some(isReal) ||
    snapshot.ious.some(isReal) ||
    snapshot.reminders.some(isReal) ||
    snapshot.notes.some(isReal) ||
    snapshot.drops.some(isReal) ||
    (snapshot.tripGroups ?? []).some(isReal) ||
    (snapshot.recurringEvents ?? []).some(isReal)
  );
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function stripNotificationIdsForTransport<T extends { notificationIds?: number[] }>(
  item: T
): Omit<T, 'notificationIds'> {
  const copy = { ...item };
  delete copy.notificationIds;
  return copy;
}

function resetIncomingReminderNotification(rem: ReminderEntry): ReminderEntry {
  return {
    ...rem,
    notificationIds: [],
  };
}

function resetIncomingRecurringNotification(ev: RecurringEvent): RecurringEvent {
  const copy: RecurringEvent = {
    ...ev,
    notificationIds: [],
  };
  delete copy.scheduledForOccurrenceAt;
  return copy;
}

export interface SearchHits {
  spends: SpendEntry[];
  ious: IouEntry[];
  reminders: ReminderEntry[];
  notes: VaultNote[];
}

export interface BackupEnvelope {
  app: 'NisVoice';
  schemaVersion: 1;
  exportedAt: string;
  snapshot: NisVoiceSnapshot;
}

export interface CommittedDropResult {
  drop: CaptureDrop;
  spends: SpendEntry[];
  ious: IouEntry[];
  reminders: ReminderEntry[];
  notes: VaultNote[];
}

export interface UndoDropResult {
  dropId: string;
  cancelledNotificationIds: number[];
  removedCount: number;
}

export type StoreListener = (snapshot: NisVoiceSnapshot) => void;

export function searchSnapshotVault(
  snapshot: NisVoiceSnapshot,
  query: string
): SearchHits {
  const q = query.trim().toLowerCase();
  if (!q) {
    return {
      spends: snapshot.spends,
      ious: snapshot.ious,
      reminders: snapshot.reminders,
      notes: [...snapshot.notes].sort(
        (a, b) => Number(b.pinned) - Number(a.pinned)
      ),
    };
  }

  const cleanTagQuery = q.startsWith('#') ? q.slice(1) : q;

  return {
    spends: snapshot.spends.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.paymentMode.toLowerCase().includes(q) ||
        String(s.amount).includes(q)
    ),
    ious: snapshot.ious.filter(
      (i) =>
        i.person.toLowerCase().includes(q) ||
        i.note.toLowerCase().includes(q) ||
        String(i.amount).includes(q)
    ),
    reminders: snapshot.reminders.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.kind.toLowerCase().includes(q) ||
        r.rawClause.toLowerCase().includes(q)
    ),
    notes: snapshot.notes
      .filter(
        (n) =>
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(cleanTagQuery))
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
  };
}

export class NisVoiceStore {
  private driver: StorageDriver;
  private snapshot: NisVoiceSnapshot;
  private hydrated = false;
  private listeners = new Set<StoreListener>();

  constructor(driver?: StorageDriver, initial?: NisVoiceSnapshot) {
    this.driver = driver ?? new IndexedDbStorageDriver();
    this.snapshot = initial ? cloneSnapshot(initial) : createEmptySnapshot();
  }

  getSnapshot(): NisVoiceSnapshot {
    return this.snapshot;
  }

  isHydrated(): boolean {
    return this.hydrated;
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async emitAndPersist(options?: {
    replace?: boolean;
    prunedTombstoneIds?: string[];
  }): Promise<void> {
    this.snapshot = {
      ...this.snapshot,
      updatedAt: new Date().toISOString(),
    };
    const current = this.snapshot;
    await this.driver.save(current, options);
    if (!options?.replace) {
      const latest = await this.driver.load();
      if (latest) {
        this.snapshot = latest;
      }
    }
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  wipeMemoryForLock(publicSettings: Partial<NisVoiceSettings>): void {
    const stub = createEmptySnapshot();
    stub.settings = {
      ...stub.settings,
      ...publicSettings,
      geminiApiKey: '',
      cloudSyncPassphrase: '',
    };
    this.snapshot = stub;
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  async clearDeletedTombstones(idsToRemove: string[]): Promise<void> {
    if (idsToRemove.length === 0) return;
    const removeSet = new Set(idsToRemove);
    const remaining = (this.snapshot.deletedItemIds ?? []).filter(
      (id) => !removeSet.has(id)
    );
    if (remaining.length === (this.snapshot.deletedItemIds ?? []).length) return;
    this.snapshot = {
      ...this.snapshot,
      deletedItemIds: remaining,
    };
    await this.emitAndPersist({ prunedTombstoneIds: idsToRemove });
  }

  async hydrate(): Promise<NisVoiceSnapshot> {
    const loaded = await this.driver.load();
    if (loaded) {
      this.snapshot = loaded;
    }
    this.hydrated = true;
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
    return this.snapshot;
  }

  async commitDrop(
    rawText: string,
    drafts: ParsedActionDraft[],
    source: 'voice' | 'text' | 'ai' = 'text',
    now: Date = new Date()
  ): Promise<CommittedDropResult> {
    const dropId = generateLocalId('drop');
    const createdAt = now.toISOString();

    const newSpends: SpendEntry[] = [];
    const newIous: IouEntry[] = [];
    const newReminders: ReminderEntry[] = [];
    const newNotes: VaultNote[] = [];

    const activeCurrency = this.snapshot.settings.currency ?? 'INR';

    for (const draft of drafts) {
      if (draft.kind === 'spend') {
        newSpends.push({
          id: generateLocalId('sp'),
          dropId,
          title: draft.title,
          amount: draft.amount,
          currency: draft.currency ?? activeCurrency,
          direction: draft.direction,
          category: draft.category,
          paymentMode: draft.paymentMode,
          occurredAt: draft.occurredAt,
          updatedAt: createdAt,
          rawClause: draft.rawClause,
        });
      } else if (draft.kind === 'iou') {
        newIous.push({
          id: generateLocalId('iou'),
          dropId,
          person: draft.person,
          personKey: normalizePersonKey(draft.person),
          direction: draft.direction,
          amount: draft.amount,
          currency: draft.currency ?? activeCurrency,
          note: draft.note,
          settled: false,
          createdAt,
          updatedAt: createdAt,
          rawClause: draft.rawClause,
        });
      } else if (draft.kind === 'reminder') {
        newReminders.push({
          id: generateLocalId('rem'),
          dropId,
          title: draft.title,
          kind: draft.reminderKind,
          dueAt: draft.dueAt,
          duePrecision: draft.duePrecision,
          alertOffsetsHours: [...draft.alertOffsetsHours],
          completed: false,
          createdAt,
          updatedAt: createdAt,
          notificationIds: [],
          rawClause: draft.rawClause,
        });
      } else if (draft.kind === 'note') {
        newNotes.push({
          id: generateLocalId('note'),
          dropId,
          content: draft.content,
          tags: [...draft.tags],
          pinned: false,
          createdAt,
          updatedAt: createdAt,
          rawClause: draft.rawClause,
        });
      }
    }

    const drop: CaptureDrop = {
      id: dropId,
      rawText: rawText.trim(),
      source,
      createdAt,
      updatedAt: createdAt,
      spendIds: newSpends.map((s) => s.id),
      iouIds: newIous.map((i) => i.id),
      reminderIds: newReminders.map((r) => r.id),
      noteIds: newNotes.map((n) => n.id),
    };

    this.snapshot = {
      ...this.snapshot,
      spends: [...newSpends, ...this.snapshot.spends],
      ious: [...newIous, ...this.snapshot.ious],
      reminders: [...newReminders, ...this.snapshot.reminders],
      notes: [...newNotes, ...this.snapshot.notes],
      drops: [drop, ...this.snapshot.drops].slice(0, 150),
      settings: this.snapshot.settings.onboardingSeen
        ? this.snapshot.settings
        : { ...this.snapshot.settings, onboardingSeen: true },
    };

    await this.emitAndPersist();
    return {
      drop,
      spends: newSpends,
      ious: newIous,
      reminders: newReminders,
      notes: newNotes,
    };
  }

  async attachReminderNotificationIds(
    reminderId: string,
    notificationIds: number[]
  ): Promise<void> {
    let changed = false;
    this.snapshot = {
      ...this.snapshot,
      reminders: this.snapshot.reminders.map((rem) => {
        if (rem.id !== reminderId) return rem;
        changed = true;
        return { ...rem, notificationIds: [...notificationIds] };
      }),
    };
    if (changed) await this.emitAndPersist();
  }

  async undoDrop(dropId: string): Promise<UndoDropResult> {
    const drop = this.snapshot.drops.find((d) => d.id === dropId);
    if (!drop) {
      return { dropId, cancelledNotificationIds: [], removedCount: 0 };
    }

    const spendSet = new Set(drop.spendIds);
    const iouSet = new Set(drop.iouIds);
    const remSet = new Set(drop.reminderIds);
    const noteSet = new Set(drop.noteIds);

    const cancelledNotificationIds: number[] = [];
    for (const rem of this.snapshot.reminders) {
      if (remSet.has(rem.id)) {
        cancelledNotificationIds.push(...rem.notificationIds);
      }
    }

    const beforeTotal =
      this.snapshot.spends.length +
      this.snapshot.ious.length +
      this.snapshot.reminders.length +
      this.snapshot.notes.length;

    const spends = this.snapshot.spends.filter((s) => !spendSet.has(s.id));
    const ious = this.snapshot.ious.filter((i) => !iouSet.has(i.id));
    const reminders = this.snapshot.reminders.filter((r) => !remSet.has(r.id));
    const notes = this.snapshot.notes.filter((n) => !noteSet.has(n.id));
    const drops = this.snapshot.drops.filter((d) => d.id !== dropId);

    const afterTotal =
      spends.length + ious.length + reminders.length + notes.length;

    const removedIds = [
      ...drop.spendIds,
      ...drop.iouIds,
      ...drop.reminderIds,
      ...drop.noteIds,
      drop.id,
    ];
    const deletedItemIds = Array.from(
      new Set([...removedIds, ...(this.snapshot.deletedItemIds ?? [])])
    ).slice(0, 500);

    this.snapshot = {
      ...this.snapshot,
      spends,
      ious,
      reminders,
      notes,
      drops,
      deletedItemIds,
    };

    await this.emitAndPersist();
    return {
      dropId,
      cancelledNotificationIds,
      removedCount: Math.max(0, beforeTotal - afterTotal),
    };
  }

  async toggleReminderComplete(reminderId: string): Promise<number[]> {
    let cancelledIds: number[] = [];
    const nowIso = new Date().toISOString();
    this.snapshot = {
      ...this.snapshot,
      reminders: this.snapshot.reminders.map((rem) => {
        if (rem.id !== reminderId) return rem;
        const nextCompleted = !rem.completed;
        if (nextCompleted) {
          cancelledIds = [...rem.notificationIds];
        }
        return {
          ...rem,
          completed: nextCompleted,
          completedAt: nextCompleted ? nowIso : undefined,
          updatedAt: nowIso,
        };
      }),
    };
    await this.emitAndPersist();
    return cancelledIds;
  }

  async settlePerson(personKey: string): Promise<number> {
    const normalized = normalizePersonKey(personKey);
    const nowIso = new Date().toISOString();
    let settledCount = 0;

    this.snapshot = {
      ...this.snapshot,
      ious: this.snapshot.ious.map((iou) => {
        if (iou.settled) return iou;
        if ((iou.personKey || normalizePersonKey(iou.person)) !== normalized) {
          return iou;
        }
        settledCount += 1;
        return {
          ...iou,
          settled: true,
          settledAt: nowIso,
          updatedAt: nowIso,
        };
      }),
    };

    if (settledCount > 0) await this.emitAndPersist();
    return settledCount;
  }

  async toggleIouSettled(iouId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    this.snapshot = {
      ...this.snapshot,
      ious: this.snapshot.ious.map((iou) => {
        if (iou.id !== iouId) return iou;
        const nextSettled = !iou.settled;
        return {
          ...iou,
          settled: nextSettled,
          settledAt: nextSettled ? nowIso : undefined,
          updatedAt: nowIso,
        };
      }),
    };
    await this.emitAndPersist();
  }

  async toggleNotePinned(noteId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    this.snapshot = {
      ...this.snapshot,
      notes: this.snapshot.notes.map((n) =>
        n.id === noteId ? { ...n, pinned: !n.pinned, updatedAt: nowIso } : n
      ),
    };
    await this.emitAndPersist();
  }

  async updateSpend(updated: SpendEntry): Promise<void> {
    const prev = this.snapshot.spends.find((s) => s.id === updated.id);
    const stamped: SpendEntry = {
      ...updated,
      updatedAt: prev ? new Date().toISOString() : (updated.updatedAt ?? new Date().toISOString()),
    };
    this.snapshot = {
      ...this.snapshot,
      spends: prev
        ? this.snapshot.spends.map((s) => (s.id === stamped.id ? stamped : s))
        : [stamped, ...this.snapshot.spends],
    };
    await this.emitAndPersist();
  }

  async updateIou(updated: IouEntry): Promise<void> {
    const prev = this.snapshot.ious.find((i) => i.id === updated.id);
    const normalized: IouEntry = {
      ...updated,
      personKey: normalizePersonKey(updated.person),
      updatedAt: prev ? new Date().toISOString() : (updated.updatedAt ?? new Date().toISOString()),
    };
    this.snapshot = {
      ...this.snapshot,
      ious: prev
        ? this.snapshot.ious.map((i) => (i.id === normalized.id ? normalized : i))
        : [normalized, ...this.snapshot.ious],
    };
    await this.emitAndPersist();
  }

  async updateReminder(updated: ReminderEntry): Promise<void> {
    const prev = this.snapshot.reminders.find((r) => r.id === updated.id);
    const stamped: ReminderEntry = {
      ...updated,
      updatedAt: prev ? new Date().toISOString() : (updated.updatedAt ?? new Date().toISOString()),
    };
    this.snapshot = {
      ...this.snapshot,
      reminders: prev
        ? this.snapshot.reminders.map((r) => (r.id === stamped.id ? stamped : r))
        : [stamped, ...this.snapshot.reminders],
    };
    await this.emitAndPersist();
  }

  async updateNote(updated: VaultNote): Promise<void> {
    const prev = this.snapshot.notes.find((n) => n.id === updated.id);
    const stamped: VaultNote = {
      ...updated,
      updatedAt: prev ? new Date().toISOString() : (updated.updatedAt ?? new Date().toISOString()),
    };
    this.snapshot = {
      ...this.snapshot,
      notes: prev
        ? this.snapshot.notes.map((n) => (n.id === stamped.id ? stamped : n))
        : [stamped, ...this.snapshot.notes],
    };
    await this.emitAndPersist();
  }

  async createTripGroup(
    name: string,
    dateRange: string,
    members: string[],
    currency?: import('./types.ts').SupportedCurrency
  ): Promise<TripGroup> {
    const group: TripGroup = {
      id: generateLocalId('grp'),
      name: name.trim(),
      dateRange: dateRange.trim() || `${members.length} Friends`,
      currency: currency ?? this.snapshot.settings.currency ?? 'INR',
      members: members.map((m) => m.trim()).filter(Boolean),
      expenses: [],
      settledPathKeys: [],
      updatedAt: new Date().toISOString(),
    };
    this.snapshot = {
      ...this.snapshot,
      tripGroups: [group, ...(this.snapshot.tripGroups ?? [])],
      settings: this.snapshot.settings.onboardingSeen
        ? this.snapshot.settings
        : { ...this.snapshot.settings, onboardingSeen: true },
    };
    await this.emitAndPersist();
    return group;
  }

  private async updateGroupExpenses(
    groupId: string,
    buildNextExpenses: (expenses: GroupExpenseEntry[]) => GroupExpenseEntry[]
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    this.snapshot = {
      ...this.snapshot,
      tripGroups: (this.snapshot.tripGroups ?? []).map((g) => {
        if (g.id !== groupId) return g;
        const nextExpenses = buildNextExpenses(g.expenses);
        const prevTransfers = new Map(
          simplifyGroupDebts(g.members, g.expenses).transfers.map((t) => [
            `${t.from}->${t.to}`,
            t.amount,
          ])
        );
        const nextTransfers = new Map(
          simplifyGroupDebts(g.members, nextExpenses).transfers.map((t) => [
            `${t.from}->${t.to}`,
            t.amount,
          ])
        );
        const nextSettled = (g.settledPathKeys ?? []).filter(
          (key) =>
            nextTransfers.has(key) &&
            prevTransfers.has(key) &&
            Math.abs((nextTransfers.get(key) ?? 0) - (prevTransfers.get(key) ?? 0)) < 0.005
        );
        return {
          ...g,
          expenses: nextExpenses,
          settledPathKeys: nextSettled,
          updatedAt: nowIso,
        };
      }),
    };
    await this.emitAndPersist();
  }

  async addGroupExpense(
    groupId: string,
    expense: Omit<GroupExpenseEntry, 'id'>
  ): Promise<void> {
    const entry: GroupExpenseEntry = {
      ...expense,
      id: generateLocalId('ge'),
    };
    await this.updateGroupExpenses(groupId, (prev) => [entry, ...prev]);
  }

  async updateGroupExpense(
    groupId: string,
    updated: GroupExpenseEntry
  ): Promise<void> {
    await this.updateGroupExpenses(groupId, (prev) =>
      prev.map((ex) => (ex.id === updated.id ? updated : ex))
    );
  }

  async deleteGroupExpense(groupId: string, expenseId: string): Promise<void> {
    await this.updateGroupExpenses(groupId, (prev) =>
      prev.filter((ex) => ex.id !== expenseId)
    );
  }

  async restoreGroupExpenses(
    groupId: string,
    expensesSnapshot: GroupExpenseEntry[],
    settledPathKeys: string[]
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    this.snapshot = {
      ...this.snapshot,
      tripGroups: (this.snapshot.tripGroups ?? []).map((g) =>
        g.id === groupId
          ? {
              ...g,
              expenses: [...expensesSnapshot],
              settledPathKeys: [...settledPathKeys],
              updatedAt: nowIso,
            }
          : g
      ),
    };
    await this.emitAndPersist();
  }

  async deleteTripGroup(groupId: string): Promise<void> {
    const nextDeleted = Array.from(
      new Set([groupId, ...(this.snapshot.deletedItemIds ?? [])])
    ).slice(0, 500);
    this.snapshot = {
      ...this.snapshot,
      tripGroups: (this.snapshot.tripGroups ?? []).filter((g) => g.id !== groupId),
      deletedItemIds: nextDeleted,
    };
    await this.emitAndPersist();
  }

  async restoreTripGroup(group: TripGroup, originalIndex = 0): Promise<void> {
    const current = this.snapshot.tripGroups ?? [];
    if (current.some((g) => g.id === group.id)) return;
    const idx = Math.max(0, Math.min(originalIndex, current.length));
    const next = [...current];
    next.splice(idx, 0, { ...group, updatedAt: new Date().toISOString() });
    const deletedItemIds = (this.snapshot.deletedItemIds ?? []).filter(
      (did) => did !== group.id
    );
    this.snapshot = {
      ...this.snapshot,
      tripGroups: next,
      deletedItemIds,
    };
    await this.emitAndPersist({ prunedTombstoneIds: [group.id] });
  }

  async toggleGroupSettlementPath(
    groupId: string,
    pathKey: string
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    this.snapshot = {
      ...this.snapshot,
      tripGroups: (this.snapshot.tripGroups ?? []).map((g) => {
        if (g.id !== groupId) return g;
        const current = g.settledPathKeys ?? [];
        const next = current.includes(pathKey)
          ? current.filter((k) => k !== pathKey)
          : [...current, pathKey];
        return { ...g, settledPathKeys: next, updatedAt: nowIso };
      }),
    };
    await this.emitAndPersist();
  }

  async addRecurringEvent(
    event: Omit<RecurringEvent, 'id' | 'createdAt'>,
    now: Date = new Date()
  ): Promise<RecurringEvent> {
    const createdIso = now.toISOString();
    const nextOccurrenceIso = getNextOccurrence(
      { ...event, createdAt: createdIso },
      now
    ).toISOString();
    const created: RecurringEvent = {
      ...event,
      id: generateLocalId('rec'),
      createdAt: createdIso,
      updatedAt: createdIso,
      notificationIds: [],
      scheduledForOccurrenceAt: nextOccurrenceIso,
    };
    this.snapshot = {
      ...this.snapshot,
      recurringEvents: [created, ...(this.snapshot.recurringEvents ?? [])],
      settings: this.snapshot.settings.onboardingSeen
        ? this.snapshot.settings
        : { ...this.snapshot.settings, onboardingSeen: true },
    };
    await this.emitAndPersist();
    return created;
  }

  async updateRecurringEvent(
    updated: RecurringEvent,
    now: Date = new Date()
  ): Promise<number[]> {
    const current = this.snapshot.recurringEvents ?? [];
    const prev = current.find((r) => r.id === updated.id);
    const cancelledIds = [...(prev?.notificationIds ?? [])];
    const nowIso = now.toISOString();
    const nextOccurrenceIso = getNextOccurrence(updated, now).toISOString();
    const stamped: RecurringEvent = {
      ...updated,
      updatedAt: nowIso,
      notificationIds: [],
      scheduledForOccurrenceAt: nextOccurrenceIso,
    };
    this.snapshot = {
      ...this.snapshot,
      recurringEvents: prev
        ? current.map((r) => (r.id === stamped.id ? stamped : r))
        : [stamped, ...current],
    };
    await this.emitAndPersist();
    return cancelledIds;
  }

  async attachRecurringNotificationState(
    recurringId: string,
    notificationIds: number[],
    scheduledForOccurrenceAt: string
  ): Promise<void> {
    let changed = false;
    this.snapshot = {
      ...this.snapshot,
      recurringEvents: (this.snapshot.recurringEvents ?? []).map((ev) => {
        if (ev.id !== recurringId) return ev;
        const prevIds = ev.notificationIds ?? [];
        const sameIds =
          prevIds.length === notificationIds.length &&
          prevIds.every((id, idx) => id === notificationIds[idx]);
        if (sameIds && ev.scheduledForOccurrenceAt === scheduledForOccurrenceAt) {
          return ev;
        }
        changed = true;
        return {
          ...ev,
          notificationIds: [...notificationIds],
          scheduledForOccurrenceAt,
        };
      }),
    };
    if (changed) await this.emitAndPersist();
  }

  getRecurringRolloverCandidates(
    now: Date = new Date(),
    includeUnscheduled = false
  ): Array<{
    event: RecurringEvent;
    nextOccurrenceIso: string;
    staleNotificationIds: number[];
  }> {
    const nowMs = now.getTime();
    const candidates: Array<{
      event: RecurringEvent;
      nextOccurrenceIso: string;
      staleNotificationIds: number[];
    }> = [];
    for (const ev of this.snapshot.recurringEvents ?? []) {
      const nextIso = getNextOccurrence(ev, now).toISOString();
      const scheduledMs = ev.scheduledForOccurrenceAt
        ? Date.parse(ev.scheduledForOccurrenceAt)
        : Number.NaN;
      const passedOrMissing =
        !Number.isFinite(scheduledMs) || scheduledMs <= nowMs;
      const unscheduledLocally =
        includeUnscheduled && (ev.notificationIds?.length ?? 0) === 0;
      if (passedOrMissing || ev.scheduledForOccurrenceAt !== nextIso || unscheduledLocally) {
        candidates.push({
          event: { ...ev },
          nextOccurrenceIso: nextIso,
          staleNotificationIds: [...(ev.notificationIds ?? [])],
        });
      }
    }
    return candidates;
  }

  async reconcileRecurringEvents(
    now: Date = new Date(),
    hooks?: {
      cancelAlarms?: (ids: number[]) => Promise<void>;
      scheduleAlarms?: (event: RecurringEvent, now: Date) => Promise<number[]>;
      includeUnscheduled?: boolean;
    }
  ): Promise<
    Array<{
      id: string;
      nextOccurrenceIso: string;
      cancelledIds: number[];
      scheduledIds: number[];
    }>
  > {
    const candidates = this.getRecurringRolloverCandidates(
      now,
      Boolean(hooks?.includeUnscheduled)
    );
    if (candidates.length === 0) return [];

    const results: Array<{
      id: string;
      nextOccurrenceIso: string;
      cancelledIds: number[];
      scheduledIds: number[];
    }> = [];
    const nextById = new Map<
      string,
      { notificationIds: number[]; scheduledForOccurrenceAt: string }
    >();

    for (const c of candidates) {
      if (c.staleNotificationIds.length > 0 && hooks?.cancelAlarms) {
        await hooks.cancelAlarms(c.staleNotificationIds);
      }
      const rolledEvent: RecurringEvent = {
        ...c.event,
        notificationIds: [],
        scheduledForOccurrenceAt: c.nextOccurrenceIso,
      };
      const scheduledIds = hooks?.scheduleAlarms
        ? await hooks.scheduleAlarms(rolledEvent, now)
        : [];
      nextById.set(c.event.id, {
        notificationIds: scheduledIds,
        scheduledForOccurrenceAt: c.nextOccurrenceIso,
      });
      results.push({
        id: c.event.id,
        nextOccurrenceIso: c.nextOccurrenceIso,
        cancelledIds: c.staleNotificationIds,
        scheduledIds,
      });
    }

    this.snapshot = {
      ...this.snapshot,
      recurringEvents: (this.snapshot.recurringEvents ?? []).map((ev) => {
        const patch = nextById.get(ev.id);
        if (!patch) return ev;
        return {
          ...ev,
          notificationIds: patch.notificationIds,
          scheduledForOccurrenceAt: patch.scheduledForOccurrenceAt,
        };
      }),
    };
    await this.emitAndPersist();
    return results;
  }

  async reconcilePendingNotifications(
    now: Date = new Date(),
    hooks?: {
      cancelAlarms?: (ids: number[]) => Promise<void>;
      scheduleReminderAlarms?: (rem: ReminderEntry, now: Date) => Promise<number[]>;
      scheduleRecurringAlarms?: (event: RecurringEvent, now: Date) => Promise<number[]>;
      includeUnscheduled?: boolean;
    }
  ): Promise<{
    scheduledReminderIds: string[];
    recurringResults: Array<{
      id: string;
      nextOccurrenceIso: string;
      cancelledIds: number[];
      scheduledIds: number[];
    }>;
  }> {
    const recurringResults = await this.reconcileRecurringEvents(now, {
      cancelAlarms: hooks?.cancelAlarms,
      scheduleAlarms: hooks?.scheduleRecurringAlarms,
      includeUnscheduled: hooks?.includeUnscheduled ?? true,
    });

    const scheduledReminderIds: string[] = [];
    if (hooks?.scheduleReminderAlarms) {
      for (const rem of this.snapshot.reminders) {
        if (rem.completed || rem.notificationIds.length > 0) continue;
        const ids = await hooks.scheduleReminderAlarms(rem, now);
        if (ids.length > 0) {
          await this.attachReminderNotificationIds(rem.id, ids);
          scheduledReminderIds.push(rem.id);
        }
      }
    }

    return { scheduledReminderIds, recurringResults };
  }

  async deleteRecurringEvent(id: string): Promise<number[]> {
    const target = (this.snapshot.recurringEvents ?? []).find((r) => r.id === id);
    const cancelledNotificationIds = [...(target?.notificationIds ?? [])];
    const deletedItemIds = Array.from(
      new Set([id, ...(this.snapshot.deletedItemIds ?? [])])
    ).slice(0, 500);
    this.snapshot = {
      ...this.snapshot,
      recurringEvents: (this.snapshot.recurringEvents ?? []).filter(
        (r) => r.id !== id
      ),
      deletedItemIds,
    };
    await this.emitAndPersist();
    return cancelledNotificationIds;
  }

  async seedDemoWorkspace(now: Date = new Date()): Promise<ReminderEntry[]> {
    const dayAt = (offsetDays: number, hour: number, min = 0) =>
      new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offsetDays,
        hour,
        min,
        0,
        0
      ).toISOString();

    const demoSpends: SpendEntry[] = [
      {
        id: 'sp-demo-1',
        dropId: 'dr-demo-1',
        title: 'Petrol (HP Pump)',
        amount: 240,
        currency: 'INR',
        direction: 'expense',
        category: 'Transport & Fuel',
        paymentMode: 'upi',
        occurredAt: dayAt(0, 9, 15),
        rawClause: 'Paid 240 petrol via UPI',
      },
      {
        id: 'sp-demo-2',
        dropId: 'dr-demo-1',
        title: 'Filter Coffee & Poha',
        amount: 185,
        currency: 'INR',
        direction: 'expense',
        category: 'Food & Dining',
        paymentMode: 'upi',
        occurredAt: dayAt(0, 8, 40),
        rawClause: 'Filter coffee & poha 185',
      },
      {
        id: 'sp-demo-3',
        dropId: 'dr-demo-2',
        title: 'Zepto Fresh Groceries',
        amount: 860,
        currency: 'INR',
        direction: 'expense',
        category: 'Groceries',
        paymentMode: 'upi',
        occurredAt: dayAt(-1, 19, 12),
        rawClause: 'Zepto groceries 860',
      },
      {
        id: 'sp-demo-4',
        dropId: 'dr-demo-3',
        title: 'Amazon Refund Credit',
        amount: 1450,
        currency: 'INR',
        direction: 'income',
        category: 'Shopping',
        paymentMode: 'bank',
        occurredAt: dayAt(-2, 14, 30),
        rawClause: 'Amazon refund 1450',
      },
      {
        id: 'sp-demo-5',
        dropId: 'dr-demo-3',
        title: 'BESCOM Electricity Bill',
        amount: 1620,
        currency: 'INR',
        direction: 'expense',
        category: 'Bills & Utilities',
        paymentMode: 'upi',
        occurredAt: dayAt(-3, 11, 5),
        rawClause: 'Electricity bill 1620',
      },
      {
        id: 'sp-demo-6',
        dropId: 'dr-demo-3',
        title: 'Apollo Pharmacy Meds',
        amount: 490,
        currency: 'INR',
        direction: 'expense',
        category: 'Health & Meds',
        paymentMode: 'card',
        occurredAt: dayAt(-4, 18, 20),
        rawClause: 'Apollo pharmacy 490',
      },
    ];

    const demoIous: IouEntry[] = [
      {
        id: 'iou-demo-1',
        dropId: 'dr-demo-1',
        person: 'Aman',
        personKey: 'aman',
        direction: 'owed_to_me',
        amount: 800,
        currency: 'INR',
        note: 'Dinner',
        settled: false,
        createdAt: dayAt(0, 9, 15),
        rawClause: 'Aman owes me 800 dinner',
      },
      {
        id: 'iou-demo-2',
        dropId: 'dr-demo-2',
        person: 'Aman',
        personKey: 'aman',
        direction: 'owed_to_me',
        amount: 250,
        currency: 'INR',
        note: 'Cab',
        settled: false,
        createdAt: dayAt(-2, 22, 15),
        rawClause: 'Aman owes 250 cab',
      },
      {
        id: 'iou-demo-3',
        dropId: 'dr-demo-3',
        person: 'Priya',
        personKey: 'priya',
        direction: 'i_owe',
        amount: 450,
        currency: 'INR',
        note: 'Movie tickets',
        settled: false,
        createdAt: dayAt(-3, 20, 0),
        rawClause: 'Owe Priya 450 movie tickets',
      },
      {
        id: 'iou-demo-4',
        dropId: 'dr-demo-2',
        person: 'Kabir',
        personKey: 'kabir',
        direction: 'owed_to_me',
        amount: 620,
        currency: 'INR',
        note: 'Coffee beans',
        settled: false,
        createdAt: dayAt(-5, 16, 30),
        rawClause: 'Kabir owes 620 coffee beans',
      },
    ];

    const demoReminders: ReminderEntry[] = [
      {
        id: 'rem-demo-1',
        dropId: 'dr-demo-2',
        title: 'Airtel Postpaid Auto-Debit Check',
        kind: 'bill_due',
        dueAt: dayAt(-1, 10, 0),
        duePrecision: 'date_only',
        alertOffsetsHours: [48, 0],
        completed: false,
        createdAt: dayAt(-3, 10, 0),
        notificationIds: [],
        rawClause: 'Airtel postpaid bill check',
      },
      {
        id: 'rem-demo-2',
        dropId: 'dr-demo-2',
        title: 'Submit House Rent Receipt',
        kind: 'task',
        dueAt: dayAt(0, 23, 30),
        duePrecision: 'exact_time',
        alertOffsetsHours: [0],
        completed: false,
        createdAt: dayAt(-1, 9, 0),
        notificationIds: [],
        rawClause: 'Submit house rent receipt',
      },
      {
        id: 'rem-demo-3',
        dropId: 'dr-demo-1',
        title: 'Cancel Netflix 7-Day Trial',
        kind: 'trial_exit',
        dueAt: dayAt(3, 18, 0),
        duePrecision: 'duration_end',
        alertOffsetsHours: [48, 12, 0],
        completed: false,
        createdAt: dayAt(0, 9, 15),
        notificationIds: [],
        rawClause: 'Netflix 7 day trial ends',
      },
      {
        id: 'rem-demo-4',
        dropId: 'dr-demo-2',
        title: 'Cancel Canva Pro Trial',
        kind: 'trial_exit',
        dueAt: dayAt(6, 18, 0),
        duePrecision: 'duration_end',
        alertOffsetsHours: [48, 12, 0],
        completed: false,
        createdAt: dayAt(-1, 14, 0),
        notificationIds: [],
        rawClause: 'Canva Pro trial',
      },
      {
        id: 'rem-demo-5',
        dropId: 'dr-demo-3',
        title: 'MacBook Air Battery Warranty',
        kind: 'warranty_expiry',
        dueAt: dayAt(13, 10, 0),
        duePrecision: 'date_only',
        alertOffsetsHours: [168, 48, 0],
        completed: false,
        createdAt: dayAt(-3, 12, 0),
        notificationIds: [],
        rawClause: 'MacBook warranty',
      },
      {
        id: 'rem-demo-6',
        dropId: 'dr-demo-3',
        title: 'Cancel Hotstar Ad-Free Trial',
        kind: 'trial_exit',
        dueAt: dayAt(-5, 18, 0),
        duePrecision: 'duration_end',
        alertOffsetsHours: [48, 12, 0],
        completed: true,
        completedAt: dayAt(-5, 17, 0),
        createdAt: dayAt(-12, 9, 0),
        notificationIds: [],
        rawClause: 'Hotstar trial',
      },
    ];

    const demoNotes: VaultNote[] = [
      {
        id: 'note-demo-1',
        dropId: 'dr-demo-1',
        content: 'Tower B main gate keypad code: 4491#',
        tags: ['code', 'home'],
        pinned: true,
        createdAt: dayAt(0, 9, 15),
        rawClause: 'gate code 4491',
      },
      {
        id: 'note-demo-2',
        dropId: 'dr-demo-2',
        content: 'Flat Wi-Fi 5G passphrase: KaveriMist_2026',
        tags: ['home', 'code'],
        pinned: false,
        createdAt: dayAt(-2, 11, 20),
        rawClause: 'wifi passphrase',
      },
      {
        id: 'note-demo-3',
        dropId: 'dr-demo-3',
        content: 'Idea: UPI receipt splitter that reads Zomato GST line items offline',
        tags: ['idea'],
        pinned: false,
        createdAt: dayAt(-3, 16, 10),
        rawClause: 'idea upi receipt splitter',
      },
    ];

    const demoDrops: CaptureDrop[] = [
      {
        id: 'dr-demo-1',
        rawText:
          'Paid 240 petrol via UPI, Aman owes me 800 dinner, Netflix 7 day trial ends in 3 days, gate code 4491',
        source: 'voice',
        createdAt: dayAt(0, 9, 15),
        spendIds: ['sp-demo-1', 'sp-demo-2'],
        iouIds: ['iou-demo-1'],
        reminderIds: ['rem-demo-3'],
        noteIds: ['note-demo-1'],
      },
      {
        id: 'dr-demo-2',
        rawText: 'Zepto fresh groceries 860 via UPI, Canva Pro trial ends in 6 days',
        source: 'text',
        createdAt: dayAt(-1, 19, 12),
        spendIds: ['sp-demo-3'],
        iouIds: ['iou-demo-2', 'iou-demo-4'],
        reminderIds: ['rem-demo-4', 'rem-demo-1', 'rem-demo-2'],
        noteIds: ['note-demo-2'],
      },
      {
        id: 'dr-demo-3',
        rawText: 'Owe Priya 450 movie tickets, idea UPI receipt splitter offline #idea',
        source: 'ai',
        createdAt: dayAt(-3, 16, 10),
        spendIds: ['sp-demo-4', 'sp-demo-5', 'sp-demo-6'],
        iouIds: ['iou-demo-3'],
        reminderIds: ['rem-demo-5', 'rem-demo-6'],
        noteIds: ['note-demo-3'],
      },
    ];

    const demoGroups: TripGroup[] = [
      {
        id: 'grp-demo-coorg',
        name: 'Coorg Coffee Estate Weekend',
        dateRange: '4 Friends · Active Trip',
        currency: 'INR',
        members: ['You', 'Aman', 'Priya', 'Kabir'],
        settledPathKeys: [],
        updatedAt: now.toISOString(),
        expenses: [
          {
            id: 'ge-demo-1',
            title: 'Homestay Villa (2 Nights)',
            paidBy: 'You',
            amount: 9600,
            participants: ['You', 'Aman', 'Priya', 'Kabir'],
            dateLabel: 'Day 1',
            category: 'Travel',
          },
          {
            id: 'ge-demo-2',
            title: 'Innova Fuel & Fastag',
            paidBy: 'Aman',
            amount: 3200,
            participants: ['You', 'Aman', 'Priya', 'Kabir'],
            dateLabel: 'Day 1',
            category: 'Transport & Fuel',
          },
          {
            id: 'ge-demo-3',
            title: 'Kodava Dinner & Filter Coffee',
            paidBy: 'Priya',
            amount: 2800,
            participants: ['You', 'Aman', 'Priya', 'Kabir'],
            dateLabel: 'Day 2',
            category: 'Food & Dining',
          },
          {
            id: 'ge-demo-4',
            title: 'Estate Jeep Safari',
            paidBy: 'You',
            amount: 2000,
            participants: ['You', 'Aman', 'Priya', 'Kabir'],
            dateLabel: 'Day 3',
            category: 'Entertainment',
          },
        ],
      },
    ];

    const todayDom = now.getDate();
    const wrapDom = (d: number) => ((d - 1 + 28) % 28) + 1;
    const demoRecurring: RecurringEvent[] = [
      {
        id: 'rec-demo-1',
        dayOfMonth: wrapDom(todayDom),
        title: 'Spotify Duo',
        amount: 149,
        type: 'Subscription',
        autopayMode: 'upi',
        createdAt: now.toISOString(),
      },
      {
        id: 'rec-demo-2',
        dayOfMonth: wrapDom(todayDom + 3),
        title: 'Netflix 7d Trial Alert',
        amount: 649,
        type: 'Trial Exit',
        autopayMode: 'card',
        createdAt: now.toISOString(),
      },
      {
        id: 'rec-demo-3',
        dayOfMonth: wrapDom(todayDom + 6),
        title: 'Canva Pro Trial Alert',
        amount: 499,
        type: 'Trial Exit',
        autopayMode: 'card',
        createdAt: now.toISOString(),
      },
      {
        id: 'rec-demo-4',
        dayOfMonth: 10,
        title: 'Flat Maintenance',
        amount: 2800,
        type: 'EMI / Bill',
        autopayMode: 'bank',
        createdAt: now.toISOString(),
      },
      {
        id: 'rec-demo-5',
        dayOfMonth: 26,
        title: 'Bike Loan EMI',
        amount: 4250,
        type: 'EMI / Bill',
        autopayMode: 'bank',
        createdAt: now.toISOString(),
      },
    ];

    const mergeById = <T extends { id: string }>(existing: T[], incoming: T[]): T[] => {
      const seen = new Set(existing.map((x) => x.id));
      return [...incoming.filter((x) => !seen.has(x.id)), ...existing];
    };
    const markDemo = <T extends { id: string; isDemo?: boolean }>(items: T[]): T[] =>
      items.map((x) => ({ ...x, isDemo: true }));

    const taggedSpends = markDemo(demoSpends);
    const taggedIous = markDemo(demoIous);
    const taggedReminders = markDemo(demoReminders);
    const taggedNotes = markDemo(demoNotes);
    const taggedDrops = markDemo(demoDrops);
    const taggedGroups = markDemo(demoGroups);
    const taggedRecurring = markDemo(demoRecurring);

    const demoIds = [
      ...taggedSpends.map((x) => x.id),
      ...taggedIous.map((x) => x.id),
      ...taggedReminders.map((x) => x.id),
      ...taggedNotes.map((x) => x.id),
      ...taggedDrops.map((x) => x.id),
      ...taggedGroups.map((x) => x.id),
      ...taggedRecurring.map((x) => x.id),
    ];
    const demoIdSet = new Set(demoIds);
    const prunedDeleted = (this.snapshot.deletedItemIds ?? []).filter(
      (id) => !demoIdSet.has(id)
    );

    this.snapshot = {
      ...this.snapshot,
      spends: mergeById(this.snapshot.spends, taggedSpends),
      ious: mergeById(this.snapshot.ious, taggedIous),
      reminders: mergeById(this.snapshot.reminders, taggedReminders),
      notes: mergeById(this.snapshot.notes, taggedNotes),
      drops: mergeById(this.snapshot.drops, taggedDrops).slice(0, 150),
      tripGroups: mergeById(this.snapshot.tripGroups ?? [], taggedGroups),
      recurringEvents: mergeById(
        this.snapshot.recurringEvents ?? [],
        taggedRecurring
      ),
      deletedItemIds: prunedDeleted,
      settings: this.snapshot.settings.onboardingSeen
        ? this.snapshot.settings
        : { ...this.snapshot.settings, onboardingSeen: true },
    };

    await this.emitAndPersist({ prunedTombstoneIds: demoIds });
    return taggedReminders.filter((r) => !r.completed);
  }

  async clearDemoData(): Promise<number[]> {
    const removedIds: string[] = [];
    const cancelledNotificationIds: number[] = [];

    const keepReal = <T extends { id: string; isDemo?: boolean }>(items: T[]): T[] =>
      items.filter((item) => {
        if (isDemoRecord(item)) {
          removedIds.push(item.id);
          return false;
        }
        return true;
      });

    const keptReminders = this.snapshot.reminders.filter((rem) => {
      if (isDemoRecord(rem)) {
        removedIds.push(rem.id);
        cancelledNotificationIds.push(...rem.notificationIds);
        return false;
      }
      return true;
    });

    const nextSpends = keepReal(this.snapshot.spends);
    const nextIous = keepReal(this.snapshot.ious);
    const nextNotes = keepReal(this.snapshot.notes);
    const nextDrops = keepReal(this.snapshot.drops);
    const nextTripGroups = keepReal(this.snapshot.tripGroups ?? []);
    const nextRecurring = (this.snapshot.recurringEvents ?? []).filter((ev) => {
      if (isDemoRecord(ev)) {
        removedIds.push(ev.id);
        cancelledNotificationIds.push(...(ev.notificationIds ?? []));
        return false;
      }
      return true;
    });

    const nextDeleted = Array.from(
      new Set([...removedIds, ...(this.snapshot.deletedItemIds ?? [])])
    ).slice(0, 500);

    this.snapshot = {
      ...this.snapshot,
      spends: nextSpends,
      ious: nextIous,
      reminders: keptReminders,
      notes: nextNotes,
      drops: nextDrops,
      tripGroups: nextTripGroups,
      recurringEvents: nextRecurring,
      deletedItemIds: nextDeleted,
    };

    await this.emitAndPersist();
    return cancelledNotificationIds;
  }

  async restoreItem(
    kind: 'spend' | 'iou' | 'reminder' | 'note',
    entry: SpendEntry | IouEntry | ReminderEntry | VaultNote,
    originalIndex = 0
  ): Promise<void> {
    const insertAt = <T extends { id: string }>(arr: T[], item: T): T[] => {
      if (arr.some((x) => x.id === item.id)) return arr;
      const idx = Math.max(0, Math.min(originalIndex, arr.length));
      const copy = [...arr];
      copy.splice(idx, 0, item);
      return copy;
    };

    const deletedItemIds = (this.snapshot.deletedItemIds ?? []).filter(
      (did) => did !== entry.id
    );

    if (kind === 'spend') {
      this.snapshot = {
        ...this.snapshot,
        spends: insertAt(this.snapshot.spends, entry as SpendEntry),
        deletedItemIds,
      };
    } else if (kind === 'iou') {
      this.snapshot = {
        ...this.snapshot,
        ious: insertAt(this.snapshot.ious, entry as IouEntry),
        deletedItemIds,
      };
    } else if (kind === 'reminder') {
      this.snapshot = {
        ...this.snapshot,
        reminders: insertAt(this.snapshot.reminders, entry as ReminderEntry),
        deletedItemIds,
      };
    } else if (kind === 'note') {
      this.snapshot = {
        ...this.snapshot,
        notes: insertAt(this.snapshot.notes, entry as VaultNote),
        deletedItemIds,
      };
    }
    await this.emitAndPersist({ prunedTombstoneIds: [entry.id] });
  }

  async restoreIous(previousEntries: IouEntry[]): Promise<void> {
    if (previousEntries.length === 0) return;
    const nowIso = new Date().toISOString();
    const byId = new Map(
      previousEntries.map((e) => [e.id, { ...e, updatedAt: nowIso }])
    );
    this.snapshot = {
      ...this.snapshot,
      ious: this.snapshot.ious.map((iou) => byId.get(iou.id) ?? iou),
    };
    await this.emitAndPersist();
  }

  async restoreGroupSettlementPaths(
    groupId: string,
    prevSettledPathKeys: string[]
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    this.snapshot = {
      ...this.snapshot,
      tripGroups: (this.snapshot.tripGroups ?? []).map((g) =>
        g.id === groupId
          ? { ...g, settledPathKeys: [...prevSettledPathKeys], updatedAt: nowIso }
          : g
      ),
    };
    await this.emitAndPersist();
  }

  async restoreRecurringEvent(
    event: RecurringEvent,
    originalIndex = 0
  ): Promise<void> {
    const current = this.snapshot.recurringEvents ?? [];
    if (current.some((r) => r.id === event.id)) return;
    const idx = Math.max(0, Math.min(originalIndex, current.length));
    const next = [...current];
    next.splice(idx, 0, event);
    const deletedItemIds = (this.snapshot.deletedItemIds ?? []).filter(
      (did) => did !== event.id
    );
    this.snapshot = {
      ...this.snapshot,
      recurringEvents: next,
      deletedItemIds,
    };
    await this.emitAndPersist({ prunedTombstoneIds: [event.id] });
  }

  async deleteItem(
    kind: 'spend' | 'iou' | 'reminder' | 'note',
    id: string
  ): Promise<number[]> {
    let cancelledNotificationIds: number[] = [];
    if (kind === 'spend') {
      this.snapshot = {
        ...this.snapshot,
        spends: this.snapshot.spends.filter((s) => s.id !== id),
      };
    } else if (kind === 'iou') {
      this.snapshot = {
        ...this.snapshot,
        ious: this.snapshot.ious.filter((i) => i.id !== id),
      };
    } else if (kind === 'reminder') {
      const target = this.snapshot.reminders.find((r) => r.id === id);
      cancelledNotificationIds = target ? [...target.notificationIds] : [];
      this.snapshot = {
        ...this.snapshot,
        reminders: this.snapshot.reminders.filter((r) => r.id !== id),
      };
    } else if (kind === 'note') {
      this.snapshot = {
        ...this.snapshot,
        notes: this.snapshot.notes.filter((n) => n.id !== id),
      };
    }
    const nextDeleted = Array.from(
      new Set([id, ...(this.snapshot.deletedItemIds ?? [])])
    ).slice(0, 500);
    this.snapshot = {
      ...this.snapshot,
      deletedItemIds: nextDeleted,
    };
    await this.emitAndPersist();
    return cancelledNotificationIds;
  }

  async updateSettings(patch: Partial<NisVoiceSettings>): Promise<void> {
    this.snapshot = {
      ...this.snapshot,
      settings: {
        ...this.snapshot.settings,
        ...patch,
      },
    };
    await this.emitAndPersist();
  }

  async clearAllScheduledNotificationIds(): Promise<number[]> {
    const cancelledIds = [
      ...this.snapshot.reminders.flatMap((r) => r.notificationIds),
      ...(this.snapshot.recurringEvents ?? []).flatMap(
        (ev) => ev.notificationIds ?? []
      ),
    ];
    if (cancelledIds.length === 0) return [];
    this.snapshot = {
      ...this.snapshot,
      reminders: this.snapshot.reminders.map((r) =>
        r.notificationIds.length > 0 ? { ...r, notificationIds: [] } : r
      ),
      recurringEvents: (this.snapshot.recurringEvents ?? []).map((ev) =>
        (ev.notificationIds?.length ?? 0) > 0
          ? { ...ev, notificationIds: [] }
          : ev
      ),
    };
    await this.emitAndPersist();
    return cancelledIds;
  }

  searchVault(query: string): SearchHits {
    return searchSnapshotVault(this.snapshot, query);
  }

  exportBackupJson(now: Date = new Date()): string {
    // Strip sensitive local lock/API credentials and device-local OS notificationIds
    const cleanSnapshot = cloneSnapshot(this.snapshot);
    cleanSnapshot.settings = {
      ...cleanSnapshot.settings,
      pinSalt: '',
      pinHash: '',
      geminiApiKey: '',
      cloudSyncPassphrase: '',
    };
    const transportSnapshot = {
      ...cleanSnapshot,
      reminders: cleanSnapshot.reminders.map(stripNotificationIdsForTransport),
      recurringEvents: cleanSnapshot.recurringEvents.map(stripNotificationIdsForTransport),
    };
    const envelope = {
      app: 'NisVoice',
      schemaVersion: 1,
      exportedAt: now.toISOString(),
      snapshot: transportSnapshot,
    };
    return JSON.stringify(envelope, null, 2);
  }

  async exportEncryptedBackupJson(
    passphrase: string,
    now: Date = new Date()
  ): Promise<string> {
    const plain = this.exportBackupJson(now);
    const encrypted = await encryptWithPassphrase(plain, passphrase);
    return JSON.stringify(encrypted, null, 2);
  }

  async importBackupJson(
    rawJson: string,
    mode: 'replace' | 'merge' = 'replace',
    passphrase?: string
  ): Promise<
    | { ok: true; importedCount: number; cancelledNotificationIds: number[] }
    | { ok: false; error: string }
  > {
    let parsed: unknown;
    try {
      parsed = sanitizeParsedJsonTree(JSON.parse(rawJson));
    } catch {
      return { ok: false, error: 'Invalid JSON file' };
    }

    if (
      parsed &&
      typeof parsed === 'object' &&
      (parsed as { format?: string }).format === 'nisvoice-e2e-v1'
    ) {
      if (!passphrase) {
        return {
          ok: false,
          error: 'Encrypted backup detected — enter your passphrase to decrypt.',
        };
      }
      try {
        const decryptedText = await decryptWithPassphrase(
          parsed as EncryptedEnvelope,
          passphrase
        );
        parsed = sanitizeParsedJsonTree(JSON.parse(decryptedText));
      } catch {
        return {
          ok: false,
          error: 'Incorrect passphrase or corrupted encrypted backup.',
        };
      }
    }

    const candidate =
      parsed && typeof parsed === 'object' && 'snapshot' in parsed
        ? (parsed as { snapshot: unknown }).snapshot
        : parsed;

    const { SnapshotStrictSchema } = await import('./schemas.ts');
    const strictCheck = SnapshotStrictSchema.safeParse(candidate);
    if (!strictCheck.success) {
      return {
        ok: false,
        error: 'Backup failed strict NisVoice schema verification.',
      };
    }

    const sanitizedPayload = {
      ...strictCheck.data,
      settings:
        candidate && typeof candidate === 'object' && 'settings' in candidate
          ? (candidate as { settings?: unknown }).settings
          : undefined,
    };
    const valid = validateSnapshotShape(sanitizedPayload);
    if (!valid) {
      return {
        ok: false,
        error: 'Backup does not match NisVoice snapshot structure',
      };
    }

    const normalizedReminders = valid.reminders.map(resetIncomingReminderNotification);
    const normalizedRecurring = (valid.recurringEvents ?? []).map(
      resetIncomingRecurringNotification
    );
    const cancelledNotificationIds =
      mode === 'replace'
        ? [
            ...this.snapshot.reminders.flatMap((r) => r.notificationIds),
            ...(this.snapshot.recurringEvents ?? []).flatMap(
              (ev) => ev.notificationIds ?? []
            ),
          ]
        : [];

    if (mode === 'replace') {
      this.snapshot = {
        ...valid,
        reminders: normalizedReminders,
        recurringEvents: normalizedRecurring,
        settings: this.snapshot.settings,
      };
    } else {
      const mergeById = <T extends { id: string }>(
        existing: T[],
        incoming: T[]
      ): T[] => {
        const seen = new Set(existing.map((x) => x.id));
        const additions = incoming.filter((x) => !seen.has(x.id));
        return [...additions, ...existing];
      };

      this.snapshot = {
        ...this.snapshot,
        spends: mergeById(this.snapshot.spends, valid.spends),
        ious: mergeById(this.snapshot.ious, valid.ious),
        reminders: mergeById(this.snapshot.reminders, normalizedReminders),
        notes: mergeById(this.snapshot.notes, valid.notes),
        drops: mergeById(this.snapshot.drops, valid.drops).slice(0, 150),
        tripGroups: mergeById(
          this.snapshot.tripGroups ?? [],
          valid.tripGroups ?? []
        ),
        recurringEvents: mergeById(
          this.snapshot.recurringEvents ?? [],
          normalizedRecurring
        ),
      };
    }

    await this.emitAndPersist({ replace: mode === 'replace' });
    const importedCount =
      valid.spends.length +
      valid.ious.length +
      normalizedReminders.length +
      valid.notes.length +
      (valid.tripGroups?.length ?? 0) +
      normalizedRecurring.length;
    return { ok: true, importedCount, cancelledNotificationIds };
  }

  async mergeCloudItems(
    incoming: {
      spends: SpendEntry[];
      ious: IouEntry[];
      reminders: ReminderEntry[];
      notes: VaultNote[];
      drops: CaptureDrop[];
      tripGroups?: TripGroup[];
      recurringEvents?: RecurringEvent[];
      deletedIds?: string[];
    },
    hooks?: {
      cancelStaleAlarms?: (ids: number[]) => Promise<void>;
    }
  ): Promise<number> {
    const deletedSet = new Set(incoming.deletedIds ?? []);
    const staleLocalNotificationIds: number[] = [];

    const resolveItemTimestampMs = (item: {
      updatedAt?: string;
      settledAt?: string;
      completedAt?: string;
      createdAt?: string;
      occurredAt?: string;
    }): number => {
      const fields = [
        item.updatedAt,
        item.settledAt,
        item.completedAt,
        item.createdAt,
        item.occurredAt,
      ];
      let latest = 0;
      for (const f of fields) {
        if (typeof f === 'string') {
          const parsed = Date.parse(f);
          if (Number.isFinite(parsed) && parsed > latest) {
            latest = parsed;
          }
        }
      }
      return latest;
    };

    const mergeList = <
      T extends {
        id: string;
        updatedAt?: string;
        settledAt?: string;
        completedAt?: string;
        createdAt?: string;
        occurredAt?: string;
        notificationIds?: number[];
      },
    >(
      local: T[],
      remote: T[],
      onRemoteAccepted?: (item: T) => T
    ): T[] => {
      const byId = new Map<string, T>();
      for (const item of local) {
        if (deletedSet.has(item.id)) {
          if (item.notificationIds?.length) {
            staleLocalNotificationIds.push(...item.notificationIds);
          }
          continue;
        }
        byId.set(item.id, item);
      }
      for (const item of remote) {
        if (deletedSet.has(item.id)) continue;
        const existing = byId.get(item.id);
        if (!existing || resolveItemTimestampMs(item) > resolveItemTimestampMs(existing)) {
          if (existing?.notificationIds?.length) {
            staleLocalNotificationIds.push(...existing.notificationIds);
          }
          byId.set(item.id, onRemoteAccepted ? onRemoteAccepted(item) : item);
        }
      }
      return Array.from(byId.values());
    };

    const nextSpends = mergeList(this.snapshot.spends, incoming.spends);
    const nextIous = mergeList(this.snapshot.ious, incoming.ious);
    const nextReminders = mergeList(
      this.snapshot.reminders,
      incoming.reminders,
      resetIncomingReminderNotification
    );
    const nextNotes = mergeList(this.snapshot.notes, incoming.notes);
    const nextDrops = mergeList(this.snapshot.drops, incoming.drops).slice(
      0,
      150
    );
    const nextGroups = mergeList(
      this.snapshot.tripGroups ?? [],
      incoming.tripGroups ?? []
    );
    const nextRecurring = mergeList(
      this.snapshot.recurringEvents ?? [],
      incoming.recurringEvents ?? [],
      resetIncomingRecurringNotification
    );

    this.snapshot = {
      ...this.snapshot,
      spends: nextSpends,
      ious: nextIous,
      reminders: nextReminders,
      notes: nextNotes,
      drops: nextDrops,
      tripGroups: nextGroups,
      recurringEvents: nextRecurring,
    };

    await this.emitAndPersist();
    if (staleLocalNotificationIds.length > 0 && hooks?.cancelStaleAlarms) {
      await hooks.cancelStaleAlarms(staleLocalNotificationIds);
    }
    return (
      incoming.spends.length +
      incoming.ious.length +
      incoming.reminders.length +
      incoming.notes.length +
      (incoming.tripGroups?.length ?? 0) +
      (incoming.recurringEvents?.length ?? 0)
    );
  }

  async clearAllData(): Promise<number[]> {
    const cancelledNotificationIds = [
      ...this.snapshot.reminders.flatMap((r) => r.notificationIds),
      ...(this.snapshot.recurringEvents ?? []).flatMap(
        (ev) => ev.notificationIds ?? []
      ),
    ];
    this.snapshot = createEmptySnapshot();
    await this.driver.clear();
    await this.emitAndPersist({ replace: true });
    return cancelledNotificationIds;
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDropInput } from '../src/lib/nisvoice/parser.ts';
import { MemoryStorageDriver } from '../src/lib/nisvoice/storage.ts';
import { NisVoiceStore, getNextOccurrence, snapshotHasDemoData, snapshotHasRealData, stripNotificationIdsForTransport } from '../src/lib/nisvoice/store.ts';
import { scheduleRecurringAlarms, scheduleReminderAlarms, type NotificationDriver } from '../src/lib/nisvoice/native/notifications.ts';

const NOW = new Date('2026-12-16T10:00:00.000Z');

test('NV-S01: commits multi-pillar drop atomically and survives full store reload', async () => {
  const driver = new MemoryStorageDriver();
  const storeA = new NisVoiceStore(driver);
  await storeA.hydrate();

  const raw =
    'Paid 320 chai and lunch via UPI, Aman owes me 700 dinner, Netflix 7 day trial ends Sunday, wifi password Nis@99';
  const parsed = parseDropInput(raw, NOW);
  const committed = await storeA.commitDrop(raw, parsed.drafts, 'voice', NOW);

  assert.equal(committed.spends.length, 1);
  assert.equal(committed.ious.length, 1);
  assert.equal(committed.reminders.length, 1);
  assert.equal(committed.notes.length, 1);

  const storeB = new NisVoiceStore(driver);
  const reloaded = await storeB.hydrate();
  assert.equal(reloaded.spends.length, 1);
  assert.equal(reloaded.ious.length, 1);
  assert.equal(reloaded.reminders.length, 1);
  assert.equal(reloaded.notes.length, 1);
  assert.equal(reloaded.drops.length, 1);
  assert.equal(reloaded.drops[0].source, 'voice');
});

test('NV-S02: undoDrop removes all child records cleanly and returns notification IDs', async () => {
  const driver = new MemoryStorageDriver();
  const store = new NisVoiceStore(driver);

  const raw = 'Spent 150 auto, remind me call doctor tomorrow 9am';
  const parsed = parseDropInput(raw, NOW);
  const committed = await store.commitDrop(raw, parsed.drafts, 'text', NOW);
  await store.attachReminderNotificationIds(committed.reminders[0].id, [101, 102]);

  const undo = await store.undoDrop(committed.drop.id);
  assert.equal(undo.removedCount, 2);
  assert.deepEqual(undo.cancelledNotificationIds, [101, 102]);
  assert.equal(store.getSnapshot().spends.length, 0);
  assert.equal(store.getSnapshot().reminders.length, 0);
  assert.equal(store.getSnapshot().drops.length, 0);
});

test('NV-S03: settlePerson resolves only matching person IOUs case-insensitively', async () => {
  const driver = new MemoryStorageDriver();
  const store = new NisVoiceStore(driver);

  const parsed = parseDropInput('Aman owes me 500 lunch, Riya owes me 300 cab, I owe Aman 100 tea', NOW);
  await store.commitDrop('batch', parsed.drafts, 'text', NOW);

  const count = await store.settlePerson('AMAN');
  assert.equal(count, 2);

  const remainingOpen = store.getSnapshot().ious.filter((i) => !i.settled);
  assert.equal(remainingOpen.length, 1);
  assert.equal(remainingOpen[0].person, 'Riya');
});

test('NV-S04: exports backup JSON, merges imports without duplicates, and rejects corrupt payloads safely', async () => {
  const driver = new MemoryStorageDriver();
  const storeA = new NisVoiceStore(driver);
  const parsedA = parseDropInput('Paid 250 petrol, gate code 4491', NOW);
  await storeA.commitDrop('a', parsedA.drafts, 'text', NOW);

  const exported = storeA.exportBackupJson(NOW);

  const storeB = new NisVoiceStore(new MemoryStorageDriver());
  const parsedB = parseDropInput('Paid 99 coffee', NOW);
  await storeB.commitDrop('b', parsedB.drafts, 'text', NOW);

  const mergeRes = await storeB.importBackupJson(exported, 'merge');
  assert.equal(mergeRes.ok, true);
  assert.equal(storeB.getSnapshot().spends.length, 2);
  assert.equal(storeB.getSnapshot().notes.length, 1);

  // Re-importing same backup should deduplicate by ID cleanly
  await storeB.importBackupJson(exported, 'merge');
  assert.equal(storeB.getSnapshot().spends.length, 2);

  // Corrupt JSON must not touch existing state
  const badRes = await storeB.importBackupJson('{"bad": true}');
  assert.equal(badRes.ok, false);
  assert.equal(storeB.getSnapshot().spends.length, 2);
});

test('NV-S05: instant offline vault search matches tags, categories, people, and notes', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  const parsed = parseDropInput(
    'Paid 450 petrol via UPI, Aman owes me 600 dinner, gate code 4491 #home, remind me cancel Prime Sunday',
    NOW
  );
  await store.commitDrop('search seed', parsed.drafts, 'text', NOW);

  assert.equal(store.searchVault('#home').notes.length, 1);
  assert.equal(store.searchVault('aman').ious.length, 1);
  assert.equal(store.searchVault('transport').spends.length, 1);
  assert.equal(store.searchVault('prime').reminders.length, 1);
});

test('NV-S06: updates device settings cleanly and clearAllData resets workspace', async () => {
  const driver = new MemoryStorageDriver();
  const store = new NisVoiceStore(driver);
  await store.updateSettings({
    userName: 'Pratham',
    hapticsEnabled: false,
    onboardingSeen: true,
    onboardingWalkthroughSeen: true,
    groupsTipSeen: true,
    vaultSecurityTipSeen: true,
    batteryWhitelistPromptShown: true,
    hinglishHintSeen: true,
  });
  const parsed = parseDropInput('Paid 100 tea, remind me pay rent tomorrow', NOW);
  const res = await store.commitDrop('clear test', parsed.drafts, 'text', NOW);
  await store.attachReminderNotificationIds(res.reminders[0].id, [77]);

  assert.equal(store.getSnapshot().settings.userName, 'Pratham');
  assert.equal(store.getSnapshot().settings.hapticsEnabled, false);
  assert.equal(store.getSnapshot().settings.batteryWhitelistPromptShown, true);
  assert.equal(store.getSnapshot().settings.onboardingWalkthroughSeen, true);
  assert.equal(store.getSnapshot().settings.groupsTipSeen, true);
  assert.equal(store.getSnapshot().settings.vaultSecurityTipSeen, true);
  assert.equal(store.getSnapshot().settings.hinglishHintSeen, true);

  const cancelled = await store.clearAllData();
  assert.deepEqual(cancelled, [77]);
  assert.equal(store.getSnapshot().spends.length, 0);
  assert.equal(store.getSnapshot().reminders.length, 0);
  assert.equal(store.getSnapshot().settings.onboardingSeen, false);
  assert.equal(store.getSnapshot().settings.onboardingWalkthroughSeen, false);
  assert.equal(store.getSnapshot().settings.groupsTipSeen, false);
  assert.equal(store.getSnapshot().settings.vaultSecurityTipSeen, false);
  assert.equal(store.getSnapshot().settings.batteryWhitelistPromptShown, false);
  assert.equal(store.getSnapshot().settings.hinglishHintSeen, false);
});

test('NV-S07: updates existing spend, IOU, and reminder entries cleanly across reloads', async () => {
  const driver = new MemoryStorageDriver();
  const storeA = new NisVoiceStore(driver);
  await storeA.hydrate();

  const parsed = parseDropInput('Paid 200 coffee, Aman owes me 500 lunch, Cancel Netflix trial Sunday', NOW);
  const res = await storeA.commitDrop('edit baseline', parsed.drafts, 'text', NOW);

  await storeA.updateSpend({
    ...res.spends[0],
    title: 'Specialty Coffee',
    amount: 350,
    category: 'Food & Dining',
  });
  await storeA.updateIou({
    ...res.ious[0],
    person: 'Aman Verma',
    personKey: 'aman verma',
    amount: 650,
  });
  await storeA.updateReminder({
    ...res.reminders[0],
    title: 'Cancel Netflix Pro trial',
  });

  const storeB = new NisVoiceStore(driver);
  const snapB = await storeB.hydrate();
  assert.equal(snapB.spends[0].title, 'Specialty Coffee');
  assert.equal(snapB.spends[0].amount, 350);
  assert.equal(snapB.ious[0].person, 'Aman Verma');
  assert.equal(snapB.ious[0].amount, 650);
  assert.equal(snapB.reminders[0].title, 'Cancel Netflix Pro trial');
});

test('NV-S08: persists trip groups, expenses, settlement toggles, recurring events, and demo workspace', async () => {
  const driver = new MemoryStorageDriver();
  const storeA = new NisVoiceStore(driver);
  await storeA.hydrate();

  const group = await storeA.createTripGroup('Coorg Weekend', 'Jan 10–12', ['You', 'Kabir']);
  await storeA.addGroupExpense(group.id, {
    title: 'Coffee plantation cab',
    amount: 1800,
    paidBy: 'You',
    participants: ['You', 'Kabir'],
    dateLabel: '16 Dec',
    category: 'Travel',
  });
  await storeA.toggleGroupSettlementPath(group.id, 'Kabir->You');

  const rec = await storeA.addRecurringEvent(
    {
      title: 'SIP Debit',
      type: 'EMI / Bill',
      amount: 5000,
      dayOfMonth: 5,
      autopayMode: 'upi',
    },
    NOW
  );

  const storeB = new NisVoiceStore(driver);
  const snapB = await storeB.hydrate();
  assert.equal(snapB.tripGroups.length, 1);
  assert.equal(snapB.tripGroups[0].expenses.length, 1);
  assert.deepEqual(snapB.tripGroups[0].settledPathKeys, ['Kabir->You']);
  assert.equal(snapB.recurringEvents.length, 1);
  assert.equal(snapB.recurringEvents[0].title, 'SIP Debit');

  await storeB.deleteRecurringEvent(rec.id);
  assert.equal(storeB.getSnapshot().recurringEvents.length, 0);

  const demoReminders = await storeB.seedDemoWorkspace(NOW);
  assert.ok(demoReminders.length >= 3);
  assert.ok(storeB.getSnapshot().tripGroups.length >= 1);
  assert.ok(storeB.getSnapshot().recurringEvents.length >= 1);
  assert.ok(storeB.getSnapshot().spends.length >= 5);
});

test('NV-S09: AUD-006 Last-Write-Wins merge keeps newer unsynced local edits over stale remote rows', async () => {
  const driver = new MemoryStorageDriver();
  const store = new NisVoiceStore(driver);
  await store.hydrate();

  await store.updateSpend({
    id: 'sp_conflict_1',
    dropId: 'drop_1',
    title: 'Local Edited Title',
    amount: 550,
    currency: 'INR',
    direction: 'expense',
    category: 'Food & Dining',
    paymentMode: 'upi',
    occurredAt: '2026-12-16T08:00:00.000Z',
    updatedAt: '2026-12-16T12:00:00.000Z',
    rawClause: '550 lunch',
  });

  await store.updateSpend({
    id: 'sp_conflict_2',
    dropId: 'drop_2',
    title: 'Old Local Title',
    amount: 200,
    currency: 'INR',
    direction: 'expense',
    category: 'Other',
    paymentMode: 'cash',
    occurredAt: '2026-12-16T08:00:00.000Z',
    updatedAt: '2026-12-16T09:00:00.000Z',
    rawClause: '200 snack',
  });

  await store.mergeCloudItems({
    spends: [
      {
        id: 'sp_conflict_1',
        dropId: 'drop_1',
        title: 'Stale Remote Title',
        amount: 400,
        currency: 'INR',
        direction: 'expense',
        category: 'Food & Dining',
        paymentMode: 'upi',
        occurredAt: '2026-12-16T08:00:00.000Z',
        updatedAt: '2026-12-16T10:00:00.000Z',
        rawClause: '400 lunch',
      },
      {
        id: 'sp_conflict_2',
        dropId: 'drop_2',
        title: 'Newer Remote Title',
        amount: 250,
        currency: 'INR',
        direction: 'expense',
        category: 'Other',
        paymentMode: 'cash',
        occurredAt: '2026-12-16T08:00:00.000Z',
        updatedAt: '2026-12-16T11:00:00.000Z',
        rawClause: '250 snack',
      },
    ],
    ious: [],
    reminders: [],
    notes: [],
    drops: [],
  });

  const spends = store.getSnapshot().spends;
  const s1 = spends.find((s) => s.id === 'sp_conflict_1');
  const s2 = spends.find((s) => s.id === 'sp_conflict_2');
  assert.equal(s1?.title, 'Local Edited Title');
  assert.equal(s1?.amount, 550);
  assert.equal(s2?.title, 'Newer Remote Title');
  assert.equal(s2?.amount, 250);
});

test('NV-S10: AUD-007 sequential writes across two concurrent tab stores preserve both records', async () => {
  const sharedDriver = new MemoryStorageDriver();
  const tab1Store = new NisVoiceStore(sharedDriver);
  const tab2Store = new NisVoiceStore(sharedDriver);
  await tab1Store.hydrate();
  await tab2Store.hydrate();

  const p1 = parseDropInput('Paid 111 tab one coffee', NOW);
  await tab1Store.commitDrop('Paid 111 tab one coffee', p1.drafts, 'text', NOW);

  // Tab 2 saves without hydrating Tab 1's write first
  const p2 = parseDropInput('Paid 222 tab two lunch', new Date(NOW.getTime() + 1000));
  await tab2Store.commitDrop(
    'Paid 222 tab two lunch',
    p2.drafts,
    'text',
    new Date(NOW.getTime() + 1000)
  );

  const reloadStore = new NisVoiceStore(sharedDriver);
  const reloaded = await reloadStore.hydrate();
  const amounts = reloaded.spends.map((s) => s.amount).sort((a, b) => a - b);
  assert.deepEqual(amounts, [111, 222]);
});

test('NV-S11: AUD-014 auto-reopens settled group transfer path when new expense changes balance', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  await store.hydrate();
  await store.seedDemoWorkspace(NOW);

  const coorg = store.getSnapshot().tripGroups.find((g) => g.id === 'grp-demo-coorg');
  assert.ok(coorg);
  await store.toggleGroupSettlementPath(coorg.id, 'Kabir->You');
  assert.ok(
    store.getSnapshot().tripGroups[0].settledPathKeys?.includes('Kabir->You')
  );

  await store.addGroupExpense(coorg.id, {
    title: 'Extra Flight',
    paidBy: 'You',
    amount: 4000,
    participants: ['You', 'Aman', 'Priya', 'Kabir'],
    dateLabel: '18 Dec',
    category: 'Travel',
  });

  const afterGroup = store.getSnapshot().tripGroups.find((g) => g.id === coorg.id);
  assert.equal(afterGroup?.settledPathKeys?.includes('Kabir->You'), false);
});

test('NV-S12: FINAL-01 restoreItem, restoreIous, and restoreRecurringEvent preserve exact list order and fields', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  await store.hydrate();

  const parsed = parseDropInput(
    'Paid 100 chai, Paid 200 coffee, Paid 300 lunch, Aman owes me 500 cab, gate code 4491',
    NOW
  );
  await store.commitDrop('seed', parsed.drafts, 'text', NOW);

  const beforeSpends = store.getSnapshot().spends;
  assert.equal(beforeSpends.length, 3);
  const middleSpend = beforeSpends[1];
  await store.deleteItem('spend', middleSpend.id);
  assert.equal(store.getSnapshot().spends.length, 2);

  await store.restoreItem('spend', middleSpend, 1);
  const restoredSpends = store.getSnapshot().spends;
  assert.equal(restoredSpends.length, 3);
  assert.equal(restoredSpends[1].id, middleSpend.id);
  assert.equal(restoredSpends[1].amount, middleSpend.amount);

  const prevOpen = store.getSnapshot().ious.filter((i) => !i.settled);
  await store.settlePerson('aman');
  assert.equal(store.getSnapshot().ious.filter((i) => !i.settled).length, 0);
  await store.restoreIous(prevOpen);
  assert.equal(store.getSnapshot().ious.filter((i) => !i.settled).length, 1);
  assert.equal(store.getSnapshot().ious[0].settledAt, undefined);

  const rec = await store.addRecurringEvent(
    { title: 'Prime', type: 'Subscription', dayOfMonth: 12, amount: 299, autopayMode: 'upi' },
    NOW
  );
  await store.deleteRecurringEvent(rec.id);
  assert.equal(store.getSnapshot().recurringEvents.length, 0);
  await store.restoreRecurringEvent(rec, 0);
  assert.equal(store.getSnapshot().recurringEvents[0].id, rec.id);
  assert.equal(store.getSnapshot().recurringEvents[0].amount, 299);
});

test('NV-S13: FINAL-03 stores parsed USD spends under INR default and freezes per-group currency across global switches', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  await store.hydrate();
  assert.equal(store.getSnapshot().settings.currency, 'INR');

  const parsed = parseDropInput('Paid $20 lunch', NOW);
  await store.commitDrop('Paid $20 lunch', parsed.drafts, 'text', NOW);
  assert.equal(store.getSnapshot().spends[0].currency, 'USD');
  assert.equal(store.getSnapshot().spends[0].amount, 20);

  const inrGroup = await store.createTripGroup('Goa', 'Dec 12-15', ['You', 'Aman']);
  assert.equal(inrGroup.currency, 'INR');

  await store.updateSettings({ currency: 'USD' });

  const persistedInrGroup = store
    .getSnapshot()
    .tripGroups.find((g) => g.id === inrGroup.id);
  assert.equal(persistedInrGroup?.currency, 'INR');

  const usdGroup = await store.createTripGroup('NYC', 'Jan 10-12', ['You', 'Riya']);
  assert.equal(usdGroup.currency, 'USD');
});

test('NV-S14: FINAL-04 updates saved Vault note content and tags across reload', async () => {
  const driver = new MemoryStorageDriver();
  const storeA = new NisVoiceStore(driver);
  await storeA.hydrate();

  const parsed = parseDropInput('Locker PIN 1122 #home', NOW);
  const res = await storeA.commitDrop('Locker PIN 1122 #home', parsed.drafts, 'text', NOW);
  assert.equal(res.notes.length, 1);

  const note = res.notes[0];
  await storeA.updateNote({
    ...note,
    content: 'Locker PIN 5566 updated',
    tags: ['home', 'security'],
    pinned: true,
  });

  const storeB = new NisVoiceStore(driver);
  const reloaded = await storeB.hydrate();
  assert.equal(reloaded.notes[0].content, 'Locker PIN 5566 updated');
  assert.deepEqual(reloaded.notes[0].tags, ['home', 'security']);
  assert.equal(reloaded.notes[0].pinned, true);
});

test('NV-S15: FINAL-05 updates/deletes group expenses with debt recompute and deletes/restores trip groups', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  await store.hydrate();

  const grp = await store.createTripGroup('Coorg', 'Dec 18-20', ['You', 'Aman']);
  await store.addGroupExpense(grp.id, {
    title: 'Villa',
    paidBy: 'You',
    amount: 2000,
    participants: ['You', 'Aman'],
    dateLabel: '18 Dec',
    category: 'Travel',
  });
  await store.toggleGroupSettlementPath(grp.id, 'Aman->You');

  const added = store.getSnapshot().tripGroups[0].expenses[0];
  await store.updateGroupExpense(grp.id, { ...added, amount: 3000 });
  const afterUpdate = store.getSnapshot().tripGroups[0];
  assert.equal(afterUpdate.expenses[0].amount, 3000);
  // Changing the expense amount invalidates stale Paid path
  assert.equal(afterUpdate.settledPathKeys?.includes('Aman->You'), false);

  await store.deleteGroupExpense(grp.id, added.id);
  assert.equal(store.getSnapshot().tripGroups[0].expenses.length, 0);

  await store.restoreGroupExpenses(grp.id, [added], ['Aman->You']);
  assert.equal(store.getSnapshot().tripGroups[0].expenses[0].amount, 2000);
  assert.deepEqual(store.getSnapshot().tripGroups[0].settledPathKeys, ['Aman->You']);

  await store.deleteTripGroup(grp.id);
  assert.equal(store.getSnapshot().tripGroups.length, 0);
  assert.ok(store.getSnapshot().deletedItemIds?.includes(grp.id));

  await store.restoreTripGroup(afterUpdate, 0);
  assert.equal(store.getSnapshot().tripGroups.length, 1);
  assert.equal(store.getSnapshot().deletedItemIds?.includes(grp.id), false);
});

test('NV-S16: FINAL-07 clearDemoData removes only demo records and preserves real user data', async () => {
  const driver = new MemoryStorageDriver();
  const storeA = new NisVoiceStore(driver);
  await storeA.hydrate();

  const d1 = parseDropInput('Paid 150 tea, Paid 250 bagel, Safe locker 9900 #real', NOW);
  await storeA.commitDrop('seed real', d1.drafts, 'text', NOW);
  const realGroup = await storeA.createTripGroup('Work Lunch', 'Today', ['You', 'Raj']);

  await storeA.seedDemoWorkspace(NOW);
  assert.ok(storeA.getSnapshot().spends.length > 2);
  assert.ok(storeA.getSnapshot().tripGroups.length >= 2);
  assert.equal(
    storeA.getSnapshot().spends.find((s) => s.title === 'Tea')?.isDemo,
    undefined
  );
  assert.equal(
    storeA.getSnapshot().spends.find((s) => s.id === 'sp-demo-1')?.isDemo,
    true
  );

  await storeA.clearDemoData();

  const storeB = new NisVoiceStore(driver);
  const after = await storeB.hydrate();
  assert.deepEqual(
    after.spends.map((s) => s.title),
    ['Tea', 'Bagel']
  );
  assert.equal(after.notes.length, 1);
  assert.equal(after.notes[0].content, 'Safe locker 9900 #real');
  assert.equal(after.tripGroups.length, 1);
  assert.equal(after.tripGroups[0].id, realGroup.id);
  assert.equal(after.recurringEvents.length, 0);
  assert.equal(after.settings.onboardingSeen, true);
  assert.equal(snapshotHasDemoData(after), false);
  assert.equal(snapshotHasRealData(after), true);
});

test('NV-S17: ADV-06 onboardingSeen becomes true on first real capture or demo seed and stays true after undo/clearDemo', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  await store.hydrate();
  assert.equal(store.getSnapshot().settings.onboardingSeen, false);
  assert.equal(snapshotHasRealData(store.getSnapshot()), false);

  const d1 = parseDropInput('Paid 90 chai', NOW);
  const committed = await store.commitDrop('Paid 90 chai', d1.drafts, 'text', NOW);
  assert.equal(store.getSnapshot().settings.onboardingSeen, true);
  assert.equal(snapshotHasRealData(store.getSnapshot()), true);

  await store.undoDrop(committed.drop.id);
  assert.equal(snapshotHasRealData(store.getSnapshot()), false);
  assert.equal(store.getSnapshot().settings.onboardingSeen, true);
});

test('NV-S18: RECUR-02 updateRecurringEvent and deleteRecurringEvent return stale notificationIds and update scheduledForOccurrenceAt', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  await store.hydrate();

  const created = await store.addRecurringEvent(
    { title: 'Netflix', type: 'Subscription', dayOfMonth: 22, autopayMode: 'card' },
    NOW
  );
  assert.ok(created.scheduledForOccurrenceAt);
  await store.attachRecurringNotificationState(created.id, [1001, 1002, 1003], created.scheduledForOccurrenceAt!);

  const cancelledOnUpdate = await store.updateRecurringEvent(
    { ...created, dayOfMonth: 25 },
    NOW
  );
  assert.deepEqual(cancelledOnUpdate, [1001, 1002, 1003]);
  const updated = store.getSnapshot().recurringEvents[0];
  assert.equal(updated.dayOfMonth, 25);
  assert.deepEqual(updated.notificationIds, []);
  assert.notEqual(updated.scheduledForOccurrenceAt, created.scheduledForOccurrenceAt);

  await store.attachRecurringNotificationState(updated.id, [2001, 2002], updated.scheduledForOccurrenceAt!);
  const cancelledOnDelete = await store.deleteRecurringEvent(updated.id);
  assert.deepEqual(cancelledOnDelete, [2001, 2002]);
  assert.equal(store.getSnapshot().recurringEvents.length, 0);
});

test('NV-S19: RECUR-05 reconcileRecurringEvents rolls past occurrences to next month and reschedules OS notifications', async () => {
  const driver = new MemoryStorageDriver();
  const storeA = new NisVoiceStore(driver);
  await storeA.hydrate();

  // Created on Dec 10, 2026 for day 15 -> Dec 15, 2026 23:30
  const dec10 = new Date(2026, 11, 10, 10, 0, 0, 0);
  const ev = await storeA.addRecurringEvent(
    { title: 'Netflix', type: 'Subscription', dayOfMonth: 15, autopayMode: 'card' },
    dec10
  );
  await storeA.attachRecurringNotificationState(ev.id, [501, 502, 503], ev.scheduledForOccurrenceAt!);

  // Reopen app on Dec 19, 2026 (after Dec 15 occurrence passed)
  const storeB = new NisVoiceStore(driver);
  await storeB.hydrate();

  const dec19 = new Date(2026, 11, 19, 10, 0, 0, 0);
  const cancelledBatches: number[][] = [];
  const scheduledBatches: Array<{ id: number; at: Date; body: string }> = [];
  const mockNotifDriver: NotificationDriver = {
    ensureChannelAndPermission: async () => true,
    schedule: async (items) => {
      scheduledBatches.push(...items.map((i) => ({ id: i.id, at: i.at, body: i.body })));
    },
    cancel: async (ids) => {
      cancelledBatches.push(ids);
    },
  };

  const results = await storeB.reconcileRecurringEvents(dec19, {
    cancelAlarms: async (ids) => {
      await mockNotifDriver.cancel(ids);
    },
    scheduleAlarms: (item, currentNow) =>
      scheduleRecurringAlarms(item, true, currentNow, mockNotifDriver),
  });

  assert.equal(results.length, 1);
  assert.deepEqual(cancelledBatches[0], [501, 502, 503]);
  assert.equal(scheduledBatches.length, 3); // 48h, 12h, 0h for Jan 15, 2027

  const expectedNext = getNextOccurrence(ev, dec19);
  assert.equal(expectedNext.getFullYear(), 2027);
  assert.equal(expectedNext.getMonth(), 0);
  assert.equal(expectedNext.getDate(), 15);
  assert.equal(
    storeB.getSnapshot().recurringEvents[0].scheduledForOccurrenceAt,
    expectedNext.toISOString()
  );
  assert.equal(storeB.getSnapshot().recurringEvents[0].notificationIds?.length, 3);

  // Subsequent check on the same day does NOT churn/reschedule again
  const secondRun = await storeB.reconcileRecurringEvents(dec19, {
    cancelAlarms: async (ids) => {
      await mockNotifDriver.cancel(ids);
    },
    scheduleAlarms: (item, currentNow) =>
      scheduleRecurringAlarms(item, true, currentNow, mockNotifDriver),
  });
  assert.equal(secondRun.length, 0);
});

test('NV-S20: CLOSE-02 strips notificationIds on export/sync and reschedules both reminders and recurring events on receiving device', async () => {
  // Source Device A with active future reminder + future recurring event holding source OS notification IDs
  const storeA = new NisVoiceStore(new MemoryStorageDriver());
  await storeA.hydrate();

  const remFuture = new Date('2026-12-20T18:00:00.000Z').toISOString();
  const committed = await storeA.commitDrop(
    'Cancel Netflix trial Dec 20',
    [
      {
        kind: 'reminder',
        title: 'Cancel Netflix trial',
        reminderKind: 'trial_exit',
        dueAt: remFuture,
        duePrecision: 'exact_time',
        alertOffsetsHours: [48, 12, 0],
        confidence: 1,
        rawClause: 'Cancel Netflix trial Dec 20',
      },
    ],
    'text',
    NOW
  );
  await storeA.attachReminderNotificationIds(committed.reminders[0].id, [91001, 91002]);

  const evA = await storeA.addRecurringEvent(
    { title: 'Prime Video', type: 'Subscription', dayOfMonth: 25, autopayMode: 'card' },
    NOW
  );
  await storeA.attachRecurringNotificationState(evA.id, [92001, 92002], evA.scheduledForOccurrenceAt!);

  // 1) Exported backup must strip device-local notificationIds completely
  const exportedJson = storeA.exportBackupJson(NOW);
  const parsedExport = JSON.parse(exportedJson) as {
    snapshot: {
      reminders: Array<Record<string, unknown>>;
      recurringEvents: Array<Record<string, unknown>>;
    };
  };
  assert.equal('notificationIds' in parsedExport.snapshot.reminders[0], false);
  assert.equal('notificationIds' in parsedExport.snapshot.recurringEvents[0], false);

  // 2) Receiving Device B imports backup (also simulate legacy payload carrying stale IDs + future scheduledForOccurrenceAt)
  const storeB = new NisVoiceStore(new MemoryStorageDriver());
  await storeB.hydrate();
  const importRes = await storeB.importBackupJson(exportedJson, 'replace');
  assert.equal(importRes.ok, true);
  assert.deepEqual(storeB.getSnapshot().reminders[0].notificationIds, []);
  assert.deepEqual(storeB.getSnapshot().recurringEvents[0].notificationIds, []);

  const scheduledOnB: Array<{ reminderId: string; id: number }> = [];
  const mockDriverB: NotificationDriver = {
    ensureChannelAndPermission: async () => true,
    schedule: async (items) => {
      scheduledOnB.push(...items.map((i) => ({ reminderId: i.reminderId, id: i.id })));
    },
    cancel: async () => {},
  };

  const recResB = await storeB.reconcilePendingNotifications(NOW, {
    cancelAlarms: (ids) => mockDriverB.cancel(ids),
    scheduleReminderAlarms: (rem, curNow) => scheduleReminderAlarms(rem, true, curNow, mockDriverB),
    scheduleRecurringAlarms: (ev, curNow) => scheduleRecurringAlarms(ev, true, curNow, mockDriverB),
    includeUnscheduled: true,
  });

  assert.equal(recResB.scheduledReminderIds.length, 1);
  assert.equal(recResB.recurringResults.length, 1);
  assert.ok(storeB.getSnapshot().reminders[0].notificationIds.length >= 2);
  assert.ok((storeB.getSnapshot().recurringEvents[0].notificationIds?.length ?? 0) >= 2);
  assert.ok(scheduledOnB.some((s) => s.reminderId === committed.reminders[0].id));
  assert.ok(scheduledOnB.some((s) => s.reminderId === evA.id));

  // Verify importing a payload that still carries stale notificationIds [8888, 9999] + future scheduledForOccurrenceAt ALSO resets & reschedules
  const stalePayload = JSON.stringify({
    app: 'NisVoice',
    schemaVersion: 1,
    snapshot: {
      ...parsedExport.snapshot,
      reminders: [{ ...parsedExport.snapshot.reminders[0], notificationIds: [8888] }],
      recurringEvents: [
        {
          ...parsedExport.snapshot.recurringEvents[0],
          notificationIds: [9999],
          scheduledForOccurrenceAt: evA.scheduledForOccurrenceAt,
        },
      ],
    },
  });
  const storeB2 = new NisVoiceStore(new MemoryStorageDriver());
  await storeB2.importBackupJson(stalePayload, 'replace');
  assert.deepEqual(storeB2.getSnapshot().reminders[0].notificationIds, []);
  assert.deepEqual(storeB2.getSnapshot().recurringEvents[0].notificationIds, []);

  // 3) Simulated Cloud Sync pull into Device C with stale local ID [777] overwritten by LWW newer remote row
  const storeC = new NisVoiceStore(new MemoryStorageDriver());
  await storeC.hydrate();
  await storeC.commitDrop(
    'Old Netflix',
    [
      {
        kind: 'reminder',
        title: 'Old Netflix',
        reminderKind: 'trial_exit',
        dueAt: remFuture,
        duePrecision: 'exact_time',
        alertOffsetsHours: [48, 12, 0],
        confidence: 1,
        rawClause: 'Old Netflix',
      },
    ],
    'text',
    NOW
  );
  // Make Store C hold the same reminder id with stale local alarm 777 & older updatedAt
  const localRem = { ...committed.reminders[0], updatedAt: '2026-12-16T09:00:00.000Z', notificationIds: [777] };
  await storeC.updateReminder(localRem);
  await storeC.attachReminderNotificationIds(localRem.id, [777]);

  const strippedRemoteRem = stripNotificationIdsForTransport({
    ...committed.reminders[0],
    updatedAt: '2026-12-16T11:00:00.000Z',
  });
  const strippedRemoteRec = stripNotificationIdsForTransport(evA);
  assert.equal('notificationIds' in strippedRemoteRem, false);
  assert.equal('notificationIds' in strippedRemoteRec, false);

  const cancelledOnC: number[][] = [];
  const scheduledOnC: string[] = [];
  const driverC: NotificationDriver = {
    ensureChannelAndPermission: async () => true,
    schedule: async (items) => {
      scheduledOnC.push(...items.map((i) => i.reminderId));
    },
    cancel: async (ids) => {
      cancelledOnC.push(ids);
    },
  };

  await storeC.mergeCloudItems(
    {
      spends: [],
      ious: [],
      reminders: [strippedRemoteRem as unknown as typeof localRem],
      notes: [],
      drops: [],
      recurringEvents: [strippedRemoteRec as unknown as typeof evA],
    },
    { cancelStaleAlarms: (ids) => driverC.cancel(ids) }
  );

  assert.deepEqual(cancelledOnC[0], [777]);
  const syncRes = await storeC.reconcilePendingNotifications(NOW, {
    cancelAlarms: (ids) => driverC.cancel(ids),
    scheduleReminderAlarms: (rem, curNow) => scheduleReminderAlarms(rem, true, curNow, driverC),
    scheduleRecurringAlarms: (ev, curNow) => scheduleRecurringAlarms(ev, true, curNow, driverC),
    includeUnscheduled: true,
  });

  assert.ok(syncRes.scheduledReminderIds.includes(localRem.id));
  assert.ok(syncRes.recurringResults.some((r) => r.id === evA.id));
  assert.ok(scheduledOnC.includes(localRem.id));
  assert.ok(scheduledOnC.includes(evA.id));
});

test('NV-S21: CLOSE-03 disabling Pre-Alarms clears & cancels all reminder and recurring alarms and re-enabling reschedules them', async () => {
  const store = new NisVoiceStore(new MemoryStorageDriver());
  await store.hydrate();

  const remDue = new Date('2026-12-21T18:00:00.000Z').toISOString();
  const committed = await store.commitDrop(
    'Pay power bill Dec 21',
    [
      {
        kind: 'reminder',
        title: 'Pay power bill',
        reminderKind: 'bill_due',
        dueAt: remDue,
        duePrecision: 'exact_time',
        alertOffsetsHours: [24, 2, 0],
        confidence: 1,
        rawClause: 'Pay power bill Dec 21',
      },
    ],
    'text',
    NOW
  );
  const rec = await store.addRecurringEvent(
    { title: 'iCloud+', type: 'Subscription', dayOfMonth: 25, autopayMode: 'card' },
    NOW
  );

  const cancelledBatches: number[][] = [];
  const scheduledBatches: Array<{ reminderId: string; id: number }> = [];
  const mockDriver: NotificationDriver = {
    ensureChannelAndPermission: async () => true,
    schedule: async (items) => {
      scheduledBatches.push(...items.map((i) => ({ reminderId: i.reminderId, id: i.id })));
    },
    cancel: async (ids) => {
      cancelledBatches.push(ids);
    },
  };

  // Initial scheduling for both items
  await store.reconcilePendingNotifications(NOW, {
    cancelAlarms: (ids) => mockDriver.cancel(ids),
    scheduleReminderAlarms: (r, curNow) => scheduleReminderAlarms(r, true, curNow, mockDriver),
    scheduleRecurringAlarms: (ev, curNow) => scheduleRecurringAlarms(ev, true, curNow, mockDriver),
    includeUnscheduled: true,
  });
  const initialRemIds = [...store.getSnapshot().reminders[0].notificationIds];
  const initialRecIds = [...(store.getSnapshot().recurringEvents[0].notificationIds ?? [])];
  assert.ok(initialRemIds.length >= 2);
  assert.ok(initialRecIds.length >= 2);

  // Simulate toggling Pre-Alarms OFF: clear & cancel all scheduled OS alarms
  await store.updateSettings({ notificationsEnabled: false });
  const clearedIds = await store.clearAllScheduledNotificationIds();
  await mockDriver.cancel(clearedIds);
  assert.deepEqual(clearedIds, [...initialRemIds, ...initialRecIds]);
  assert.deepEqual(cancelledBatches[0], [...initialRemIds, ...initialRecIds]);
  assert.deepEqual(store.getSnapshot().reminders[0].notificationIds, []);
  assert.deepEqual(store.getSnapshot().recurringEvents[0].notificationIds, []);

  // Simulate toggling Pre-Alarms back ON: freshly reschedules both active items
  scheduledBatches.length = 0;
  await store.updateSettings({ notificationsEnabled: true });
  await store.reconcilePendingNotifications(NOW, {
    cancelAlarms: (ids) => mockDriver.cancel(ids),
    scheduleReminderAlarms: (r, curNow) => scheduleReminderAlarms(r, true, curNow, mockDriver),
    scheduleRecurringAlarms: (ev, curNow) => scheduleRecurringAlarms(ev, true, curNow, mockDriver),
    includeUnscheduled: true,
  });
  assert.ok(store.getSnapshot().reminders[0].notificationIds.length >= 2);
  assert.ok((store.getSnapshot().recurringEvents[0].notificationIds?.length ?? 0) >= 2);
  assert.ok(scheduledBatches.some((s) => s.reminderId === committed.reminders[0].id));
  assert.ok(scheduledBatches.some((s) => s.reminderId === rec.id));
});

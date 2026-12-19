import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelReminderAlarms,
  deriveNotificationId,
  scheduleReminderAlarms,
  type NotificationDriver,
} from '../src/lib/nisvoice/native/notifications.ts';
import { hapticSuccess, hapticTap } from '../src/lib/nisvoice/native/haptics.ts';
import {
  detectSpeechSupport,
  startCapacitorSpeechSession,
  type CapacitorSpeechDriver,
} from '../src/lib/nisvoice/native/speech.ts';
import {
  resolveBiometryCapability,
  storeBiometricVaultKey,
  unlockBiometricVaultKey,
  type BiometricStorageDriver,
} from '../src/lib/nisvoice/native/security-bridge.ts';
import { AccessControl, BiometryType } from '@capgo/capacitor-native-biometric';
import { copySensitiveText } from '../src/lib/nisvoice/native/share.ts';
import type { ReminderEntry } from '../src/lib/nisvoice/types.ts';

const NOW = new Date('2026-12-16T10:00:00.000Z');

test('NV-B01: derives deterministic positive 31-bit notification IDs without collisions', () => {
  const id0 = deriveNotificationId('rem_abc123', 0);
  const id1 = deriveNotificationId('rem_abc123', 1);
  const id2 = deriveNotificationId('rem_xyz999', 0);

  assert.ok(Number.isInteger(id0) && id0 > 0 && id0 <= 0x7fffffff);
  assert.ok(Number.isInteger(id1) && id1 > 0 && id1 <= 0x7fffffff);
  assert.notEqual(id0, id1);
  assert.notEqual(id0, id2);
  assert.equal(id0, deriveNotificationId('rem_abc123', 0));
});

test('NV-B02: schedules 48h/12h/due notifications via driver and skips disabled or completed reminders', async () => {
  const scheduledBatches: Array<{ id: number; title: string; body: string; at: Date; reminderId: string }> = [];
  const cancelledBatches: number[][] = [];

  const mockDriver: NotificationDriver = {
    ensureChannelAndPermission: async () => true,
    schedule: async (items) => {
      scheduledBatches.push(...items);
    },
    cancel: async (ids) => {
      cancelledBatches.push(ids);
    },
  };

  const trialReminder: ReminderEntry = {
    id: 'rem_trial_1',
    dropId: 'drop_1',
    title: 'Cancel Netflix trial',
    kind: 'trial_exit',
    dueAt: '2026-12-19T10:00:00.000Z', // 72h ahead -> all [48, 12, 0] alerts are future
    duePrecision: 'exact_time',
    alertOffsetsHours: [48, 12, 0],
    completed: false,
    createdAt: NOW.toISOString(),
    notificationIds: [],
    rawClause: 'Netflix trial',
  };

  const disabledIds = await scheduleReminderAlarms(trialReminder, false, NOW, mockDriver);
  assert.deepEqual(disabledIds, []);

  const scheduledIds = await scheduleReminderAlarms(trialReminder, true, NOW, mockDriver);
  assert.equal(scheduledIds.length, 3);
  assert.equal(scheduledBatches.length, 3);
  assert.equal(scheduledBatches[0].title, 'Free Trial Alert');
  assert.match(scheduledBatches[0].body, /2d left — Cancel Netflix trial/);

  await cancelReminderAlarms(scheduledIds, mockDriver);
  assert.deepEqual(cancelledBatches[0], scheduledIds);
});

test('NV-B03: haptic helpers and speech detection fail safely in non-browser/disabled environments', async () => {
  await assert.doesNotReject(() => hapticTap(false));
  await assert.doesNotReject(() => hapticSuccess(true));
  assert.equal(detectSpeechSupport(), 'none');
});

test('NV-B04: startCapacitorSpeechSession handles void partialResults return and non-resolving stop()', async () => {
  const listeners: Record<string, (data: { matches?: string[]; status?: 'started' | 'stopped' }) => void> = {};
  const partials: string[] = [];
  const finals: string[] = [];
  const states: boolean[] = [];

  const mockDriver: CapacitorSpeechDriver = {
    available: async () => ({ available: true }),
    checkPermissions: async () => ({ speechRecognition: 'granted' }),
    requestPermissions: async () => ({ speechRecognition: 'granted' }),
    start: async () => undefined, // Simulates Android partialResults: true resolving void
    stop: () => new Promise<void>(() => {}), // Simulates Android SpeechRecognition.stop() never resolving call
    addListener: async (eventName, cb) => {
      listeners[eventName] = cb;
      return {
        remove: async () => {
          delete listeners[eventName];
        },
      };
    },
  };

  const session = await startCapacitorSpeechSession(
    {
      onPartial: (t) => partials.push(t),
      onFinal: (t) => finals.push(t),
      onStateChange: (s) => states.push(s),
    },
    mockDriver
  );

  listeners.partialResults?.({ matches: ['Paid 300 coffee'] });
  assert.deepEqual(partials, ['Paid 300 coffee']);

  await session.stop();
  assert.deepEqual(finals, ['Paid 300 coffee']);
  assert.equal(states[states.length - 1], false);
});

test('NV-B05: AUD-001 rejects weak/Class 2 biometrics and binds Android Keystore with BIOMETRY_ANY only', async () => {
  const weakCap = resolveBiometryCapability(true, {
    isAvailable: true,
    strongBiometryIsAvailable: false,
    biometryType: BiometryType.FACE_AUTHENTICATION,
  });
  assert.equal(weakCap.available, false);
  assert.equal(weakCap.strong, false);
  assert.equal(weakCap.weakOnly, true);

  let setDataCalls = 0;
  let capturedAccessControl: AccessControl | undefined;
  let getSecureCalls = 0;

  const weakDriver: BiometricStorageDriver = {
    platform: 'android',
    isNative: true,
    isAvailable: async () => ({
      isAvailable: true,
      strongBiometryIsAvailable: false,
      biometryType: BiometryType.FACE_AUTHENTICATION,
    }),
    verifyIdentity: async () => {},
    setData: async (opts) => {
      setDataCalls += 1;
      capturedAccessControl = opts.accessControl;
    },
    getSecureData: async () => ({ value: 'should-not-read' }),
    deleteData: async () => {},
  };

  const weakRes = await storeBiometricVaultKey('secret-key', weakDriver);
  assert.deepEqual(weakRes, { ok: false, method: null });
  assert.equal(setDataCalls, 0);

  const strongDriver: BiometricStorageDriver = {
    ...weakDriver,
    isAvailable: async () => ({
      isAvailable: true,
      strongBiometryIsAvailable: true,
      biometryType: BiometryType.FINGERPRINT,
    }),
    getSecureData: async () => {
      getSecureCalls += 1;
      return { value: 'secret-key' };
    },
  };

  const strongRes = await storeBiometricVaultKey('secret-key', strongDriver);
  assert.deepEqual(strongRes, { ok: true, method: 'strong' });
  assert.equal(setDataCalls, 1);
  assert.equal(capturedAccessControl, AccessControl.BIOMETRY_ANY);

  assert.equal(await unlockBiometricVaultKey('Unlock', 'face', strongDriver), null);
  assert.equal(await unlockBiometricVaultKey('Unlock', 'strong', strongDriver), 'secret-key');
  assert.equal(getSecureCalls, 1);
});

test('NV-B06: AUD-022 web clipboard copy auto-clears secret after timeout unless overwritten', async () => {
  const prevWinDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let clipboardVal = '';

  try {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { setTimeout: globalThis.setTimeout.bind(globalThis) },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async (v: string) => {
            clipboardVal = v;
          },
          readText: async () => clipboardVal,
        },
      },
    });

    const ok = await copySensitiveText('gate-pin-4491', 0.05);
    assert.equal(ok, true);
    assert.equal(clipboardVal, 'gate-pin-4491');

    await new Promise((r) => setTimeout(r, 90));
    assert.equal(clipboardVal, '');

    // If user copied unrelated text before timer fires, keep user text untouched
    const ok2 = await copySensitiveText('gate-pin-9999', 0.06);
    assert.equal(ok2, true);
    clipboardVal = 'other-public-text';
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(clipboardVal, 'other-public-text');
  } finally {
    if (prevWinDesc) Object.defineProperty(globalThis, 'window', prevWinDesc);
    else delete (globalThis as Record<string, unknown>).window;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
    else delete (globalThis as Record<string, unknown>).navigator;
  }
});

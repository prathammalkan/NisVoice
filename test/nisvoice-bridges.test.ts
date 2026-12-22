import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelReminderAlarms,
  createBatterySettingsDriver,
  deriveNotificationId,
  openBatteryOptimizationSettings,
  scheduleRecurringAlarms,
  scheduleReminderAlarms,
  type BatterySettingsDriver,
  type NotificationDriver,
} from '../src/lib/nisvoice/native/notifications.ts';
import { hapticSuccess, hapticTap } from '../src/lib/nisvoice/native/haptics.ts';
import {
  classifySpeechError,
  detectAutoLanguageSupport,
  detectSpeechSupport,
  resolveSpeechLocale,
  startCapacitorSpeechSession,
  type CapacitorSpeechDriver,
} from '../src/lib/nisvoice/native/speech.ts';
import {
  resolveBiometryCapability,
  storeBiometricVaultKey,
  unlockBiometricVaultKey,
  verifyBiometricIdentity,
  type BiometricStorageDriver,
} from '../src/lib/nisvoice/native/security-bridge.ts';
import { AccessControl, BiometryType } from '@capgo/capacitor-native-biometric';
import { copySensitiveText } from '../src/lib/nisvoice/native/share.ts';
import type { RecurringEvent, ReminderEntry } from '../src/lib/nisvoice/types.ts';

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

test('NV-B08: HW-02 captures trailing partialResults arriving after listeningState stopped and classifies transient OS cooldowns', async () => {
  const listeners: Record<string, (data: { matches?: string[]; status?: 'started' | 'stopped' }) => void> = {};
  const partials: string[] = [];
  const finals: string[] = [];
  const states: boolean[] = [];

  const mockDriver: CapacitorSpeechDriver = {
    available: async () => ({ available: true }),
    checkPermissions: async () => ({ speechRecognition: 'granted' }),
    requestPermissions: async () => ({ speechRecognition: 'granted' }),
    start: async () => undefined,
    stop: async () => undefined,
    addListener: async (eventName, cb) => {
      listeners[eventName] = cb;
      return {
        remove: async () => {
          delete listeners[eventName];
        },
      };
    },
  };

  await startCapacitorSpeechSession(
    {
      finalGraceMs: 120,
      onPartial: (t) => partials.push(t),
      onFinal: (t) => finals.push(t),
      onStateChange: (s) => states.push(s),
    },
    mockDriver
  );

  listeners.listeningState?.({ status: 'started' });
  listeners.partialResults?.({ matches: ['Paid 240 petrol, gate code'] });
  // Android onEndOfSpeech emits stopped BEFORE final onResults arrives
  listeners.listeningState?.({ status: 'stopped' });
  assert.ok(listeners.partialResults, 'partialResults listener must stay open during grace window');
  assert.equal(states[states.length - 1], false);

  await new Promise((r) => setTimeout(r, 40));
  listeners.partialResults?.({ matches: ['Paid 240 petrol, gate code 4491'] });

  await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual(finals, ['Paid 240 petrol, gate code 4491']);
  assert.equal(partials[partials.length - 1], 'Paid 240 petrol, gate code 4491');
  assert.equal(listeners.partialResults, undefined, 'listeners must tear down after grace window expires');

  const noMatch = classifySpeechError(new Error('No match'));
  assert.equal(noMatch.isTransientCooldown, true);
  assert.equal(noMatch.message, 'Give it a second and try again.');

  const rapidRetry = classifySpeechError(new Error("Didn't understand, please try again."));
  assert.equal(rapidRetry.isTransientCooldown, true);
  assert.equal(rapidRetry.message, 'Give it a second and try again.');

  const clientSide = classifySpeechError(new Error('Client side error'));
  assert.equal(clientSide.isTransientCooldown, true);
  assert.equal(clientSide.message, 'Give it a second and try again.');

  const permDenied = classifySpeechError(new Error('Missing permission'));
  assert.equal(permDenied.isTransientCooldown, false);

  // Real-device watchdog regression: Android SpeechRecognition resolves start() upfront with
  // partialResults:true and emits NO listeningState event if onError("No match") fires after silence.
  let watchdogStopped = false;
  let watchdogError = '';
  let pollCount = 0;
  await startCapacitorSpeechSession(
    {
      finalGraceMs: 25,
      pollIntervalMs: 25,
      onStateChange: (listening) => {
        if (!listening) watchdogStopped = true;
      },
      onError: (msg) => {
        watchdogError = msg;
      },
    },
    {
      available: async () => ({ available: true }),
      checkPermissions: async () => ({ speechRecognition: 'granted' }),
      requestPermissions: async () => ({ speechRecognition: 'granted' }),
      start: async () => undefined,
      stop: async () => {},
      isListening: async () => {
        pollCount += 1;
        return { listening: pollCount < 2 };
      },
      addListener: async () => ({ remove: async () => {} }),
    }
  );
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(watchdogStopped, true);
  assert.equal(watchdogError, 'Give it a second and try again.');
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

test('NV-B07: RECUR-02 scheduleRecurringAlarms schedules 48h/12h/0h for Subscription/Trial Exit and 24h/2h/0h for EMI/Bill via shared NotificationDriver', async () => {
  const scheduled: Array<{ id: number; title: string; body: string; at: Date; reminderId: string }> = [];
  const cancelled: number[][] = [];

  const mockDriver: NotificationDriver = {
    ensureChannelAndPermission: async () => true,
    schedule: async (items) => {
      scheduled.push(...items);
    },
    cancel: async (ids) => {
      cancelled.push(ids);
    },
  };

  // NOW = 2026-12-16T10:00Z -> Dec 19 at 23:30 local (>48h ahead)
  const subEvent: RecurringEvent = {
    id: 'rec_netflix_1',
    dayOfMonth: 19,
    title: 'Netflix',
    type: 'Subscription',
    createdAt: NOW.toISOString(),
  };

  const subIds = await scheduleRecurringAlarms(subEvent, true, NOW, mockDriver);
  assert.equal(subIds.length, 3);
  assert.deepEqual(subIds, [
    deriveNotificationId('rec_netflix_1', 0),
    deriveNotificationId('rec_netflix_1', 1),
    deriveNotificationId('rec_netflix_1', 2),
  ]);
  assert.equal(scheduled[0].title, 'Free Trial Alert');
  assert.match(scheduled[0].body, /2d left — Netflix/);
  assert.match(scheduled[1].body, /12h left — Netflix/);
  assert.equal(scheduled[2].body, 'Netflix');

  // Verify 24h / 2h / 0h offsets for EMI / Bill
  const billScheduled: typeof scheduled = [];
  const billDriver: NotificationDriver = {
    ...mockDriver,
    schedule: async (items) => {
      billScheduled.push(...items);
    },
  };
  const billEvent: RecurringEvent = {
    id: 'rec_rent_1',
    dayOfMonth: 19,
    title: 'Home Rent',
    type: 'EMI / Bill',
    createdAt: NOW.toISOString(),
  };
  const billIds = await scheduleRecurringAlarms(billEvent, true, NOW, billDriver);
  assert.equal(billIds.length, 3);
  assert.equal(billScheduled[0].title, 'Bill Due Reminder');
  assert.match(billScheduled[0].body, /24h left — Home Rent/);
  assert.match(billScheduled[1].body, /2h left — Home Rent/);
  assert.equal(billScheduled[2].body, 'Home Rent');

  // Cancel path works via cancelReminderAlarms
  await cancelReminderAlarms(subIds, mockDriver);
  assert.deepEqual(cancelled[0], subIds);

  // Disabled notifications returns [] without scheduling
  const disabledIds = await scheduleRecurringAlarms(subEvent, false, NOW, mockDriver);
  assert.deepEqual(disabledIds, []);
});

test('NV-B08: LIVE-02 verifyBiometricIdentity uses Capture terminology instead of Drops', async () => {
  let capturedReason = '';
  const bioDriver: BiometricStorageDriver = {
    isNative: true,
    platform: 'android',
    isAvailable: async () => ({
      isAvailable: true,
      biometryType: BiometryType.FINGERPRINT,
      strongBiometryIsAvailable: true,
    }),
    verifyIdentity: async (opts) => {
      capturedReason = opts.reason ?? '';
    },
    getData: async () => null,
    setData: async () => {},
    deleteData: async () => {},
  };

  const ok = await verifyBiometricIdentity(undefined, bioDriver);
  assert.equal(ok, true);
  assert.match(capturedReason, /Private Captures/i);
  assert.doesNotMatch(capturedReason, /\bdrops?\b/i);
});

test('NV-B09: HW-03 openBatteryOptimizationSettings invokes Android settings intent safely and fails gracefully off Android', async () => {
  const webRes = await openBatteryOptimizationSettings({
    isAndroid: false,
    openBatterySettings: async () => ({ opened: true }),
  });
  assert.deepEqual(webRes, { opened: false });

  let calls = 0;
  const androidDriver: BatterySettingsDriver = {
    isAndroid: true,
    openBatterySettings: async () => {
      calls += 1;
      return {
        opened: true,
        action: 'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
      };
    },
  };
  const androidRes = await openBatteryOptimizationSettings(androidDriver);
  assert.equal(calls, 1);
  assert.equal(androidRes.opened, true);
  assert.equal(androidRes.action, 'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');

  const failingRes = await openBatteryOptimizationSettings({
    isAndroid: true,
    openBatterySettings: async () => {
      throw new Error('Activity unavailable');
    },
  });
  assert.deepEqual(failingRes, { opened: false });

  // Regression guard for real-device bug: Capacitor registerPlugin() returns a Proxy whose `.then`
  // throws `"<Plugin>.then()" is not implemented on android` if returned from an `async` helper.
  const strictCapacitorRegister = (<T>(pluginName: string) =>
    new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'openBatterySettings') {
            return async () => ({
              opened: true,
              action: 'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
            });
          }
          return () => Promise.reject(new Error(`"${pluginName}.${String(prop)}()" is not implemented on android`));
        },
      }
    ) as T) as typeof import('@capacitor/core').registerPlugin;

  const proxyDriver: BatterySettingsDriver = {
    ...createBatterySettingsDriver(strictCapacitorRegister),
    isAndroid: true,
  };
  const proxyRes = await openBatteryOptimizationSettings(proxyDriver);
  assert.deepEqual(proxyRes, {
    opened: true,
    action: 'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
  });
});

test('NV-B10: LANG-01 defaults speech locale to en-IN for Hinglish tolerance without overclaiming auto-detection', () => {
  const autoCap = detectAutoLanguageSupport();
  assert.equal(autoCap.supported, false);
  assert.equal(autoCap.fallbackLocale, 'en-IN');

  assert.equal(resolveSpeechLocale(undefined), 'en-IN');
  assert.equal(resolveSpeechLocale(null), 'en-IN');
  assert.equal(resolveSpeechLocale('hi-IN'), 'hi-IN');
  assert.equal(resolveSpeechLocale('en-US'), 'en-US');
});

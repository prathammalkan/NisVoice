import { computeAlertSchedule, recurringEventToReminderEntry } from '../ledger-math.ts';
import type { RecurringEvent, ReminderEntry, ReminderKind } from '../types.ts';
import { isAndroidApp, isNativeApp } from './platform.ts';

export const NISVOICE_CHANNEL_ID = 'nisvoice-alerts';

export interface NotificationDriver {
  ensureChannelAndPermission: () => Promise<boolean>;
  schedule: (
    items: Array<{
      id: number;
      title: string;
      body: string;
      at: Date;
      reminderId: string;
    }>
  ) => Promise<void>;
  cancel: (ids: number[]) => Promise<void>;
}

// Deterministic positive 31-bit integer ID safe for Android AlarmManager/iOS UNUserNotificationCenter
export function deriveNotificationId(reminderId: string, offsetIndex: number): number {
  let hash = 2166136261;
  const key = `${reminderId}:${offsetIndex}`;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Mask to 30 bits + 1000 so it is always a safe positive signed int32
  return ((hash >>> 0) & 0x3fffffff) + 1000;
}

function getHeadingForKind(kind: ReminderKind): string {
  switch (kind) {
    case 'trial_exit':
      return 'Free Trial Alert';
    case 'warranty_expiry':
      return 'Warranty & Return Alert';
    case 'bill_due':
      return 'Bill Due Reminder';
    default:
      return 'NisVoice Reminder';
  }
}

function formatOffsetLabel(triggerAt: Date, dueAtIso: string): string {
  const diffHours = Math.round((new Date(dueAtIso).getTime() - triggerAt.getTime()) / 3_600_000);
  if (diffHours >= 48) return `${Math.round(diffHours / 24)}d left — `;
  if (diffHours >= 2) return `${diffHours}h left — `;
  return '';
}

const capacitorNotificationDriver: NotificationDriver = {
  async ensureChannelAndPermission() {
    if (!isNativeApp()) return false;
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return false;
    }
    try {
      await LocalNotifications.createChannel({
        id: NISVOICE_CHANNEL_ID,
        name: 'NisVoice Reminders & Trial Alerts',
        description: 'On-device alerts for tasks, free-trial alerts, bills, and warranties',
        importance: 4,
        visibility: 0,
        vibration: true,
      });
    } catch {
      // iOS does not use createChannel
    }
    return true;
  },

  async schedule(items) {
    if (items.length === 0 || !isNativeApp()) return;
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.schedule({
      notifications: items.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        channelId: NISVOICE_CHANNEL_ID,
        schedule: { at: item.at, allowWhileIdle: true },
        extra: { reminderId: item.reminderId },
      })),
    });
  },

  async cancel(ids) {
    if (ids.length === 0 || !isNativeApp()) return;
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({
      notifications: ids.map((id) => ({ id })),
    });
  },
};

export async function scheduleReminderAlarms(
  reminder: ReminderEntry,
  enabled: boolean,
  now: Date = new Date(),
  driver: NotificationDriver = capacitorNotificationDriver
): Promise<number[]> {
  if (!enabled || reminder.completed) return [];
  const scheduleDates = computeAlertSchedule(
    reminder.dueAt,
    reminder.alertOffsetsHours,
    now,
    reminder.kind
  );
  if (scheduleDates.length === 0) return [];

  try {
    const allowed = await driver.ensureChannelAndPermission();
    if (!allowed) return [];

    const payload = scheduleDates.map((at, idx) => ({
      id: deriveNotificationId(reminder.id, idx),
      title: getHeadingForKind(reminder.kind),
      body: `${formatOffsetLabel(at, reminder.dueAt)}${reminder.title}`,
      at,
      reminderId: reminder.id,
    }));

    await driver.schedule(payload);
    return payload.map((item) => item.id);
  } catch {
    return [];
  }
}

export async function scheduleRecurringAlarms(
  event: RecurringEvent,
  enabled: boolean,
  now: Date = new Date(),
  driver: NotificationDriver = capacitorNotificationDriver
): Promise<number[]> {
  return scheduleReminderAlarms(
    recurringEventToReminderEntry(event, now),
    enabled,
    now,
    driver
  );
}

export interface BatterySettingsDriver {
  isAndroid: boolean;
  openBatterySettings: () => Promise<{ opened: boolean; action?: string }>;
}

interface BatterySettingsPluginShape {
  openBatterySettings(): Promise<{ opened?: boolean; action?: string }>;
}

let batterySettingsPlugin: BatterySettingsPluginShape | null = null;
async function invokeBatterySettingsPlugin(
  registerFn?: typeof import('@capacitor/core').registerPlugin
): Promise<{ opened?: boolean; action?: string }> {
  if (registerFn) {
    const plugin = registerFn<BatterySettingsPluginShape>('BatterySettings');
    return plugin.openBatterySettings();
  }
  if (!batterySettingsPlugin) {
    const { registerPlugin } = await import('@capacitor/core');
    batterySettingsPlugin = registerPlugin<BatterySettingsPluginShape>('BatterySettings');
  }
  return batterySettingsPlugin.openBatterySettings();
}

export function createBatterySettingsDriver(
  registerFn?: typeof import('@capacitor/core').registerPlugin
): BatterySettingsDriver {
  return {
    isAndroid: isAndroidApp(),
    async openBatterySettings() {
      const res = await invokeBatterySettingsPlugin(registerFn);
      return { opened: Boolean(res?.opened), action: res?.action };
    },
  };
}

const defaultBatterySettingsDriver = (): BatterySettingsDriver => createBatterySettingsDriver();

export async function openBatteryOptimizationSettings(
  driver: BatterySettingsDriver = defaultBatterySettingsDriver()
): Promise<{ opened: boolean; action?: string }> {
  if (!driver.isAndroid) {
    return { opened: false };
  }
  try {
    return await driver.openBatterySettings();
  } catch {
    return { opened: false };
  }
}

export async function cancelReminderAlarms(
  notificationIds: number[],
  driver: NotificationDriver = capacitorNotificationDriver
): Promise<void> {
  if (!notificationIds || notificationIds.length === 0) return;
  try {
    await driver.cancel(notificationIds);
  } catch {
    // Graceful no-op outside native permission/context
  }
}

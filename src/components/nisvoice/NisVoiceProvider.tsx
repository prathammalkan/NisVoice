"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { hapticMedium, hapticSuccess, hapticTap } from "@/lib/nisvoice/native/haptics";
import {
  cancelReminderAlarms,
  scheduleRecurringAlarms,
  scheduleReminderAlarms,
} from "@/lib/nisvoice/native/notifications";
import { isNativeApp } from "@/lib/nisvoice/native/platform";
import type { BiometryCapability } from "@/lib/nisvoice/native/security-bridge";
import {
  computeAlertSchedule,
  formatMoney,
  normalizePersonKey,
  recurringEventToReminderEntry,
} from "@/lib/nisvoice/ledger-math";
import {
  decryptSecretWithPin,
  encryptSecretWithPin,
  generateVaultMasterKey,
  hashDevicePin,
  verifyDevicePin,
} from "@/lib/nisvoice/security";
import {
  createEmptySnapshot,
  getSyncChannelName,
  getTabInstanceId,
  IndexedDbStorageDriver,
  type NisVoiceSettings,
  type NisVoiceSnapshot,
} from "@/lib/nisvoice/storage";
import { NisVoiceStore, snapshotHasDemoData } from "@/lib/nisvoice/store";
import type {
  GroupExpenseEntry,
  IouEntry,
  ParsedActionDraft,
  RecurringEvent,
  ReminderEntry,
  SpendEntry,
  TripGroup,
} from "@/lib/nisvoice/types";

export type NisVoiceTab = "capture" | "today" | "money" | "vault";
export type ThemePreference = "system" | "light" | "dark";

export interface ToastState {
  id: string;
  message: string;
  undoDropId?: string;
  undoAction?: {
    run: () => Promise<void>;
  };
}

interface NisVoiceContextValue {
  snapshot: NisVoiceSnapshot;
  hydrated: boolean;
  isLocked: boolean;
  isManualLock: boolean;
  biometricAvailable: boolean;
  biometryCapability: BiometryCapability;
  failedLockAttempts: number;
  lockCooldownUntil: number | null;
  activeTab: NisVoiceTab;
  setActiveTab: (tab: NisVoiceTab) => void;
  composerText: string;
  setComposerText: (value: string) => void;
  prefillCapture: (text: string) => void;
  toast: ToastState | null;
  dismissToast: () => void;
  triggerToastUndo: () => Promise<void>;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  saveDrop: (
    rawText: string,
    drafts: ParsedActionDraft[],
    source: "voice" | "text" | "ai"
  ) => Promise<void>;
  undoDrop: (dropId: string) => Promise<void>;
  toggleReminder: (reminderId: string) => Promise<void>;
  settlePerson: (personKey: string, personName: string) => Promise<void>;
  shareMessage: (title: string, text: string) => Promise<void>;
  copyNoteSecret: (text: string) => Promise<void>;
  togglePinNote: (noteId: string) => Promise<void>;
  deleteEntry: (
    kind: "spend" | "iou" | "reminder" | "note",
    id: string
  ) => Promise<void>;
  updateSpend: (entry: SpendEntry) => Promise<void>;
  updateIou: (entry: IouEntry) => Promise<void>;
  updateReminder: (entry: ReminderEntry) => Promise<void>;
  updateNote: (entry: import("@/lib/nisvoice/types").VaultNote) => Promise<void>;
  createTripGroup: (
    name: string,
    dateRange: string,
    members: string[]
  ) => Promise<TripGroup>;
  addGroupExpense: (
    groupId: string,
    expense: Omit<GroupExpenseEntry, "id">
  ) => Promise<void>;
  updateGroupExpense: (
    groupId: string,
    expense: GroupExpenseEntry
  ) => Promise<void>;
  deleteGroupExpense: (groupId: string, expenseId: string) => Promise<void>;
  deleteTripGroup: (groupId: string) => Promise<void>;
  toggleGroupSettlementPath: (
    groupId: string,
    pathKey: string
  ) => Promise<void>;
  addRecurringEvent: (
    event: Omit<RecurringEvent, "id" | "createdAt">
  ) => Promise<RecurringEvent>;
  updateRecurringEvent: (event: RecurringEvent) => Promise<void>;
  deleteRecurringEvent: (id: string) => Promise<void>;
  updateSettings: (
    patch: Partial<NisVoiceSettings>,
    toastMessage?: string
  ) => Promise<void>;
  setupPinLock: (pin: string, enableBiometrics: boolean) => Promise<void>;
  disablePinLock: (currentPin: string) => Promise<boolean>;
  setBiometricLock: (enabled: boolean) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  lockAppNow: () => void;
  pendingNotificationPrompt: boolean;
  confirmNotificationPermission: () => Promise<void>;
  dismissNotificationRationale: () => void;
  pendingBatteryPrompt: boolean;
  dismissBatteryWhitelistPrompt: () => Promise<void>;
  openBatteryWhitelistSettings: () => Promise<void>;
  exportBackup: (currentPin?: string) => Promise<boolean>;
  exportEncryptedBackup: (passphrase: string) => Promise<void>;
  importBackup: (
    rawJson: string,
    mode: "replace" | "merge",
    passphrase?: string
  ) => Promise<{ ok: boolean; needsPassphrase?: boolean; error?: string }>;
  syncCloudTwoWay: () => Promise<{ ok: boolean; message: string }>;
  signOutCloud: () => Promise<void>;
  deleteCloudAccount: () => Promise<{ ok: boolean; message: string }>;
  hasDemoData: boolean;
  demoBannerDismissed: boolean;
  loadSampleDay: () => Promise<void>;
  clearDemoData: () => Promise<void>;
  dismissDemoBanner: () => void;
  eraseAllData: () => Promise<void>;
}

const NisVoiceContext = createContext<NisVoiceContextValue | null>(null);

const THEME_KEY = "nisvoice_theme_pref";
const THEME_EVENT = "nisvoice-theme-change";
const LOCK_HINT_KEY = "nisvoice_lock_hint";
const NOTIF_RATIONALE_KEY = "nisvoice_notif_rationale_seen";
const MIC_RATIONALE_KEY = "nisvoice_mic_rationale_seen";

function hasSeenNotifRationale(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(NOTIF_RATIONALE_KEY) === "1";
  } catch {
    return false;
  }
}

function setNotifRationaleSeen(seen: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (seen) window.localStorage.setItem(NOTIF_RATIONALE_KEY, "1");
    else window.localStorage.removeItem(NOTIF_RATIONALE_KEY);
  } catch {
    // Ignore
  }
}

function readLockHint(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(LOCK_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function writeLockHint(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) window.localStorage.setItem(LOCK_HINT_KEY, "1");
    else window.localStorage.removeItem(LOCK_HINT_KEY);
  } catch {
    // Ignore
  }
}

function readThemeSnapshot(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const val = window.localStorage.getItem(THEME_KEY);
    if (val === "light" || val === "dark" || val === "system") return val;
  } catch {
    // Ignore
  }
  return "system";
}

function subscribeThemeSnapshot(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener("storage", handler);
  window.addEventListener(THEME_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(THEME_EVENT, handler);
  };
}

function scrollMainToTop(): void {
  if (typeof document !== "undefined") {
    document.querySelector("main")?.scrollTo({ top: 0, left: 0 });
  }
  if (typeof window !== "undefined") {
    window.scrollTo(0, 0);
  }
}

export function NisVoiceProvider({ children }: { children: React.ReactNode }) {
  const [driver] = useState(() => new IndexedDbStorageDriver());
  const [store] = useState(
    () => new NisVoiceStore(driver, createEmptySnapshot())
  );

  const [snapshot, setSnapshot] = useState<NisVoiceSnapshot>(() =>
    store.getSnapshot()
  );
  const [hydrated, setHydrated] = useState(false);
  const [isLocked, setIsLocked] = useState<boolean>(() => readLockHint());
  const [isManualLock, setIsManualLock] = useState(false);
  const [biometryCapability, setBiometryCapability] = useState<BiometryCapability>({
    available: false,
    strong: false,
    weakOnly: false,
    faceSupported: false,
    fingerprintSupported: false,
    biometryType: "none",
    label: "Biometric",
  });
  const biometricAvailable = biometryCapability.available && biometryCapability.strong;
  const [failedLockAttempts, setFailedLockAttempts] = useState(0);
  const backgroundedAtRef = useRef<number | null>(null);
  const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lockCooldownUntil, setLockCooldownUntil] = useState<number | null>(null);
  const [activeTab, setActiveTabState] = useState<NisVoiceTab>("capture");
  const [composerText, setComposerText] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingNotificationPrompt, setPendingNotificationPrompt] = useState(false);
  const [pendingBatteryPrompt, setPendingBatteryPrompt] = useState(false);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState(false);
  const themePreference = useSyncExternalStore(
    subscribeThemeSnapshot,
    readThemeSnapshot,
    () => "system" as const
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (
      message: string,
      undoTarget?: string | { run: () => Promise<void> }
    ) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      const undoDropId = typeof undoTarget === "string" ? undoTarget : undefined;
      const undoAction = typeof undoTarget === "object" ? undoTarget : undefined;
      setToast({ id: String(Date.now()), message, undoDropId, undoAction });
      toastTimerRef.current = setTimeout(
        () => {
          setToast(null);
        },
        undoDropId || undoAction ? 5000 : 2000
      );
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const scheduleReminderWithRationale = useCallback(
    async (rem: ReminderEntry, enabledOverride?: boolean) => {
      const enabled =
        enabledOverride ?? store.getSnapshot().settings.notificationsEnabled;
      if (!enabled || rem.completed) return;
      if (!hasSeenNotifRationale()) {
        if (
          computeAlertSchedule(
            rem.dueAt,
            rem.alertOffsetsHours,
            new Date(),
            rem.kind
          ).length > 0
        ) {
          setPendingNotificationPrompt(true);
        }
        return;
      }
      const ids = await scheduleReminderAlarms(rem, enabled);
      if (ids.length > 0) {
        await store.attachReminderNotificationIds(rem.id, ids);
      }
    },
    [store]
  );

  const scheduleRecurringWithRationale = useCallback(
    async (ev: RecurringEvent, enabledOverride?: boolean, now: Date = new Date()) => {
      const enabled =
        enabledOverride ?? store.getSnapshot().settings.notificationsEnabled;
      if (!enabled) return;
      const asReminder = recurringEventToReminderEntry(ev, now);
      if (!hasSeenNotifRationale()) {
        if (
          computeAlertSchedule(
            asReminder.dueAt,
            asReminder.alertOffsetsHours,
            now,
            asReminder.kind
          ).length > 0
        ) {
          setPendingNotificationPrompt(true);
        }
        return;
      }
      const ids = await scheduleRecurringAlarms(ev, enabled, now);
      await store.attachRecurringNotificationState(ev.id, ids, asReminder.dueAt);
    },
    [store]
  );

  const reconcileRecurringAlarms = useCallback(
    async (
      now: Date = new Date(),
      options?: { includeUnscheduled?: boolean; schedulePendingReminders?: boolean }
    ) => {
      const enabled = store.getSnapshot().settings.notificationsEnabled;
      let needsRationale = false;

      const scheduleRec = async (ev: RecurringEvent, currentNow: Date) => {
        if (!enabled) return [];
        const asReminder = recurringEventToReminderEntry(ev, currentNow);
        if (!hasSeenNotifRationale()) {
          if (
            computeAlertSchedule(
              asReminder.dueAt,
              asReminder.alertOffsetsHours,
              currentNow,
              asReminder.kind
            ).length > 0
          ) {
            needsRationale = true;
          }
          return [];
        }
        return scheduleRecurringAlarms(ev, true, currentNow);
      };

      const scheduleRem = async (rem: ReminderEntry, currentNow: Date) => {
        if (!enabled || rem.completed) return [];
        if (!hasSeenNotifRationale()) {
          if (
            computeAlertSchedule(
              rem.dueAt,
              rem.alertOffsetsHours,
              currentNow,
              rem.kind
            ).length > 0
          ) {
            needsRationale = true;
          }
          return [];
        }
        return scheduleReminderAlarms(rem, true, currentNow);
      };

      if (options?.schedulePendingReminders) {
        await store.reconcilePendingNotifications(now, {
          cancelAlarms: (ids) => cancelReminderAlarms(ids),
          scheduleReminderAlarms: scheduleRem,
          scheduleRecurringAlarms: scheduleRec,
          includeUnscheduled: options?.includeUnscheduled ?? true,
        });
      } else {
        await store.reconcileRecurringEvents(now, {
          cancelAlarms: (ids) => cancelReminderAlarms(ids),
          scheduleAlarms: scheduleRec,
          includeUnscheduled: options?.includeUnscheduled,
        });
      }

      if (needsRationale) {
        setPendingNotificationPrompt(true);
      }
    },
    [store]
  );

  const maybeShowBatteryPrompt = useCallback(() => {
    const cur = store.getSnapshot().settings;
    if (
      hasSeenNotifRationale() &&
      cur.notificationsEnabled &&
      !cur.batteryWhitelistPromptShown
    ) {
      setPendingBatteryPrompt(true);
    }
  }, [store]);

  const confirmNotificationPermission = useCallback(async () => {
    setNotifRationaleSeen(true);
    setPendingNotificationPrompt(false);
    const snap = store.getSnapshot();
    if (!snap.settings.notificationsEnabled) return;
    await reconcileRecurringAlarms(new Date(), {
      includeUnscheduled: true,
      schedulePendingReminders: true,
    });
    void hapticSuccess(snap.settings.hapticsEnabled);
    showToast("Alert reminders enabled");
    maybeShowBatteryPrompt();
  }, [maybeShowBatteryPrompt, reconcileRecurringAlarms, showToast, store]);

  const dismissNotificationRationale = useCallback(() => {
    setNotifRationaleSeen(true);
    setPendingNotificationPrompt(false);
  }, []);

  const dismissBatteryWhitelistPrompt = useCallback(async () => {
    setPendingBatteryPrompt(false);
    if (!store.getSnapshot().settings.batteryWhitelistPromptShown) {
      await store.updateSettings({ batteryWhitelistPromptShown: true });
    }
  }, [store]);

  const openBatteryWhitelistSettings = useCallback(async () => {
    setPendingBatteryPrompt(false);
    if (!store.getSnapshot().settings.batteryWhitelistPromptShown) {
      await store.updateSettings({ batteryWhitelistPromptShown: true });
    }
    const { openBatteryOptimizationSettings } = await import(
      "@/lib/nisvoice/native/notifications"
    );
    const res = await openBatteryOptimizationSettings();
    if (!res.opened) {
      showToast(
        "Open phone Settings -> Apps -> NisVoice -> Battery -> Allow background usage"
      );
    }
  }, [showToast, store]);

  // Hydrate on-device IndexedDB + lock guard state + biometric hardware capability
  useEffect(() => {
    const unsubscribe = store.subscribe((next) => {
      setSnapshot(next);
    });

    Promise.all([driver.peekSealedState(), driver.loadLockGuard(), store.hydrate()])
      .then(([sealed, guard, loaded]) => {
        setFailedLockAttempts(guard.failedAttempts);
        setLockCooldownUntil(guard.cooldownUntil);
        setHydrated(true);
        const lockActive = Boolean(
          sealed || (loaded.settings.lockEnabled && loaded.settings.pinHash)
        );
        writeLockHint(lockActive);
        setIsLocked(lockActive);
        if (!lockActive) {
          void reconcileRecurringAlarms();
        }
        const sec = sealed ? sealed.publicSettings : loaded.settings;
        if (isNativeApp()) {
          void import("@/lib/nisvoice/native/security-bridge")
            .then(({ syncPrivacyScreen }) => syncPrivacyScreen(sec.privacyScreenEnabled))
            .catch(() => {});
        }
      })
      .catch(() => {
        setHydrated(true);
        setIsLocked(false);
      });

    if (isNativeApp()) {
      void import("@/lib/nisvoice/native/security-bridge")
        .then(({ checkBiometricAvailable }) => checkBiometricAvailable())
        .then((res) => {
          setBiometryCapability(res);
        })
        .catch(() => {});
    }

    if (
      !isNativeApp() &&
      typeof window !== "undefined" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    let broadcastChannel: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
      try {
        broadcastChannel = new BroadcastChannel(getSyncChannelName());
        broadcastChannel.onmessage = (event: MessageEvent) => {
          const msg = event.data as { senderId?: string; type?: string } | null;
          if (!msg || msg.senderId === getTabInstanceId()) return;
          void (async () => {
            if (msg.type === "cleared") {
              driver.setSealContext(null);
              await store.hydrate();
              setIsLocked(false);
              return;
            }
            const sealed = await driver.peekSealedState();
            if (sealed && !driver.getSealContext()) {
              store.wipeMemoryForLock(sealed.publicSettings);
              writeLockHint(true);
              setIsLocked(true);
              return;
            }
            await store.hydrate();
          })();
        };
      } catch {
        broadcastChannel = null;
      }
    }

    return () => {
      unsubscribe();
      broadcastChannel?.close();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [driver, reconcileRecurringAlarms, store]);

  // Listen for mobile OAuth PKCE deep link redirect (nisvoice://auth-callback?code=...)
  useEffect(() => {
    if (!isNativeApp()) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void import("@/lib/nisvoice/sync/supabase-sync").then(
      ({ attachNativeOAuthCallbackListener }) => {
        if (!active) return;
        cleanup = attachNativeOAuthCallbackListener((email) => {
          if (email) {
            showToast(`Signed in as ${email}`);
          }
        });
      }
    );
    return () => {
      active = false;
      cleanup?.();
    };
  }, [showToast]);

  // Re-lock cleanly & wipe decrypted memory on background using autoLockGraceSeconds
  useEffect(() => {
    const clearGraceTimer = () => {
      if (graceTimerRef.current) {
        clearTimeout(graceTimerRef.current);
        graceTimerRef.current = null;
      }
    };

    const engageBackgroundLock = () => {
      clearGraceTimer();
      backgroundedAtRef.current = null;
      const s = store.getSnapshot().settings;
      if (s.lockEnabled && s.pinHash) {
        driver.setSealContext(null);
        store.wipeMemoryForLock(s);
        setIsManualLock(false);
        setIsLocked(true);
      }
    };

    const handleBackgrounded = () => {
      const s = store.getSnapshot().settings;
      if (!s.lockEnabled || !s.pinHash) return;
      const graceMs = (s.autoLockGraceSeconds ?? 0) * 1000;
      backgroundedAtRef.current = Date.now();
      clearGraceTimer();
      if (graceMs <= 0) {
        engageBackgroundLock();
      } else {
        graceTimerRef.current = setTimeout(engageBackgroundLock, graceMs);
      }
    };

    const handleForegrounded = () => {
      clearGraceTimer();
      if (isNativeApp()) {
        void import("@/lib/nisvoice/native/security-bridge")
          .then(({ checkBiometricAvailable }) => checkBiometricAvailable())
          .then(setBiometryCapability)
          .catch(() => {});
      }
      const bgAt = backgroundedAtRef.current;
      backgroundedAtRef.current = null;
      const s = store.getSnapshot().settings;
      if (bgAt !== null && s.lockEnabled && s.pinHash) {
        const graceMs = (s.autoLockGraceSeconds ?? 0) * 1000;
        if (Date.now() - bgAt >= graceMs) {
          engageBackgroundLock();
          return;
        }
      }
      if (!s.lockEnabled || !s.pinHash || driver.getSealContext()) {
        void reconcileRecurringAlarms();
      }
    };

    if (isNativeApp()) {
      let disposed = false;
      let removeHandle: (() => Promise<void>) | null = null;
      void import("@capacitor/app")
        .then(({ App }) =>
          App.addListener("appStateChange", ({ isActive }) => {
            if (!isActive) handleBackgrounded();
            else handleForegrounded();
          })
        )
        .then((handle) => {
          if (disposed) {
            void handle.remove().catch(() => {});
          } else {
            removeHandle = () => handle.remove();
          }
        })
        .catch(() => {});
      return () => {
        disposed = true;
        clearGraceTimer();
        void removeHandle?.().catch(() => {});
      };
    }

    if (typeof document === "undefined") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        handleBackgrounded();
      } else if (document.visibilityState === "visible") {
        handleForegrounded();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearGraceTimer();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [driver, reconcileRecurringAlarms, store]);

  // Keep PrivacyScreen synchronized with setting
  useEffect(() => {
    if (!hydrated || !isNativeApp()) return;
    void import("@/lib/nisvoice/native/security-bridge")
      .then(({ syncPrivacyScreen }) => syncPrivacyScreen(snapshot.settings.privacyScreenEnabled))
      .catch(() => {});
  }, [hydrated, snapshot.settings.privacyScreenEnabled]);

  // Theme & Capacitor StatusBar sync
  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      const isDark =
        themePreference === "dark" ||
        (themePreference === "system" && media.matches);
      document.documentElement.classList.toggle("dark", isDark);
      if (isNativeApp()) {
        void import("@/lib/nisvoice/native/runtime")
          .then(({ syncNativeChrome }) => syncNativeChrome(isDark))
          .catch(() => {});
      }
    };

    applyTheme();
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [themePreference]);

  // Native SplashScreen + Android Back Button
  useEffect(() => {
    if (!isNativeApp()) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void import("@/lib/nisvoice/native/runtime")
      .then(({ initNativeLifecycle }) =>
        initNativeLifecycle(() => {
          if (activeTab !== "capture") {
            setActiveTabState("capture");
            scrollMainToTop();
            return true;
          }
          return false;
        })
      )
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          cleanup = fn;
        }
      })
      .catch(() => {});
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [activeTab]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    try {
      window.localStorage.setItem(THEME_KEY, pref);
      window.dispatchEvent(new Event(THEME_EVENT));
    } catch {
      // Ignore
    }
  }, []);

  const setActiveTab = useCallback(
    (tab: NisVoiceTab) => {
      setActiveTabState(tab);
      setToast((prev) =>
        prev && !prev.undoDropId && !prev.undoAction ? null : prev
      );
      scrollMainToTop();
      const curSettings = store.getSnapshot().settings;
      void hapticTap(curSettings.hapticsEnabled);
      if (tab !== "capture" && !curSettings.onboardingSeen) {
        void store.updateSettings({ onboardingSeen: true });
      }
    },
    [store]
  );

  const prefillCapture = useCallback((text: string) => {
    setComposerText(text);
    setActiveTabState("capture");
    scrollMainToTop();
  }, []);

  const saveDrop = useCallback(
    async (
      rawText: string,
      drafts: ParsedActionDraft[],
      source: "voice" | "text" | "ai"
    ) => {
      const committed = await store.commitDrop(rawText, drafts, source);

      for (const rem of committed.reminders) {
        await scheduleReminderWithRationale(rem);
      }
      if (committed.reminders.length > 0) {
        maybeShowBatteryPrompt();
      }

      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      const count = drafts.length;
      showToast(
        `Saved ${count} ${count === 1 ? "item" : "items"} on device`,
        committed.drop.id
      );
    },
    [maybeShowBatteryPrompt, showToast, store, scheduleReminderWithRationale]
  );

  const undoDrop = useCallback(
    async (dropId: string) => {
      const res = await store.undoDrop(dropId);
      if (res.cancelledNotificationIds.length > 0) {
        await cancelReminderAlarms(res.cancelledNotificationIds);
      }
      void hapticMedium(store.getSnapshot().settings.hapticsEnabled);
      showToast(`Undid ${res.removedCount} item${res.removedCount === 1 ? "" : "s"}`);
    },
    [showToast, store]
  );

  const toggleReminder = useCallback(
    async (reminderId: string) => {
      const wasCompleted = store
        .getSnapshot()
        .reminders.find((r) => r.id === reminderId)?.completed;
      const cancelledIds = await store.toggleReminderComplete(reminderId);
      if (cancelledIds.length > 0) {
        await cancelReminderAlarms(cancelledIds);
      } else if (wasCompleted) {
        const updated = store
          .getSnapshot()
          .reminders.find((r) => r.id === reminderId);
        if (updated) {
          await scheduleReminderWithRationale(updated);
        }
      }
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
    },
    [scheduleReminderWithRationale, store]
  );

  const settlePerson = useCallback(
    async (personKey: string, personName: string) => {
      const normalized = normalizePersonKey(personKey);
      const prevOpenIous = store
        .getSnapshot()
        .ious.filter(
          (i) =>
            !i.settled &&
            (i.personKey || normalizePersonKey(i.person)) === normalized
        )
        .map((i) => ({ ...i }));
      const settledCount = await store.settlePerson(personKey);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      if (settledCount > 0 && prevOpenIous.length > 0) {
        showToast(`Settled all open balances with ${personName}`, {
          run: async () => {
            await store.restoreIous(prevOpenIous);
            void hapticMedium(store.getSnapshot().settings.hapticsEnabled);
            showToast(`Restored ${personName} balances`);
          },
        });
      } else {
        showToast(`Settled all open balances with ${personName}`);
      }
    },
    [showToast, store]
  );

  const shareMessage = useCallback(
    async (title: string, text: string) => {
      const { shareTextMessage } = await import("@/lib/nisvoice/native/share");
      const mode = await shareTextMessage(title, text);
      void hapticTap(store.getSnapshot().settings.hapticsEnabled);
      if (mode === "copied") {
        showToast("Copied to clipboard");
      }
    },
    [showToast, store]
  );

  const copyNoteSecret = useCallback(
    async (text: string) => {
      const { copySensitiveText } = await import("@/lib/nisvoice/native/share");
      const clearSec = store.getSnapshot().settings.clipboardClearSeconds ?? 30;
      const ok = await copySensitiveText(text, clearSec);
      void hapticTap(store.getSnapshot().settings.hapticsEnabled);
      showToast(
        ok
          ? clearSec > 0
            ? isNativeApp()
              ? `Copied privately · Auto-clears in ${clearSec}s`
              : `Copied · Clears clipboard in ${clearSec}s while tab is active`
            : "Copied privately to clipboard"
          : "Clipboard unavailable"
      );
    },
    [showToast, store]
  );

  const togglePinNote = useCallback(
    async (noteId: string) => {
      await store.toggleNotePinned(noteId);
      void hapticTap(store.getSnapshot().settings.hapticsEnabled);
    },
    [store]
  );

  const deleteEntry = useCallback(
    async (kind: "spend" | "iou" | "reminder" | "note", id: string) => {
      const snap = store.getSnapshot();
      let originalIndex = -1;
      let removedItem:
        | SpendEntry
        | IouEntry
        | ReminderEntry
        | import("@/lib/nisvoice/types").VaultNote
        | undefined;
      if (kind === "spend") {
        originalIndex = snap.spends.findIndex((s) => s.id === id);
        removedItem = snap.spends[originalIndex];
      } else if (kind === "iou") {
        originalIndex = snap.ious.findIndex((i) => i.id === id);
        removedItem = snap.ious[originalIndex];
      } else if (kind === "reminder") {
        originalIndex = snap.reminders.findIndex((r) => r.id === id);
        removedItem = snap.reminders[originalIndex];
      } else if (kind === "note") {
        originalIndex = snap.notes.findIndex((n) => n.id === id);
        removedItem = snap.notes[originalIndex];
      }

      const cancelledIds = await store.deleteItem(kind, id);
      if (cancelledIds.length > 0) {
        await cancelReminderAlarms(cancelledIds);
      }
      void hapticTap(store.getSnapshot().settings.hapticsEnabled);

      if (removedItem && originalIndex >= 0) {
        const snapshotCopy = { ...removedItem };
        const label =
          kind === "spend"
            ? "Expense deleted"
            : kind === "iou"
            ? "Split deleted"
            : kind === "reminder"
            ? "Alert deleted"
            : "Note deleted";
        showToast(label, {
          run: async () => {
            await store.restoreItem(kind, snapshotCopy, originalIndex);
            if (kind === "reminder") {
              const rem = snapshotCopy as ReminderEntry;
              if (!rem.completed) {
                await scheduleReminderWithRationale(rem);
              }
            }
            void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
            showToast("Restored item");
          },
        });
      } else {
        showToast("Deleted");
      }
    },
    [scheduleReminderWithRationale, showToast, store]
  );

  const updateSpend = useCallback(
    async (entry: SpendEntry) => {
      await store.updateSpend(entry);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast("Spend updated");
    },
    [showToast, store]
  );

  const updateIou = useCallback(
    async (entry: IouEntry) => {
      await store.updateIou(entry);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast("Split updated");
    },
    [showToast, store]
  );

  const updateReminder = useCallback(
    async (entry: ReminderEntry) => {
      const prev = store.getSnapshot().reminders.find((r) => r.id === entry.id);
      if (prev?.notificationIds && prev.notificationIds.length > 0) {
        await cancelReminderAlarms(prev.notificationIds);
      }
      await store.updateReminder(entry);
      if (!entry.completed) {
        await scheduleReminderWithRationale(entry);
      }
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast("Alert updated");
    },
    [scheduleReminderWithRationale, showToast, store]
  );

  const updateNote = useCallback(
    async (entry: import("@/lib/nisvoice/types").VaultNote) => {
      await store.updateNote(entry);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast("Note updated");
    },
    [showToast, store]
  );

  const createTripGroup = useCallback(
    async (name: string, dateRange: string, members: string[]) => {
      const group = await store.createTripGroup(name, dateRange, members);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast(`Created group ${group.name}`);
      return group;
    },
    [showToast, store]
  );

  const addGroupExpense = useCallback(
    async (groupId: string, expense: Omit<GroupExpenseEntry, "id">) => {
      await store.addGroupExpense(groupId, expense);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      const grpCur =
        store.getSnapshot().tripGroups?.find((g) => g.id === groupId)?.currency ??
        store.getSnapshot().settings.currency ??
        "INR";
      showToast(
        `Added ${formatMoney(expense.amount, grpCur)} to group`
      );
    },
    [showToast, store]
  );

  const updateGroupExpense = useCallback(
    async (groupId: string, expense: GroupExpenseEntry) => {
      await store.updateGroupExpense(groupId, expense);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast("Group expense updated");
    },
    [showToast, store]
  );

  const deleteGroupExpense = useCallback(
    async (groupId: string, expenseId: string) => {
      const prevGroup = store
        .getSnapshot()
        .tripGroups?.find((g) => g.id === groupId);
      if (!prevGroup) return;
      const prevExpenses = prevGroup.expenses.map((ex) => ({ ...ex }));
      const prevSettled = [...(prevGroup.settledPathKeys ?? [])];
      await store.deleteGroupExpense(groupId, expenseId);
      void hapticMedium(store.getSnapshot().settings.hapticsEnabled);
      showToast("Group expense deleted", {
        run: async () => {
          await store.restoreGroupExpenses(groupId, prevExpenses, prevSettled);
          void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
          showToast("Restored group expense");
        },
      });
    },
    [showToast, store]
  );

  const deleteTripGroup = useCallback(
    async (groupId: string) => {
      const groups = store.getSnapshot().tripGroups ?? [];
      const idx = groups.findIndex((g) => g.id === groupId);
      if (idx < 0) return;
      const groupCopy = {
        ...groups[idx],
        expenses: groups[idx].expenses.map((ex) => ({ ...ex })),
        settledPathKeys: [...(groups[idx].settledPathKeys ?? [])],
      };
      await store.deleteTripGroup(groupId);
      void hapticMedium(store.getSnapshot().settings.hapticsEnabled);
      showToast(`Deleted group ${groupCopy.name}`, {
        run: async () => {
          await store.restoreTripGroup(groupCopy, idx);
          void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
          showToast(`Restored group ${groupCopy.name}`);
        },
      });
    },
    [showToast, store]
  );

  const toggleGroupSettlementPath = useCallback(
    async (groupId: string, pathKey: string) => {
      const prevGroup = store
        .getSnapshot()
        .tripGroups?.find((g) => g.id === groupId);
      const prevKeys = [...(prevGroup?.settledPathKeys ?? [])];
      const wasPaid = prevKeys.includes(pathKey);
      await store.toggleGroupSettlementPath(groupId, pathKey);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast(wasPaid ? "Transfer marked unpaid" : "Transfer marked Paid", {
        run: async () => {
          await store.restoreGroupSettlementPaths(groupId, prevKeys);
          void hapticMedium(store.getSnapshot().settings.hapticsEnabled);
          showToast("Reverted transfer status");
        },
      });
    },
    [showToast, store]
  );

  const addRecurringEvent = useCallback(
    async (event: Omit<RecurringEvent, "id" | "createdAt">) => {
      const created = await store.addRecurringEvent(event);
      await scheduleRecurringWithRationale(created);
      maybeShowBatteryPrompt();
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      const alertWindow =
        created.type === "Trial Exit" || created.type === "Subscription"
          ? "48h & 12h"
          : "24h & 2h";
      showToast(`${created.title} — alerts set for ${alertWindow} before`);
      return created;
    },
    [maybeShowBatteryPrompt, scheduleRecurringWithRationale, showToast, store]
  );

  const updateRecurringEvent = useCallback(
    async (event: RecurringEvent) => {
      const cancelledIds = await store.updateRecurringEvent(event);
      if (cancelledIds.length > 0) {
        await cancelReminderAlarms(cancelledIds);
      }
      const updated = (store.getSnapshot().recurringEvents ?? []).find(
        (r) => r.id === event.id
      );
      if (updated) {
        await scheduleRecurringWithRationale(updated);
      }
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      const alertWindow =
        event.type === "Trial Exit" || event.type === "Subscription"
          ? "48h & 12h"
          : "24h & 2h";
      showToast(`${event.title} updated — alerts set for ${alertWindow} before`);
    },
    [scheduleRecurringWithRationale, showToast, store]
  );

  const deleteRecurringEvent = useCallback(
    async (id: string) => {
      const list = store.getSnapshot().recurringEvents ?? [];
      const idx = list.findIndex((r) => r.id === id);
      const removed = idx >= 0 ? { ...list[idx], notificationIds: [] } : undefined;
      const cancelledIds = await store.deleteRecurringEvent(id);
      if (cancelledIds.length > 0) {
        await cancelReminderAlarms(cancelledIds);
      }
      void hapticTap(store.getSnapshot().settings.hapticsEnabled);
      if (removed && idx >= 0) {
        showToast("Recurring alert removed", {
          run: async () => {
            await store.restoreRecurringEvent(removed, idx);
            await scheduleRecurringWithRationale(removed);
            void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
            showToast("Recurring alert restored");
          },
        });
      } else {
        showToast("Recurring alert removed");
      }
    },
    [scheduleRecurringWithRationale, showToast, store]
  );

  const triggerToastUndo = useCallback(async () => {
    const active = toast;
    if (!active) return;
    dismissToast();
    if (active.undoDropId) {
      await undoDrop(active.undoDropId);
    } else if (active.undoAction) {
      await active.undoAction.run();
    }
  }, [dismissToast, toast, undoDrop]);

  const updateSettings = useCallback(
    async (patch: Partial<NisVoiceSettings>, toastMessage?: string) => {
      const prevEnabled = store.getSnapshot().settings.notificationsEnabled;
      await store.updateSettings(patch);
      if (
        typeof patch.notificationsEnabled === "boolean" &&
        patch.notificationsEnabled !== prevEnabled
      ) {
        if (!patch.notificationsEnabled) {
          const cancelledIds = await store.clearAllScheduledNotificationIds();
          if (cancelledIds.length > 0) {
            await cancelReminderAlarms(cancelledIds);
          }
        } else {
          await reconcileRecurringAlarms(new Date(), {
            includeUnscheduled: true,
            schedulePendingReminders: true,
          });
        }
      }
      if (toastMessage) {
        showToast(toastMessage);
      }
    },
    [reconcileRecurringAlarms, showToast, store]
  );

  const setupPinLock = useCallback(
    async (pin: string, enableBiometrics: boolean) => {
      const hashed = await hashDevicePin(pin);
      const vaultKey = generateVaultMasterKey();
      const wrappedKeyPin = await encryptSecretWithPin(vaultKey, pin);
      let bioStored = false;
      let bioMethod: "strong" | "face" = "strong";
      if (enableBiometrics && biometryCapability.available && biometryCapability.strong && isNativeApp()) {
        const { storeBiometricVaultKey } = await import("@/lib/nisvoice/native/security-bridge");
        const res = await storeBiometricVaultKey(vaultKey);
        bioStored = res.ok;
        if (res.method) bioMethod = res.method;
      }

      driver.setSealContext({ vaultKey, wrappedKeyPin });
      await driver.saveLockGuard({ failedAttempts: 0, cooldownUntil: null });
      setFailedLockAttempts(0);
      setLockCooldownUntil(null);

      await store.updateSettings({
        lockEnabled: true,
        biometricLockEnabled: bioStored,
        biometricMethod: bioMethod,
        pinSalt: hashed.salt,
        pinHash: hashed.hash,
        pinIterations: hashed.iterations,
      });
      writeLockHint(true);
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast(
        enableBiometrics && biometryCapability.available && !bioStored
          ? `Vault PIN enabled (${biometryCapability.label} skipped)`
          : "Vault PIN lock enabled & workspace encrypted"
      );
    },
    [biometryCapability, driver, showToast, store]
  );

  const disablePinLock = useCallback(
    async (currentPin: string) => {
      const s = store.getSnapshot().settings;
      if (!s.lockEnabled || !s.pinHash) return true;
      const verified = await verifyDevicePin(
        currentPin,
        s.pinSalt,
        s.pinHash,
        s.pinIterations
      );
      if (!verified) {
        void hapticMedium(s.hapticsEnabled);
        showToast("Incorrect current PIN");
        return false;
      }

      await store.updateSettings({
        lockEnabled: false,
        biometricLockEnabled: false,
        pinSalt: "",
        pinHash: "",
      });

      if (isNativeApp()) {
        const { clearBiometricVaultKey } = await import("@/lib/nisvoice/native/security-bridge");
        await clearBiometricVaultKey();
      }
      driver.setSealContext(null);
      await driver.saveLockGuard({ failedAttempts: 0, cooldownUntil: null });
      setFailedLockAttempts(0);
      setLockCooldownUntil(null);
      writeLockHint(false);
      setIsLocked(false);
      void hapticMedium(store.getSnapshot().settings.hapticsEnabled);
      showToast("Vault lock disabled");
      return true;
    },
    [driver, showToast, store]
  );

  const setBiometricLock = useCallback(
    async (enabled: boolean) => {
      const s = store.getSnapshot().settings;
      if (!s.lockEnabled) return;
      if (enabled) {
        if (!biometryCapability.available || !biometryCapability.strong) return;
        const vaultKey = driver.getSealContext()?.vaultKey;
        if (!vaultKey) {
          showToast("Unlock once with PIN first to bind Biometric unlock");
          return;
        }
        const { storeBiometricVaultKey } = await import("@/lib/nisvoice/native/security-bridge");
        const res = await storeBiometricVaultKey(vaultKey);
        if (!res.ok) {
          showToast(`Could not verify ${biometryCapability.label}`);
          return;
        }
        await store.updateSettings({
          biometricLockEnabled: true,
          biometricMethod: res.method ?? "strong",
        });
        void hapticSuccess(s.hapticsEnabled);
        showToast(`${biometryCapability.label} unlock enabled`);
      } else {
        if (isNativeApp()) {
          const { clearBiometricVaultKey } = await import("@/lib/nisvoice/native/security-bridge");
          await clearBiometricVaultKey();
        }
        await store.updateSettings({ biometricLockEnabled: false });
        void hapticTap(s.hapticsEnabled);
        showToast("Face / Biometric unlock disabled");
      }
    },
    [biometryCapability, driver, showToast, store]
  );

  const unlockWithPin = useCallback(
    async (candidate: string) => {
      const guard = await driver.loadLockGuard();
      const nowMs = Date.now();
      if (guard.cooldownUntil && nowMs < guard.cooldownUntil) {
        setFailedLockAttempts(guard.failedAttempts);
        setLockCooldownUntil(guard.cooldownUntil);
        return false;
      }

      const sealed = await driver.peekSealedState();
      const s = sealed ? sealed.publicSettings : store.getSnapshot().settings;

      const ok = await verifyDevicePin(
        candidate,
        s.pinSalt,
        s.pinHash,
        s.pinIterations
      );

      if (!ok) {
        const nextAttempts = guard.failedAttempts + 1;
        let nextCooldown: number | null = null;
        if (nextAttempts >= 3 && nextAttempts % 3 === 0) {
          const secs = nextAttempts >= 9 ? 600 : nextAttempts >= 6 ? 120 : 30;
          nextCooldown = nowMs + secs * 1000;
        }
        await driver.saveLockGuard({
          failedAttempts: nextAttempts,
          cooldownUntil: nextCooldown,
        });
        setFailedLockAttempts(nextAttempts);
        setLockCooldownUntil(nextCooldown);
        void hapticMedium(s.hapticsEnabled);
        return false;
      }

      await driver.saveLockGuard({ failedAttempts: 0, cooldownUntil: null });
      setFailedLockAttempts(0);
      setLockCooldownUntil(null);

      if (sealed) {
        const vaultKey = await decryptSecretWithPin(
          sealed.wrappedKeyPin,
          candidate
        );
        driver.setSealContext({ vaultKey, wrappedKeyPin: sealed.wrappedKeyPin });
        await store.hydrate();
      } else if (!driver.getSealContext()) {
        // Transparently upgrade unsealed legacy PIN storage to AES-256 sealed storage
        const vaultKey = generateVaultMasterKey();
        const wrappedKeyPin = await encryptSecretWithPin(vaultKey, candidate);
        driver.setSealContext({ vaultKey, wrappedKeyPin });
        await store.updateSettings({});
      }

      setIsManualLock(false);
      setIsLocked(false);
      void reconcileRecurringAlarms();
      void hapticSuccess(s.hapticsEnabled);
      return true;
    },
    [driver, reconcileRecurringAlarms, store]
  );

  const unlockWithBiometrics = useCallback(async () => {
    const guard = await driver.loadLockGuard();
    if (guard.cooldownUntil && Date.now() < guard.cooldownUntil) {
      setFailedLockAttempts(guard.failedAttempts);
      setLockCooldownUntil(guard.cooldownUntil);
      return false;
    }

    const sealed = await driver.peekSealedState();
    const s = sealed ? sealed.publicSettings : store.getSnapshot().settings;
    if (!s.lockEnabled || !s.biometricLockEnabled || s.biometricMethod === "face" || !isNativeApp()) {
      return false;
    }

    const { unlockBiometricVaultKey } = await import("@/lib/nisvoice/native/security-bridge");
    const vaultKey = await unlockBiometricVaultKey(
      `Unlock NisVoice with ${biometryCapability.label}`,
      s.biometricMethod ?? "strong"
    );
    if (!vaultKey) {
      return false;
    }

    if (sealed) {
      driver.setSealContext({ vaultKey, wrappedKeyPin: sealed.wrappedKeyPin });
      await store.hydrate();
    }

    await driver.saveLockGuard({ failedAttempts: 0, cooldownUntil: null });
    setFailedLockAttempts(0);
    setLockCooldownUntil(null);
    setIsManualLock(false);
    setIsLocked(false);
    void reconcileRecurringAlarms();
    void hapticSuccess(s.hapticsEnabled);
    return true;
  }, [biometryCapability.label, driver, reconcileRecurringAlarms, store]);

  const lockAppNow = useCallback(() => {
    const s = store.getSnapshot().settings;
    if (s.lockEnabled && s.pinHash) {
      driver.setSealContext(null);
      store.wipeMemoryForLock(s);
      setIsManualLock(true);
      setIsLocked(true);
      void hapticTap(s.hapticsEnabled);
    }
  }, [driver, store]);

  const exportBackup = useCallback(
    async (currentPin?: string) => {
      const s = store.getSnapshot().settings;
      if (s.lockEnabled && s.pinHash) {
        if (!currentPin) {
          showToast("Enter your Vault PIN to export unencrypted JSON");
          return false;
        }
        const ok = await verifyDevicePin(
          currentPin,
          s.pinSalt,
          s.pinHash,
          s.pinIterations
        );
        if (!ok) {
          void hapticMedium(s.hapticsEnabled);
          showToast("Incorrect PIN — plaintext JSON export blocked");
          return false;
        }
      }

      const { exportJsonBackupFile } = await import("@/lib/nisvoice/native/share");
      const json = store.exportBackupJson();
      const dateTag = new Date().toISOString().slice(0, 10);
      const result = await exportJsonBackupFile(`nisvoice-backup-${dateTag}.json`, json);
      if (result === "cancelled") {
        showToast("Backup share cancelled");
        return false;
      }
      void hapticSuccess(s.hapticsEnabled);
      showToast(result === "shared" ? "Backup ready to save" : "Backup downloaded");
      return true;
    },
    [showToast, store]
  );

  const exportEncryptedBackup = useCallback(
    async (passphrase: string) => {
      const { exportJsonBackupFile } = await import("@/lib/nisvoice/native/share");
      const encJson = await store.exportEncryptedBackupJson(passphrase);
      const dateTag = new Date().toISOString().slice(0, 10);
      const result = await exportJsonBackupFile(
        `nisvoice-encrypted-${dateTag}.nisvault`,
        encJson
      );
      if (result === "cancelled") {
        showToast("Encrypted backup share cancelled");
        return;
      }
      void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
      showToast(
        result === "shared"
          ? "AES-256 encrypted backup ready"
          : "Encrypted backup downloaded"
      );
    },
    [showToast, store]
  );

  const importBackup = useCallback(
    async (rawJson: string, mode: "replace" | "merge", passphrase?: string) => {
      const res = await store.importBackupJson(rawJson, mode, passphrase);
      if (res.ok) {
        if (res.cancelledNotificationIds.length > 0) {
          await cancelReminderAlarms(res.cancelledNotificationIds);
        }
        await reconcileRecurringAlarms(new Date(), {
          includeUnscheduled: true,
          schedulePendingReminders: true,
        });
        void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
        showToast(`Imported ${res.importedCount} items`);
        return { ok: true };
      }
      const needsPassphrase = res.error.includes("Encrypted backup detected");
      if (!needsPassphrase) showToast(res.error);
      return { ok: false, needsPassphrase, error: res.error };
    },
    [reconcileRecurringAlarms, showToast, store]
  );

  const syncCloudTwoWay = useCallback(async () => {
    const {
      pullSnapshotFromSupabase,
      pushSnapshotToSupabase,
    } = await import("@/lib/nisvoice/sync/supabase-sync");
    const syncPassphrase = store.getSnapshot().settings.cloudSyncPassphrase ?? "";
    const pullRes = await pullSnapshotFromSupabase(syncPassphrase);
    if (!pullRes.ok || !pullRes.items) {
      const msg = pullRes.error ?? "Cloud pull failed";
      showToast(msg);
      return { ok: false, message: msg };
    }

    const cur = store.getSnapshot();
    const hasLocalItems =
      cur.spends.length + cur.ious.length + cur.reminders.length + cur.notes.length > 0;
    if (
      pullRes.userId &&
      cur.settings.syncOwnerUserId &&
      cur.settings.syncOwnerUserId !== pullRes.userId &&
      hasLocalItems
    ) {
      const msg =
        "Another Google account owns this local workspace. Erase data or switch accounts before syncing.";
      showToast(msg);
      return { ok: false, message: msg };
    }

    if (pullRes.userId && !cur.settings.syncOwnerUserId) {
      await store.updateSettings({ syncOwnerUserId: pullRes.userId });
    }

    await store.mergeCloudItems(pullRes.items, {
      cancelStaleAlarms: (ids) => cancelReminderAlarms(ids),
    });
    await reconcileRecurringAlarms(new Date(), {
      includeUnscheduled: true,
      schedulePendingReminders: true,
    });

    const snapshotToPush = store.getSnapshot();
    const pushRes = await pushSnapshotToSupabase(snapshotToPush);
    if (pushRes.error) {
      showToast(pushRes.error);
      return { ok: false, message: pushRes.error };
    }

    if (snapshotToPush.deletedItemIds?.length) {
      await store.clearDeletedTombstones(snapshotToPush.deletedItemIds);
    }

    void hapticSuccess(store.getSnapshot().settings.hapticsEnabled);
    const msg = `Synced ${pushRes.syncedCount} items across cloud & device`;
    showToast(msg);
    return { ok: true, message: msg };
  }, [reconcileRecurringAlarms, showToast, store]);

  const signOutCloud = useCallback(async () => {
    const { signOutCloudSync } = await import("@/lib/nisvoice/sync/supabase-sync");
    await signOutCloudSync();
    void hapticTap(store.getSnapshot().settings.hapticsEnabled);
    showToast("Signed out from cloud sync (local data kept safe)");
  }, [showToast, store]);

  const deleteCloudAccount = useCallback(async () => {
    const { deleteCloudAccountAndData } = await import(
      "@/lib/nisvoice/sync/supabase-sync"
    );
    const res = await deleteCloudAccountAndData();
    if (!res.ok) {
      showToast(res.message);
      return res;
    }
    const cancelledIds = await store.clearAllData();
    if (isNativeApp()) {
      const { clearBiometricVaultKey } = await import("@/lib/nisvoice/native/security-bridge");
      await clearBiometricVaultKey();
    }
    if (cancelledIds.length > 0) {
      await cancelReminderAlarms(cancelledIds);
    }
    setFailedLockAttempts(0);
    setLockCooldownUntil(null);
    writeLockHint(false);
    setIsManualLock(false);
    setIsLocked(false);
    void hapticMedium(true);
    showToast(res.message);
    return res;
  }, [showToast, store]);

  const loadSampleDay = useCallback(async () => {
    setDemoBannerDismissed(false);
    const createdReminders = await store.seedDemoWorkspace();
    const snap = store.getSnapshot();
    const notificationsEnabled = snap.settings.notificationsEnabled;
    for (const rem of createdReminders) {
      await scheduleReminderWithRationale(rem, notificationsEnabled);
    }
    for (const ev of snap.recurringEvents ?? []) {
      if (ev.isDemo && (ev.notificationIds?.length ?? 0) === 0) {
        await scheduleRecurringWithRationale(ev, notificationsEnabled);
      }
    }
    void hapticSuccess(snap.settings.hapticsEnabled);
    showToast("Demo workspace loaded");
    setActiveTabState("capture");
  }, [scheduleRecurringWithRationale, scheduleReminderWithRationale, showToast, store]);

  const clearDemoData = useCallback(async () => {
    const cancelledIds = await store.clearDemoData();
    if (cancelledIds.length > 0) {
      await cancelReminderAlarms(cancelledIds);
    }
    setDemoBannerDismissed(false);
    void hapticMedium(store.getSnapshot().settings.hapticsEnabled);
    showToast("Sample demo data cleared — your real entries are untouched");
  }, [showToast, store]);

  const dismissDemoBanner = useCallback(() => {
    setDemoBannerDismissed(true);
  }, []);

  const hasDemoData = useMemo(() => snapshotHasDemoData(snapshot), [snapshot]);

  const eraseAllData = useCallback(async () => {
    const cancelledIds = await store.clearAllData();
    if (isNativeApp()) {
      const { clearBiometricVaultKey } = await import("@/lib/nisvoice/native/security-bridge");
      await clearBiometricVaultKey();
    }
    setFailedLockAttempts(0);
    setLockCooldownUntil(null);
    if (cancelledIds.length > 0) {
      await cancelReminderAlarms(cancelledIds);
    }
    writeLockHint(false);
    setNotifRationaleSeen(false);
    setPendingNotificationPrompt(false);
    setPendingBatteryPrompt(false);
    try {
      window.localStorage.removeItem(MIC_RATIONALE_KEY);
    } catch {
      // Ignore
    }
    setIsLocked(false);
    void hapticMedium(true);
    showToast("All device data cleared");
  }, [showToast, store]);

  const value = useMemo<NisVoiceContextValue>(
    () => ({
      snapshot,
      hydrated,
      isLocked,
      isManualLock,
      biometricAvailable,
      biometryCapability,
      failedLockAttempts,
      lockCooldownUntil,
      activeTab,
      setActiveTab,
      composerText,
      setComposerText,
      prefillCapture,
      toast,
      dismissToast,
      triggerToastUndo,
      themePreference,
      setThemePreference,
      saveDrop,
      undoDrop,
      toggleReminder,
      settlePerson,
      shareMessage,
      copyNoteSecret,
      togglePinNote,
      deleteEntry,
      updateSpend,
      updateIou,
      updateReminder,
      updateNote,
      createTripGroup,
      addGroupExpense,
      updateGroupExpense,
      deleteGroupExpense,
      deleteTripGroup,
      toggleGroupSettlementPath,
      addRecurringEvent,
      updateRecurringEvent,
      deleteRecurringEvent,
      updateSettings,
      setupPinLock,
      disablePinLock,
      setBiometricLock,
      unlockWithPin,
      unlockWithBiometrics,
      lockAppNow,
      pendingNotificationPrompt,
      confirmNotificationPermission,
      dismissNotificationRationale,
      pendingBatteryPrompt,
      dismissBatteryWhitelistPrompt,
      openBatteryWhitelistSettings,
      exportBackup,
      exportEncryptedBackup,
      importBackup,
      syncCloudTwoWay,
      signOutCloud,
      deleteCloudAccount,
      hasDemoData,
      demoBannerDismissed,
      loadSampleDay,
      clearDemoData,
      dismissDemoBanner,
      eraseAllData,
    }),
    [
      snapshot,
      hydrated,
      isLocked,
      isManualLock,
      biometricAvailable,
      biometryCapability,
      failedLockAttempts,
      lockCooldownUntil,
      activeTab,
      setActiveTab,
      composerText,
      prefillCapture,
      toast,
      dismissToast,
      triggerToastUndo,
      themePreference,
      setThemePreference,
      saveDrop,
      undoDrop,
      toggleReminder,
      settlePerson,
      shareMessage,
      copyNoteSecret,
      togglePinNote,
      deleteEntry,
      updateSpend,
      updateIou,
      updateReminder,
      updateNote,
      createTripGroup,
      addGroupExpense,
      updateGroupExpense,
      deleteGroupExpense,
      deleteTripGroup,
      toggleGroupSettlementPath,
      addRecurringEvent,
      updateRecurringEvent,
      deleteRecurringEvent,
      updateSettings,
      setupPinLock,
      disablePinLock,
      setBiometricLock,
      unlockWithPin,
      unlockWithBiometrics,
      lockAppNow,
      pendingNotificationPrompt,
      confirmNotificationPermission,
      dismissNotificationRationale,
      pendingBatteryPrompt,
      dismissBatteryWhitelistPrompt,
      openBatteryWhitelistSettings,
      exportBackup,
      exportEncryptedBackup,
      importBackup,
      syncCloudTwoWay,
      signOutCloud,
      deleteCloudAccount,
      hasDemoData,
      demoBannerDismissed,
      loadSampleDay,
      clearDemoData,
      dismissDemoBanner,
      eraseAllData,
    ]
  );

  return <NisVoiceContext.Provider value={value}>{children}</NisVoiceContext.Provider>;
}

export function useNisVoice(): NisVoiceContextValue {
  const ctx = useContext(NisVoiceContext);
  if (!ctx) {
    throw new Error("useNisVoice must be used inside <NisVoiceProvider>");
  }
  return ctx;
}

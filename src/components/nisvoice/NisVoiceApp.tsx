"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Shield, X } from "lucide-react";
import { BatteryWhitelistPrompt } from "@/components/nisvoice/BatteryWhitelistPrompt";
import { BottomNav } from "@/components/nisvoice/BottomNav";
import { CaptureTab } from "@/components/nisvoice/CaptureTab";
import { NisVoiceErrorBoundary } from "@/components/nisvoice/NisVoiceErrorBoundary";
import type { EditSheetTarget } from "@/components/nisvoice/EditEntrySheet";
import type { QuickEntryKind } from "@/components/nisvoice/QuickAmountSheet";
import {
  NisVoiceProvider,
  useNisVoice,
} from "@/components/nisvoice/NisVoiceProvider";
import { aggregatePeopleBalances, bucketScheduleItems } from "@/lib/nisvoice/ledger-math";
import type { ParsedActionDraft } from "@/lib/nisvoice/types";
import { useMobileKeyboardOpen } from "@/lib/nisvoice/use-mobile-keyboard";

import { UndoToast } from "@/components/nisvoice/shared";

const TabFallback = () => (
  <div
    aria-busy="true"
    className="h-44 rounded-[22px] bg-[var(--nv-surface-1)] animate-pulse"
  />
);

const LockOverlay = dynamic(
  () => import("@/components/nisvoice/LockOverlay").then((m) => m.LockOverlay),
  { ssr: false }
);
const TodayTab = dynamic(
  () => import("@/components/nisvoice/TodayTab").then((m) => m.TodayTab),
  { ssr: false, loading: TabFallback }
);
const MoneyTab = dynamic(
  () => import("@/components/nisvoice/MoneyTab").then((m) => m.MoneyTab),
  { ssr: false, loading: TabFallback }
);
const VaultTab = dynamic(
  () => import("@/components/nisvoice/VaultTab").then((m) => m.VaultTab),
  { ssr: false, loading: TabFallback }
);
const EditEntrySheet = dynamic(
  () =>
    import("@/components/nisvoice/EditEntrySheet").then((m) => m.EditEntrySheet),
  { ssr: false }
);
const PrivacySheetModal = dynamic(
  () =>
    import("@/components/nisvoice/PrivacyPolicyDetails").then(
      (m) => m.PrivacySheetModal
    ),
  { ssr: false }
);
const SettingsSheet = dynamic(
  () =>
    import("@/components/nisvoice/SettingsSheet").then(
      (m) => m.SettingsSheet
    ),
  { ssr: false }
);
const QuickAmountSheet = dynamic(
  () =>
    import("@/components/nisvoice/QuickAmountSheet").then(
      (m) => m.QuickAmountSheet
    ),
  { ssr: false }
);
const OnboardingWalkthrough = dynamic(
  () =>
    import("@/components/nisvoice/OnboardingWalkthrough").then(
      (m) => m.OnboardingWalkthrough
    ),
  { ssr: false }
);

function NisVoiceShell() {
  const {
    snapshot,
    hydrated,
    isLocked,
    activeTab,
    setActiveTab,
    toast,
    dismissToast,
    triggerToastUndo,
    deleteEntry,
    updateSpend,
    updateIou,
    updateReminder,
    updateNote,
    updateSettings,
    pendingNotificationPrompt,
    confirmNotificationPermission,
    dismissNotificationRationale,
    pendingBatteryPrompt,
    dismissBatteryWhitelistPrompt,
    openBatteryWhitelistSettings,
    hasDemoData,
    demoBannerDismissed,
    clearDemoData,
    dismissDemoBanner,
  } = useNisVoice();
  const keyboardOpen = useMobileKeyboardOpen();

  const [replayWalkthrough, setReplayWalkthrough] = useState(false);
  const [walkthroughHandledInSession, setWalkthroughHandledInSession] =
    useState(false);

  const [editRequest, setEditRequest] = useState<{
    target: EditSheetTarget;
    onDraftSave?: (index: number, nextDraft: ParsedActionDraft) => void;
  } | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    initialView?: "main" | "advanced";
    initialFocusSection?: "ai-parsing";
  }>({ open: false });
  const [quickAmountModal, setQuickAmountModal] = useState<{
    open: boolean;
    initialKind: QuickEntryKind;
  }>({ open: false, initialKind: "spend" });

  const scheduleBadge = useMemo(() => {
    const buckets = bucketScheduleItems(
      snapshot.reminders,
      snapshot.recurringEvents ?? []
    );
    return buckets.overdue.length + buckets.today.length;
  }, [snapshot.reminders, snapshot.recurringEvents]);

  const splitsBadge = useMemo(
    () => aggregatePeopleBalances(snapshot.ious).people.length,
    [snapshot.ious]
  );

  if (!hydrated) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center bg-[var(--nv-canvas)] text-[var(--nv-ink)] px-6">
        <div className="flex h-14 w-14 items-center justify-center rounded-[20px] bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
          <Shield className="h-6 w-6" />
        </div>
        <p className="font-display mt-3.5 text-[18px] font-bold tracking-[-0.02em]">
          NisVoice
        </p>
        <p className="mt-1 text-[12px] text-[var(--nv-muted)]">
          Opening private on-device vault...
        </p>
      </div>
    );
  }

  if (isLocked) {
    return <LockOverlay />;
  }

  const hasAnyWorkspaceData =
    snapshot.drops.length > 0 ||
    snapshot.spends.length > 0 ||
    snapshot.ious.length > 0 ||
    snapshot.reminders.length > 0 ||
    snapshot.notes.length > 0 ||
    (snapshot.recurringEvents?.length ?? 0) > 0 ||
    (snapshot.tripGroups?.length ?? 0) > 0;
  const hasListenShortcut =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("listen") === "1";
  const showWalkthrough =
    replayWalkthrough ||
    (!walkthroughHandledInSession &&
      activeTab === "capture" &&
      !hasListenShortcut &&
      !hasAnyWorkspaceData &&
      !snapshot.settings.onboardingWalkthroughSeen);

  const finishWalkthrough = () => {
    setReplayWalkthrough(false);
    setWalkthroughHandledInSession(true);
    setActiveTab("capture");
    if (!snapshot.settings.onboardingWalkthroughSeen) {
      void updateSettings({ onboardingWalkthroughSeen: true });
    }
  };

  if (showWalkthrough) {
    return (
      <OnboardingWalkthrough
        onSkip={finishWalkthrough}
        onComplete={finishWalkthrough}
      />
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--nv-canvas)] text-[var(--nv-ink)]">
      <main className="flex-1 overflow-y-auto nis-scroll safe-top">
        <div
          className={`mx-auto w-full max-w-md px-4 pt-1 ${
            keyboardOpen ? "pb-4" : "pb-24"
          }`}
        >
          {hasDemoData && !demoBannerDismissed && (
            <div
              role="region"
              aria-label="Demo mode controls"
              data-testid="demo-mode-banner"
              className="nv-fade-enter mb-3.5 flex items-center justify-between gap-2 rounded-[22px] bg-[var(--nv-warning-soft)] px-4 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-[var(--nv-warning)]">
                  Sample demo data active
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="clear-demo-data-btn"
                  onClick={() => void clearDemoData()}
                  className="nv-press min-h-[44px] rounded-full bg-[var(--nv-surface-1)] px-3.5 py-2 text-[11px] font-semibold text-[var(--nv-ink)]"
                >
                  Exit Demo &amp; Clear Sample Data
                </button>
                <button
                  type="button"
                  aria-label="Dismiss demo banner"
                  onClick={dismissDemoBanner}
                  className="nv-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--nv-warning)] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {pendingNotificationPrompt && (
            <div
              role="region"
              aria-label="Reminder permission prompt"
              data-testid="notif-rationale-banner"
              className="nv-fade-enter mb-3.5 rounded-[22px] bg-[var(--nv-accent-soft)] p-4 space-y-3"
            >
              <p className="text-[13px] leading-relaxed text-[var(--nv-ink)] font-medium">
                Allow alerts so NisVoice can warn you before trials and bills are due.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={dismissNotificationRationale}
                  className="nv-btn-tertiary px-3.5 text-[12px]"
                >
                  Not Now
                </button>
                <button
                  type="button"
                  data-testid="confirm-notif-rationale-btn"
                  onClick={() => void confirmNotificationPermission()}
                  className="nv-btn-primary px-4 text-[12px]"
                >
                  Allow Alerts
                </button>
              </div>
            </div>
          )}

          {!pendingNotificationPrompt && pendingBatteryPrompt && (
            <BatteryWhitelistPrompt
              onDismiss={() => void dismissBatteryWhitelistPrompt()}
              onOpenSettings={() => void openBatteryWhitelistSettings()}
            />
          )}
          {activeTab === "capture" && (
            <CaptureTab
              onEditDraft={(index, draft, onDraftSave) =>
                setEditRequest({
                  target: { mode: "draft", index, draft },
                  onDraftSave,
                })
              }
              onOpenSettings={() =>
                setSettingsModal({ open: true, initialView: "main" })
              }
              onOpenAdvancedAi={() =>
                setSettingsModal({
                  open: true,
                  initialView: "advanced",
                  initialFocusSection: "ai-parsing",
                })
              }
              onOpenQuickAmount={() =>
                setQuickAmountModal({ open: true, initialKind: "spend" })
              }
            />
          )}
          {activeTab === "today" && (
            <TodayTab
              onEditReminder={(entry) =>
                setEditRequest({ target: { mode: "saved-reminder", entry } })
              }
              onOpenSettings={() =>
                setSettingsModal({ open: true, initialView: "main" })
              }
              onOpenNew={() =>
                setQuickAmountModal({ open: true, initialKind: "alert" })
              }
            />
          )}
          {activeTab === "money" && (
            <MoneyTab
              onEditSpend={(entry) =>
                setEditRequest({ target: { mode: "saved-spend", entry } })
              }
              onEditIou={(entry) =>
                setEditRequest({ target: { mode: "saved-iou", entry } })
              }
              onOpenSettings={() =>
                setSettingsModal({ open: true, initialView: "main" })
              }
              onOpenNew={(kind) =>
                setQuickAmountModal({ open: true, initialKind: kind })
              }
            />
          )}
          {activeTab === "vault" && (
            <VaultTab
              onOpenPrivacy={() => setShowPrivacyModal(true)}
              onEditNote={(entry) =>
                setEditRequest({ target: { mode: "saved-note", entry } })
              }
              onOpenSettings={() =>
                setSettingsModal({ open: true, initialView: "main" })
              }
            />
          )}
        </div>
      </main>

      {/* Floating Feedback Toast above BottomNav */}
      {toast && (
        <UndoToast
          message={toast.message}
          canUndo={Boolean(toast.undoDropId || toast.undoAction)}
          onUndo={() => void triggerToastUndo()}
          onDismiss={dismissToast}
        />
      )}

      {!keyboardOpen && (
        <BottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          scheduleBadge={scheduleBadge}
          splitsBadge={splitsBadge}
        />
      )}

      <EditEntrySheet
        target={editRequest?.target ?? null}
        onClose={() => setEditRequest(null)}
        onSaveSpend={updateSpend}
        onSaveIou={updateIou}
        onSaveReminder={updateReminder}
        onSaveNote={updateNote}
        onSaveDraft={(index, nextDraft) => {
          editRequest?.onDraftSave?.(index, nextDraft);
        }}
        onDeleteEntry={
          editRequest?.target.mode === "saved-spend"
            ? () => deleteEntry("spend", editRequest.target.mode === "saved-spend" ? editRequest.target.entry.id : "")
            : editRequest?.target.mode === "saved-iou"
            ? () => deleteEntry("iou", editRequest.target.mode === "saved-iou" ? editRequest.target.entry.id : "")
            : editRequest?.target.mode === "saved-reminder"
            ? () => deleteEntry("reminder", editRequest.target.mode === "saved-reminder" ? editRequest.target.entry.id : "")
            : editRequest?.target.mode === "saved-note"
            ? () => deleteEntry("note", editRequest.target.mode === "saved-note" ? editRequest.target.entry.id : "")
            : undefined
        }
      />

      <PrivacySheetModal
        open={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />

      <SettingsSheet
        open={settingsModal.open}
        initialView={settingsModal.initialView}
        initialFocusSection={settingsModal.initialFocusSection}
        onClose={() => setSettingsModal({ open: false })}
        onReplayWalkthrough={() => setReplayWalkthrough(true)}
      />

      <QuickAmountSheet
        open={quickAmountModal.open}
        initialKind={quickAmountModal.initialKind}
        onClose={() =>
          setQuickAmountModal((prev) => ({ ...prev, open: false }))
        }
      />
    </div>
  );
}

export function NisVoiceApp() {
  return (
    <NisVoiceErrorBoundary>
      <NisVoiceProvider>
        <NisVoiceShell />
      </NisVoiceProvider>
    </NisVoiceErrorBoundary>
  );
}

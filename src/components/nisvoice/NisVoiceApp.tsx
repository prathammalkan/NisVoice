"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { RotateCcw, Shield, X } from "lucide-react";
import { BottomNav } from "@/components/nisvoice/BottomNav";
import { CaptureTab } from "@/components/nisvoice/CaptureTab";
import { NisVoiceErrorBoundary } from "@/components/nisvoice/NisVoiceErrorBoundary";
import type { EditSheetTarget } from "@/components/nisvoice/EditEntrySheet";
import {
  NisVoiceProvider,
  useNisVoice,
} from "@/components/nisvoice/NisVoiceProvider";
import { aggregatePeopleBalances, bucketReminders } from "@/lib/nisvoice/ledger-math";
import type { ParsedActionDraft } from "@/lib/nisvoice/types";

const TabFallback = () => (
  <div
    aria-busy="true"
    className="h-44 rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] animate-pulse"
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
    pendingNotificationPrompt,
    confirmNotificationPermission,
    dismissNotificationRationale,
    hasDemoData,
    demoBannerDismissed,
    clearDemoData,
    dismissDemoBanner,
  } = useNisVoice();

  const [editRequest, setEditRequest] = useState<{
    target: EditSheetTarget;
    onDraftSave?: (index: number, nextDraft: ParsedActionDraft) => void;
  } | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const radarBadge = useMemo(() => {
    const buckets = bucketReminders(snapshot.reminders);
    return buckets.overdue.length + buckets.today.length;
  }, [snapshot.reminders]);

  const splitsBadge = useMemo(
    () => aggregatePeopleBalances(snapshot.ious).people.length,
    [snapshot.ious]
  );

  if (!hydrated) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center bg-[#F4F5F6] dark:bg-[#0D0E11] text-[#111315] dark:text-[#F3F4F6] px-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 text-[#1648F5] dark:text-[#4D78FF]">
          <Shield className="h-6 w-6" />
        </div>
        <p className="font-display mt-3 text-[18px] font-bold tracking-[-0.02em]">
          NisVoice
        </p>
        <p className="mt-1 text-[12px] text-[#575F6B] dark:text-slate-400">
          Opening private on-device vault...
        </p>
      </div>
    );
  }

  if (isLocked) {
    return <LockOverlay />;
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F4F5F6] dark:bg-[#0D0E11] text-[#111315] dark:text-[#F3F4F6]">
      <main className="flex-1 overflow-y-auto nis-scroll safe-top">
        <div className="mx-auto w-full max-w-md px-4 pt-1 pb-24">
          {hasDemoData && !demoBannerDismissed && (
            <div
              role="region"
              aria-label="Demo mode controls"
              data-testid="demo-mode-banner"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/12 px-3.5 py-2.5 chassis-shadow"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-[#111315] dark:text-[#F3F4F6]">
                  Exit Demo &amp; Clear Sample Data
                </p>
                <p className="text-[11px] text-[#575F6B] dark:text-slate-300">
                  Sample records are active alongside your entries.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="clear-demo-data-btn"
                  onClick={() => void clearDemoData()}
                  className="min-h-[44px] rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  Clear Demo Data
                </button>
                <button
                  type="button"
                  aria-label="Dismiss demo banner"
                  onClick={dismissDemoBanner}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"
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
              className="mb-3 rounded-2xl border border-[#1648F5]/25 dark:border-[#4D78FF]/30 bg-[#1648F5]/[0.07] dark:bg-[#4D78FF]/10 p-3.5 chassis-shadow space-y-2.5"
            >
              <p className="text-[12px] leading-relaxed text-[#111315] dark:text-[#F3F4F6] font-medium">
                Allow alerts so NisVoice can warn you before trials and bills are due.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={dismissNotificationRationale}
                  className="min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-1.5 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300"
                >
                  Not Now
                </button>
                <button
                  type="button"
                  data-testid="confirm-notif-rationale-btn"
                  onClick={() => void confirmNotificationPermission()}
                  className="min-h-[44px] rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-3.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  Allow Alerts
                </button>
              </div>
            </div>
          )}
          {activeTab === "capture" && (
            <CaptureTab
              onEditDraft={(index, draft, onDraftSave) =>
                setEditRequest({
                  target: { mode: "draft", index, draft },
                  onDraftSave,
                })
              }
              onOpenSettings={() => setShowSettingsModal(true)}
            />
          )}
          {activeTab === "today" && (
            <TodayTab
              onEditReminder={(entry) =>
                setEditRequest({ target: { mode: "saved-reminder", entry } })
              }
              onOpenSettings={() => setShowSettingsModal(true)}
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
              onOpenSettings={() => setShowSettingsModal(true)}
            />
          )}
          {activeTab === "vault" && (
            <VaultTab
              onOpenPrivacy={() => setShowPrivacyModal(true)}
              onEditNote={(entry) =>
                setEditRequest({ target: { mode: "saved-note", entry } })
              }
              onOpenSettings={() => setShowSettingsModal(true)}
            />
          )}
        </div>
      </main>

      {/* Floating Feedback Toast above BottomNav */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[88px] left-1/2 z-40 w-[calc(100%-32px)] max-w-[416px] -translate-x-1/2 pointer-events-auto"
        >
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#111315] dark:bg-[#1E222B] px-3.5 py-2.5 text-white shadow-xl">
            <span className="text-[12px] font-medium truncate">{toast.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {(toast.undoDropId || toast.undoAction) && (
                <button
                  type="button"
                  data-testid="toast-undo-btn"
                  onClick={() => void triggerToastUndo()}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-transparent bg-[#2554EB] px-3.5 py-2 text-[11px] font-semibold text-white active:scale-95"
                >
                  <RotateCcw className="h-3 w-3" />
                  Undo
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Dismiss toast"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/80 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        radarBadge={radarBadge}
        splitsBadge={splitsBadge}
      />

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
        open={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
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

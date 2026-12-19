"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Edit3,
  KeyRound,
  Lock,
  LogOut,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import {
  SettingsTriggerButton,
  ToggleSwitch,
} from "@/components/nisvoice/SettingsControls";
import {
  FlatListGroup,
  FlatListRow,
  SegmentedControl,
  TonalCard,
} from "@/components/nisvoice/shared";
import { formatShortTimestamp } from "@/lib/nisvoice/format";
import { searchSnapshotVault } from "@/lib/nisvoice/store";
import {
  getCloudSyncStatus,
  signInWithGoogleForSync,
  subscribeCloudAuth,
  type CloudSyncStatus,
} from "@/lib/nisvoice/sync/supabase-sync";
import type { VaultNote } from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

interface VaultTabProps {
  onOpenPrivacy: () => void;
  onEditNote?: (entry: VaultNote) => void;
  onOpenSettings?: () => void;
}

type VaultSubTab = "notes" | "security";

function summarizeNotePreview(note: VaultNote): {
  title: string;
  preview: string;
} {
  const lines = note.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const title = lines[0] || note.content.trim() || "Untitled note";
  const tagText = note.tags.map((t) => `#${t}`).join(" · ");
  const dateText = formatShortTimestamp(note.createdAt);

  if (lines.length > 1) {
    const rest = lines.slice(1).join(" · ");
    return {
      title,
      preview: tagText ? `${rest} · ${tagText}` : rest,
    };
  }

  return {
    title,
    preview: tagText ? `${tagText} · ${dateText}` : dateText,
  };
}

export function VaultTab({
  onOpenPrivacy,
  onEditNote,
  onOpenSettings,
}: VaultTabProps) {
  const {
    snapshot,
    biometricAvailable,
    biometryCapability,
    togglePinNote,
    deleteEntry,
    updateSettings,
    setupPinLock,
    disablePinLock,
    setBiometricLock,
    lockAppNow,
    exportBackup,
    exportEncryptedBackup,
    importBackup,
    syncCloudTwoWay,
    signOutCloud,
    deleteCloudAccount,
    eraseAllData,
    copyNoteSecret,
    prefillCapture,
  } = useNisVoice();

  const [subTab, setSubTab] = useState<VaultSubTab>("notes");
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleNoteCount, setVisibleNoteCount] = useState(35);

  // Lock & Backups states
  const [pinDraft, setPinDraft] = useState("");
  const [pinConfirmDraft, setPinConfirmDraft] = useState("");
  const [pinSetupStep, setPinSetupStep] = useState<"enter" | "confirm">("enter");
  const [pinBioOpt, setPinBioOpt] = useState(true);
  const [pinError, setPinError] = useState<string | null>(null);
  const [showDisablePinBox, setShowDisablePinBox] = useState(false);
  const [disablePinDraft, setDisablePinDraft] = useState("");
  const [confirmForgotReset, setConfirmForgotReset] = useState(false);
  const [showPlainExportPinBox, setShowPlainExportPinBox] = useState(false);
  const [showPlainExportWarnBox, setShowPlainExportWarnBox] = useState(false);
  const [plainExportPin, setPlainExportPin] = useState("");
  const [geminiDraft, setGeminiDraft] = useState(snapshot.settings.geminiApiKey);
  const [syncPassDraft, setSyncPassDraft] = useState(
    snapshot.settings.cloudSyncPassphrase ?? ""
  );
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<string | null>(
    null
  );
  const [importPassphrase, setImportPassphrase] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);

  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>({
    configured: false,
    mode: "local-only",
    email: null,
    userId: null,
  });
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const resetSecretDrafts = () => {
    setPinDraft("");
    setPinConfirmDraft("");
    setPinSetupStep("enter");
    setDisablePinDraft("");
    setShowDisablePinBox(false);
    setConfirmForgotReset(false);
    setPlainExportPin("");
    setShowPlainExportPinBox(false);
    setShowPlainExportWarnBox(false);
    setGeminiDraft("");
    setSyncPassDraft("");
    setBackupPassphrase("");
    setPendingEncryptedRaw(null);
    setImportPassphrase("");
    setImportError(null);
    setSyncMessage(null);
  };

  useEffect(() => {
    void getCloudSyncStatus().then(setSyncStatus);
    return subscribeCloudAuth(setSyncStatus);
  }, []);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const note of snapshot.notes) {
      for (const tag of note.tags) tagSet.add(tag);
    }
    return Array.from(tagSet).sort();
  }, [snapshot.notes]);

  const filteredNotes = useMemo(() => {
    const effectiveQuery = selectedTag ? `#${selectedTag} ${query}`.trim() : query;
    const raw = searchSnapshotVault(snapshot, effectiveQuery);
    if (selectedTag && query.trim()) {
      const q = query.trim().toLowerCase();
      return snapshot.notes
        .filter(
          (n) =>
            n.tags.includes(selectedTag) &&
            n.content.toLowerCase().includes(q)
        )
        .sort((a, b) => Number(b.pinned) - Number(a.pinned));
    }
    if (selectedTag) {
      return snapshot.notes
        .filter((n) => n.tags.includes(selectedTag))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned));
    }
    return raw.notes;
  }, [snapshot, query, selectedTag]);

  const selectedNote = useMemo(
    () => snapshot.notes.find((n) => n.id === selectedNoteId) ?? null,
    [snapshot.notes, selectedNoteId]
  );

  const noteSheetRef = useModalA11y<HTMLDivElement>(
    Boolean(selectedNote),
    () => setSelectedNoteId(null)
  );

  const hasQuery = query.trim().length > 0;

  const handleCopyNote = async (id: string, content: string) => {
    await copyNoteSecret(content);
    setCopiedId(id);
    if (copiedTimerRef.current) {
      clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
      copiedTimerRef.current = null;
    }, 2500);
  };

  const handleEnablePin = async () => {
    setPinError(null);
    if (pinSetupStep === "enter") {
      if (!/^\d{4,8}$/.test(pinDraft.trim())) {
        setPinError("Enter a 4 to 8 digit PIN.");
        return;
      }
      setPinConfirmDraft("");
      setPinSetupStep("confirm");
      return;
    }

    if (pinConfirmDraft.trim() !== pinDraft.trim()) {
      setPinError("PINs did not match — please enter your PIN again.");
      setPinDraft("");
      setPinConfirmDraft("");
      setPinSetupStep("enter");
      return;
    }

    await setupPinLock(pinDraft.trim(), pinBioOpt);
    setPinDraft("");
    setPinConfirmDraft("");
    setPinSetupStep("enter");
  };

  const handleSyncAction = async () => {
    setSyncMessage(null);
    if (!syncStatus.configured || !syncStatus.email) {
      const res = await signInWithGoogleForSync();
      setSyncMessage(res.message);
      return;
    }
    const res = await syncCloudTwoWay();
    setSyncMessage(res.message);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    if (file.size > 10 * 1024 * 1024) {
      setImportError("Backup file exceeds 10 MB limit.");
      e.target.value = "";
      return;
    }
    const text = await file.text();
    const res = await importBackup(text, "merge");
    if (!res.ok && res.needsPassphrase) {
      setPendingEncryptedRaw(text);
    } else if (!res.ok) {
      setImportError(res.error ?? "Invalid backup file.");
    }
    e.target.value = "";
  };

  const handleDecryptAndImport = async () => {
    if (!pendingEncryptedRaw || !importPassphrase) return;
    setImportError(null);
    const res = await importBackup(pendingEncryptedRaw, "merge", importPassphrase);
    if (res.ok) {
      setPendingEncryptedRaw(null);
      setImportPassphrase("");
    } else {
      setImportError(res.error ?? "Incorrect passphrase.");
    }
  };

  return (
    <div className="space-y-5 pb-4" data-testid="vault-screen">
      {/* Quiet Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--nv-ink)]">
            Vault
          </h1>
          <p className="nv-meta-quiet">Private notes, lock &amp; encrypted backups</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {snapshot.settings.lockEnabled && (
            <button
              type="button"
              onClick={lockAppNow}
              aria-label="Lock NisVoice"
              className="nv-btn-secondary px-3.5 text-[12px]"
            >
              <Lock className="h-3.5 w-3.5 text-[var(--nv-accent-ink)]" />
              Lock
            </button>
          )}
          <SettingsTriggerButton onClick={onOpenSettings} />
        </div>
      </header>

      {/* Segmented Control (Notes | Lock & Backups) */}
      <SegmentedControl
        ariaLabel="Vault sections"
        surface="canvas"
        value={subTab}
        onChange={setSubTab}
        options={[
          { id: "notes", label: "Notes" },
          { id: "security", label: "Lock & Backups" },
        ]}
      />

      {subTab === "notes" ? (
        <div className="space-y-3.5">
          {/* Full-width Borderless Tonal Search Bar */}
          <div className="flex min-h-[44px] items-center gap-2.5 rounded-[18px] bg-[var(--nv-surface-1)] px-3.5">
            <Search className="h-4 w-4 shrink-0 text-[var(--nv-muted)]" />
            <input
              type="search"
              aria-label="Search Vault notes"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleNoteCount(35);
              }}
              placeholder="Search gate codes, Wi-Fi, notes..."
              className="min-h-[44px] w-full bg-transparent text-[14px] text-[var(--nv-ink)] placeholder:text-[var(--nv-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setVisibleNoteCount(35);
                }}
                className="nv-press -mr-1.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--nv-muted)] hover:text-[var(--nv-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Horizontal Tag Filter Pills */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setSelectedTag(null);
                  setVisibleNoteCount(35);
                }}
                className={`nv-press min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-[12px] font-semibold ${
                  selectedTag === null
                    ? "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]"
                    : "bg-[var(--nv-surface-1)] text-[var(--nv-muted)]"
                }`}
              >
                All ({snapshot.notes.length})
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSelectedTag((prev) => (prev === tag ? null : tag));
                    setVisibleNoteCount(35);
                  }}
                  className={`nv-press min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-[12px] font-semibold ${
                    selectedTag === tag
                      ? "bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]"
                      : "bg-[var(--nv-surface-1)] text-[var(--nv-muted)]"
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          {/* Notes List — Minimal TonalCards */}
          {filteredNotes.length === 0 && !hasQuery && !selectedTag ? (
            <TonalCard surface="base" radius="lg" padding="lg" className="text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-[16px] bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
                <Bookmark className="h-5 w-5" />
              </div>
              <p className="font-display text-[16px] font-semibold text-[var(--nv-ink)]">
                Your offline memory vault is empty
              </p>
              <p className="nv-meta-quiet mt-1">
                Save Wi-Fi passphrases, gate codes, or quick ideas with #tags.
              </p>
              <button
                type="button"
                onClick={() => prefillCapture("Gate code 4491 #home")}
                className="nv-btn-primary mt-4 px-5 text-[13px]"
              >
                <Plus className="h-4 w-4" />
                Save Gate Code Note
              </button>
            </TonalCard>
          ) : filteredNotes.length === 0 ? (
            <TonalCard surface="base" padding="md" className="text-center space-y-2">
              <p className="text-[14px] font-semibold text-[var(--nv-ink)]">
                No matching notes
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelectedTag(null);
                }}
                className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-accent-ink)]"
              >
                Clear Search
              </button>
            </TonalCard>
          ) : (
            <div className="space-y-2.5">
              {filteredNotes.slice(0, visibleNoteCount).map((note) => {
                const { title, preview } = summarizeNotePreview(note);
                return (
                  <TonalCard
                    key={note.id}
                    as="article"
                    surface="base"
                    radius="md"
                    padding="none"
                    className="overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedNoteId(note.id)}
                      aria-label={`Open note: ${title}`}
                      className="nv-press flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold leading-snug text-[var(--nv-ink)] line-clamp-1">
                          {title}
                        </p>
                        <p className="nv-meta-quiet mt-0.5 line-clamp-1">
                          {preview}
                        </p>
                      </div>
                      {note.pinned && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--nv-accent-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--nv-accent-ink)]">
                          <Pin className="h-3 w-3" />
                          Pinned
                        </span>
                      )}
                    </button>
                  </TonalCard>
                );
              })}

              {filteredNotes.length > visibleNoteCount && (
                <button
                  type="button"
                  data-testid="vault-load-more-notes"
                  onClick={() => setVisibleNoteCount((c) => c + 35)}
                  className="nv-btn-secondary w-full text-[13px] text-[var(--nv-accent-ink)]"
                >
                  Show {Math.min(35, filteredNotes.length - visibleNoteCount)} more notes (
                  {filteredNotes.length - visibleNoteCount} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Quiet Security Posture Summary */}
          <TonalCard
            as="section"
            surface="base"
            radius="md"
            padding="md"
            ariaLabel="Vault security status"
            className="grid grid-cols-3 gap-2"
          >
            <div>
              <p className="nv-meta-quiet">Screen Blur</p>
              <p
                className={`font-mono-num mt-0.5 text-[14px] font-bold ${
                  snapshot.settings.privacyScreenEnabled
                    ? "text-[var(--nv-success)]"
                    : "text-[var(--nv-warning)]"
                }`}
              >
                {snapshot.settings.privacyScreenEnabled ? "On" : "Off"}
              </p>
            </div>

            <div>
              <p className="nv-meta-quiet">App Lock</p>
              <p
                className={`font-mono-num mt-0.5 text-[14px] font-bold ${
                  snapshot.settings.lockEnabled
                    ? "text-[var(--nv-accent-ink)]"
                    : "text-[var(--nv-muted)]"
                }`}
              >
                {snapshot.settings.lockEnabled ? "Active" : "Off"}
              </p>
            </div>

            <div>
              <p className="nv-meta-quiet">Backup</p>
              <p className="font-mono-num mt-0.5 truncate text-[14px] font-bold text-[var(--nv-ink)]">
                {syncStatus.email ? "Cloud" : "Local"}
              </p>
            </div>
          </TonalCard>

          {/* 1. App Lock Section */}
          <section className="space-y-2.5" aria-label="App Lock settings">
            <p className="nv-label-quiet px-1">App Lock</p>

            <FlatListGroup>
              <FlatListRow
                title="Hide Screen in App Switcher"
                subtitle="Blurs screen preview when switching apps"
                trailing={
                  <ToggleSwitch
                    checked={snapshot.settings.privacyScreenEnabled}
                    label="Toggle Hide Screen in App Switcher"
                    onToggle={(next) =>
                      void updateSettings({ privacyScreenEnabled: next })
                    }
                  />
                }
              />

              <FlatListRow
                title="Auto-Clear Copied Secrets"
                subtitle="Clears clipboard 30 seconds after copy"
                trailing={
                  <ToggleSwitch
                    checked={(snapshot.settings.clipboardClearSeconds ?? 30) > 0}
                    label="Toggle Auto-Clear Copied Secrets"
                    onToggle={(next) =>
                      void updateSettings({ clipboardClearSeconds: next ? 30 : 0 })
                    }
                  />
                }
              />

              {snapshot.settings.lockEnabled ? (
                <>
                  <FlatListRow
                    title={
                      <span className="text-[var(--nv-success)]">
                        App Lock Active
                      </span>
                    }
                    subtitle="Protected with salted PBKDF2-SHA256 verification"
                    trailing={
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={lockAppNow}
                          className="nv-btn-secondary px-3 text-[12px]"
                        >
                          Lock Now
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDisablePinBox((v) => !v)}
                          className="nv-btn-tertiary px-2.5 text-[12px] text-[var(--nv-danger)]"
                        >
                          Disable
                        </button>
                      </div>
                    }
                  />

                  {showDisablePinBox && (
                    <div className="mx-4 my-3 space-y-2.5 rounded-[16px] bg-[var(--nv-surface-2)] p-3.5">
                      <p className="text-[12px] font-semibold text-[var(--nv-ink)]">
                        Verify current PIN to remove App Lock:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          aria-label="Current PIN to disable lock"
                          inputMode="numeric"
                          maxLength={8}
                          value={disablePinDraft}
                          onChange={(e) => setDisablePinDraft(e.target.value)}
                          placeholder="Current PIN"
                          className="nv-input font-mono-num min-w-0 flex-1 bg-[var(--nv-surface-1)] px-3 py-2 text-[13px]"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await disablePinLock(disablePinDraft.trim());
                            if (ok) {
                              setDisablePinDraft("");
                              setShowDisablePinBox(false);
                            }
                          }}
                          className="nv-btn-secondary bg-[var(--nv-danger)] px-3.5 text-[12px] text-white"
                        >
                          Confirm Disable
                        </button>
                      </div>
                    </div>
                  )}

                  {biometricAvailable ? (
                    <FlatListRow
                      title={`${biometryCapability.label} Unlock`}
                      subtitle="Quick device biometric unlock"
                      trailing={
                        <ToggleSwitch
                          checked={
                            snapshot.settings.biometricLockEnabled &&
                            snapshot.settings.biometricMethod !== "face"
                          }
                          label={`Toggle ${biometryCapability.label} Unlock`}
                          onToggle={(next) => void setBiometricLock(next)}
                        />
                      }
                    />
                  ) : biometryCapability.weakOnly ? (
                    <div className="px-4 py-3 border-b border-[var(--nv-divider)]">
                      <p className="nv-meta-quiet leading-relaxed">
                        Biometric unlock is unavailable because this device only supports Class 2 biometrics. Device PIN unlock protects your vault key.
                      </p>
                    </div>
                  ) : null}

                  <div className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--nv-ink)]">
                        Auto-Lock Timer
                      </span>
                    </div>
                    <SegmentedControl
                      ariaLabel="Auto-Lock Timer"
                      surface="sheet"
                      size="sm"
                      value={String(snapshot.settings.autoLockGraceSeconds ?? 0)}
                      onChange={(val) =>
                        void updateSettings({
                          autoLockGraceSeconds: Number(val) as 0 | 30 | 120,
                        })
                      }
                      options={[
                        { id: "0", label: "Now" },
                        { id: "30", label: "30s" },
                        { id: "120", label: "2m" },
                      ]}
                    />
                  </div>
                </>
              ) : (
                <div className="px-4 py-3.5 space-y-2.5">
                  <p className="text-[13px] font-semibold text-[var(--nv-ink)]">
                    {pinSetupStep === "enter"
                      ? "Set 4–8 Digit App PIN (Step 1 of 2)"
                      : "Confirm 4–8 Digit App PIN (Step 2 of 2)"}
                  </p>
                  {pinSetupStep === "enter" ? (
                    <div className="flex gap-2">
                      <input
                        type="password"
                        aria-label="Set 4 to 8 digit Vault PIN"
                        inputMode="numeric"
                        maxLength={8}
                        value={pinDraft}
                        onChange={(e) => setPinDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleEnablePin();
                          }
                        }}
                        placeholder="4–8 digits"
                        className="nv-input font-mono-num min-w-0 flex-1 px-3 py-2 text-[13px]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleEnablePin()}
                        className="nv-btn-secondary shrink-0 px-4 text-[12px] text-[var(--nv-accent-ink)]"
                      >
                        Next
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="password"
                        aria-label="Confirm 4 to 8 digit Vault PIN"
                        inputMode="numeric"
                        maxLength={8}
                        value={pinConfirmDraft}
                        onChange={(e) => setPinConfirmDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleEnablePin();
                          }
                        }}
                        placeholder="Re-enter PIN"
                        className="nv-input font-mono-num min-w-0 flex-1 px-3 py-2 text-[13px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPinConfirmDraft("");
                          setPinError(null);
                          setPinSetupStep("enter");
                        }}
                        className="nv-btn-tertiary shrink-0 px-3 text-[12px]"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEnablePin()}
                        className="nv-btn-primary shrink-0 px-4 text-[12px]"
                      >
                        Enable Lock
                      </button>
                    </div>
                  )}

                  {biometricAvailable ? (
                    <label className="flex min-h-[44px] items-center gap-2 text-[12px] text-[var(--nv-muted)]">
                      <input
                        type="checkbox"
                        checked={pinBioOpt}
                        onChange={(e) => setPinBioOpt(e.target.checked)}
                        className="h-5 w-5 accent-[var(--nv-accent)]"
                      />
                      Also allow {biometryCapability.label} unlock
                    </label>
                  ) : biometryCapability.weakOnly ? (
                    <p className="nv-meta-quiet leading-relaxed">
                      Biometric unlock is unavailable on this device because it only supports Class 2 biometrics. Device PIN unlock is required.
                    </p>
                  ) : null}

                  {pinError && (
                    <p
                      role="alert"
                      className="text-[12px] font-medium text-[var(--nv-danger)]"
                    >
                      {pinError}
                    </p>
                  )}
                </div>
              )}
            </FlatListGroup>

            {/* Bottom of App Lock section: Forgot PIN? Reset & Erase Vault */}
            <div className="px-1">
              {confirmForgotReset ? (
                <TonalCard surface="base" padding="md" className="space-y-3">
                  <p className="text-[12px] font-semibold text-[var(--nv-danger)]">
                    Forgot PIN? Resetting permanently erases local notes, expenses, alerts, and removes your PIN lock.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmForgotReset(false)}
                      className="nv-btn-secondary flex-1 text-[12px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmForgotReset(false);
                        await eraseAllData();
                        resetSecretDrafts();
                      }}
                      className="nv-btn-secondary flex-1 bg-[var(--nv-danger)] text-[12px] text-white"
                    >
                      Confirm Reset &amp; Erase
                    </button>
                  </div>
                </TonalCard>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmForgotReset(true)}
                  className="nv-btn-tertiary px-2 text-[12px] text-[var(--nv-danger)]"
                >
                  Forgot PIN? Reset &amp; Erase Vault
                </button>
              )}
            </div>
          </section>

          {/* 2. Cloud Sync & Custom AI Key Section */}
          <section className="space-y-2.5" aria-label="Cloud Sync settings">
            <p className="nv-label-quiet px-1">Cloud Sync</p>

            <FlatListGroup>
              <FlatListRow
                leading={
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      syncStatus.email
                        ? "bg-[var(--nv-success-soft)] text-[var(--nv-success)]"
                        : "bg-[var(--nv-surface-2)] text-[var(--nv-muted)]"
                    }`}
                  >
                    {syncStatus.email ? (
                      <Cloud className="h-4 w-4" />
                    ) : (
                      <CloudOff className="h-4 w-4" />
                    )}
                  </span>
                }
                title="Google Cloud Sync"
                subtitle={
                  syncStatus.email
                    ? syncStatus.email
                    : syncStatus.configured
                      ? "End-to-end encrypted sync ready"
                      : "Local-only until signed in"
                }
                trailing={
                  <span className="rounded-full bg-[var(--nv-surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--nv-muted)]">
                    {syncStatus.email
                      ? "Cloud"
                      : syncStatus.configured
                        ? "Ready"
                        : "Local"}
                  </span>
                }
              />

              <div className="px-4 py-3.5 space-y-3">
                {(syncStatus.configured || syncStatus.email) && (
                  <div className="flex gap-2">
                    <input
                      type="password"
                      aria-label="E2EE sync passphrase"
                      value={syncPassDraft}
                      onChange={(e) => setSyncPassDraft(e.target.value)}
                      placeholder="E2EE Sync Passphrase (min 8 chars)"
                      className="nv-input min-w-0 flex-1 px-3 py-2 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const cleanKey = syncPassDraft.trim();
                        if (cleanKey.length > 0 && cleanKey.length < 8) {
                          setSyncMessage(
                            "E2EE sync passphrase must be at least 8 characters."
                          );
                          return;
                        }
                        setSyncMessage(null);
                        await updateSettings(
                          { cloudSyncPassphrase: cleanKey },
                          cleanKey ? "Sync passphrase saved" : "Sync passphrase cleared"
                        );
                      }}
                      className="nv-btn-secondary shrink-0 px-3.5 text-[12px]"
                    >
                      Save Key
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSyncAction()}
                    className="nv-btn-secondary flex-1 text-[13px] text-[var(--nv-accent-ink)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {syncStatus.email ? "Sync E2EE Now" : "Sign in with Google"}
                  </button>
                  {syncStatus.email && (
                    <button
                      type="button"
                      onClick={() => void signOutCloud()}
                      className="nv-btn-secondary px-4 text-[13px] text-[var(--nv-muted)]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  )}
                </div>

                {syncStatus.email && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="nv-meta-quiet">Cloud Account</span>
                    {confirmDeleteAccount ? (
                      <button
                        type="button"
                        onClick={async () => {
                          setConfirmDeleteAccount(false);
                          const res = await deleteCloudAccount();
                          if (res.ok) {
                            resetSecretDrafts();
                          }
                          setSyncMessage(res.message);
                        }}
                        className="nv-btn-tertiary px-2 text-[12px] text-[var(--nv-danger)] font-bold"
                      >
                        Confirm Delete Cloud Account
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAccount(true)}
                        className="nv-btn-tertiary px-2 text-[12px] text-[var(--nv-danger)]"
                      >
                        Delete Cloud Account
                      </button>
                    )}
                  </div>
                )}

                {syncMessage && (
                  <p
                    role={
                      /fail|error|unable|enter|could not|invalid|not configured|blocked|aborted/i.test(
                        syncMessage
                      )
                        ? "alert"
                        : "status"
                    }
                    aria-live="polite"
                    className="nv-meta-quiet"
                  >
                    {syncMessage}
                  </p>
                )}
              </div>
            </FlatListGroup>

            {/* Custom AI Key (Gemini) */}
            <p className="nv-label-quiet px-1 pt-2">Custom AI Key (Gemini)</p>
            <FlatListGroup>
              <div className="px-4 py-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[var(--nv-accent-ink)]" />
                  <span className="text-[13px] font-semibold text-[var(--nv-ink)]">
                    Optional Gemini API Key
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    aria-label="Gemini API key"
                    value={geminiDraft}
                    onChange={(e) => setGeminiDraft(e.target.value)}
                    placeholder="AIza... (stored only on this device)"
                    className="nv-input min-w-0 flex-1 px-3 py-2 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const cleanGeminiKey = geminiDraft.trim();
                      void updateSettings(
                        { geminiApiKey: cleanGeminiKey },
                        cleanGeminiKey ? "Gemini key saved locally" : "Gemini key cleared"
                      );
                    }}
                    className="nv-btn-secondary shrink-0 px-4 text-[12px] text-[var(--nv-accent-ink)]"
                  >
                    Save
                  </button>
                </div>
              </div>
            </FlatListGroup>
          </section>

          {/* 3. Backups Section */}
          <section className="space-y-2.5" aria-label="Backup and restore settings">
            <p className="nv-label-quiet px-1">Backups</p>

            <FlatListGroup className="p-4 space-y-3">
              <input
                type="password"
                aria-label="Vault passphrase for AES-256 export"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
                placeholder="Vault passphrase for AES-256 export"
                className="nv-input w-full px-3.5 py-2.5 text-[13px]"
              />

              {/* Single Primary Action on this screen */}
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  if (backupPassphrase.trim().length < 8) {
                    setImportError(
                      "Passphrase must be at least 8 characters for AES-256 export."
                    );
                    return;
                  }
                  void exportEncryptedBackup(backupPassphrase.trim());
                }}
                className="nv-btn-primary w-full text-[13px]"
              >
                <Download className="h-4 w-4" />
                Encrypted Backup (.nisvault)
              </button>

              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setImportError(null);
                    if (snapshot.settings.lockEnabled) {
                      setShowPlainExportPinBox((v) => !v);
                      setShowPlainExportWarnBox(false);
                    } else {
                      setShowPlainExportWarnBox((v) => !v);
                      setShowPlainExportPinBox(false);
                    }
                  }}
                  className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-muted)]"
                >
                  Export Unencrypted JSON
                </button>
              </div>

              {showPlainExportWarnBox && !snapshot.settings.lockEnabled && (
                <div
                  role="region"
                  aria-label="Plaintext export security warning"
                  className="space-y-2.5 rounded-[18px] bg-[var(--nv-warning-soft)] p-3.5"
                >
                  <p className="text-[12px] font-semibold leading-relaxed text-[var(--nv-warning)]">
                    Unencrypted Plaintext Warning: this JSON file is NOT encrypted and exposes all Vault notes, expenses, and Friend splits in readable text. Prefer Encrypted Backup (.nisvault) for sharing or cloud storage.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPlainExportWarnBox(false)}
                      className="nv-btn-secondary flex-1 text-[12px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setShowPlainExportWarnBox(false);
                        await exportBackup();
                      }}
                      className="nv-btn-secondary flex-1 bg-[var(--nv-warning)] text-[12px] text-white"
                    >
                      Export Unencrypted JSON Anyway
                    </button>
                  </div>
                </div>
              )}

              {showPlainExportPinBox && snapshot.settings.lockEnabled && (
                <div className="space-y-2.5 rounded-[18px] bg-[var(--nv-surface-2)] p-3.5">
                  <p className="text-[12px] font-semibold text-[var(--nv-ink)]">
                    Verify Vault PIN before unencrypted JSON export:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      aria-label="Current PIN for unencrypted export"
                      inputMode="numeric"
                      maxLength={8}
                      value={plainExportPin}
                      onChange={(e) => setPlainExportPin(e.target.value)}
                      placeholder="Current PIN"
                      className="nv-input font-mono-num min-w-0 flex-1 bg-[var(--nv-surface-1)] px-3 py-2 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await exportBackup(plainExportPin.trim());
                        if (ok) {
                          setPlainExportPin("");
                          setShowPlainExportPinBox(false);
                        }
                      }}
                      className="nv-btn-secondary px-3.5 text-[12px] text-[var(--nv-accent-ink)]"
                    >
                      Verify &amp; Export
                    </button>
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                aria-label="Import .nisvault or .json backup file"
                accept=".json,.nisvault,application/json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="nv-btn-secondary w-full text-[13px]"
              >
                <Upload className="h-4 w-4" />
                Import .nisvault / .json Backup
              </button>

              {pendingEncryptedRaw && (
                <div className="space-y-2.5 rounded-[18px] bg-[var(--nv-surface-2)] p-3.5">
                  <p className="text-[12px] font-semibold text-[var(--nv-ink)]">
                    Enter passphrase to decrypt backup:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      aria-label="Backup decryption passphrase"
                      value={importPassphrase}
                      onChange={(e) => setImportPassphrase(e.target.value)}
                      placeholder="Passphrase"
                      className="nv-input min-w-0 flex-1 bg-[var(--nv-surface-1)] px-3 py-2 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDecryptAndImport()}
                      className="nv-btn-secondary bg-[var(--nv-accent-soft)] px-4 text-[12px] text-[var(--nv-accent-ink)]"
                    >
                      Unlock
                    </button>
                  </div>
                </div>
              )}

              {importError && (
                <p
                  role="alert"
                  className="text-[12px] font-medium text-[var(--nv-danger)]"
                >
                  {importError}
                </p>
              )}
            </FlatListGroup>
          </section>

          {/* Legal / Utility Footer */}
          <footer className="space-y-2 pt-2">
            <nav
              aria-label="Legal and account deletion links"
              className="flex flex-wrap items-center justify-center gap-2"
            >
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-muted)]"
              >
                Privacy Policy
              </button>
              <Link
                href="/terms/"
                className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-muted)]"
              >
                Terms of Service
              </Link>
              <Link
                href="/delete-account/"
                className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-muted)]"
              >
                Delete Account
              </Link>
            </nav>

            <div className="flex flex-col items-center">
              {confirmErase ? (
                <TonalCard surface="base" padding="md" className="w-full space-y-2.5">
                  <p className="text-[12px] font-semibold text-center text-[var(--nv-danger)]">
                    Erase all local Vault notes, expenses, alerts, and settings?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmErase(false)}
                      className="nv-btn-secondary flex-1 text-[12px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmErase(false);
                        await eraseAllData();
                        resetSecretDrafts();
                      }}
                      className="nv-btn-secondary flex-1 bg-[var(--nv-danger)] text-[12px] text-white"
                    >
                      Confirm Wipe
                    </button>
                  </div>
                </TonalCard>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmErase(true)}
                  className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-danger)]"
                >
                  Erase All Data
                </button>
              )}
            </div>
          </footer>
        </div>
      )}

      {/* Note Detail Sheet */}
      {selectedNote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vault Note Details"
          data-testid="vault-note-sheet"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setSelectedNoteId(null)}
        >
          <div
            ref={noteSheetRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="nv-sheet-enter flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
          >
            <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
              <div>
                <h2 className="font-display text-[19px] font-bold tracking-[-0.02em]">
                  Vault Note
                </h2>
                <p className="nv-meta-quiet">
                  {formatShortTimestamp(selectedNote.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNoteId(null)}
                aria-label="Close note"
                className="nv-icon-btn"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-4">
              <TonalCard surface="elevated" radius="md" padding="md">
                <p className="text-[14px] leading-relaxed text-[var(--nv-ink)] whitespace-pre-wrap break-words">
                  {selectedNote.content}
                </p>
              </TonalCard>

              {selectedNote.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedNote.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[var(--nv-surface-2)] px-3 py-1 text-[11px] font-semibold text-[var(--nv-muted)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyNote(selectedNote.id, selectedNote.content)
                  }
                  className="nv-btn-secondary w-full text-[13px]"
                >
                  {copiedId === selectedNote.id ? (
                    <>
                      <Check className="h-4 w-4 text-[var(--nv-success)]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy
                    </>
                  )}
                </button>

                <button
                  type="button"
                  aria-pressed={selectedNote.pinned}
                  onClick={() => void togglePinNote(selectedNote.id)}
                  className={`nv-btn-secondary w-full text-[13px] ${
                    selectedNote.pinned ? "text-[var(--nv-accent-ink)]" : ""
                  }`}
                >
                  <Pin className="h-4 w-4" />
                  {selectedNote.pinned ? "Unpin" : "Pin"}
                </button>
              </div>
            </div>

            <div className="shrink-0 bg-[var(--nv-sheet-bg)] px-5 py-3 space-y-1.5">
              <button
                type="button"
                data-testid="note-sheet-delete-btn"
                onClick={() => {
                  const id = selectedNote.id;
                  setSelectedNoteId(null);
                  void deleteEntry("note", id);
                }}
                className="nv-btn-tertiary w-full text-[13px] text-[var(--nv-danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Note
              </button>

              {onEditNote && (
                <button
                  type="button"
                  onClick={() => {
                    const note = selectedNote;
                    setSelectedNoteId(null);
                    onEditNote(note);
                  }}
                  className="nv-btn-primary w-full text-[14px]"
                >
                  <Edit3 className="h-4 w-4" />
                  Edit Note
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

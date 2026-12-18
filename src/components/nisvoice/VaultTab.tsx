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
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Pin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  useNisVoice,
  type ThemePreference,
} from "@/components/nisvoice/NisVoiceProvider";
import { formatShortTimestamp } from "@/lib/nisvoice/format";
import { formatMoney } from "@/lib/nisvoice/ledger-math";
import { searchSnapshotVault } from "@/lib/nisvoice/store";
import {
  CURRENCY_META,
  SPEECH_LOCALE_OPTIONS,
  type SupportedCurrency,
  type SupportedSpeechLocale,
} from "@/lib/nisvoice/types";
import {
  getCloudSyncStatus,
  signInWithGoogleForSync,
  subscribeCloudAuth,
  type CloudSyncStatus,
} from "@/lib/nisvoice/sync/supabase-sync";

interface VaultTabProps {
  onOpenPrivacy: () => void;
  onEditNote?: (entry: import("@/lib/nisvoice/types").VaultNote) => void;
}

type VaultSubTab = "notes" | "security";

function SwissSwitch({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onToggle(!checked)}
      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-end rounded-full"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked
            ? "bg-[#1648F5] dark:bg-[#2554EB]"
            : "bg-[#757C87] dark:bg-white/35"
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? "translate-x-[22px]" : "translate-x-[3px]"
          }`}
        />
      </span>
    </button>
  );
}

export function VaultTab({ onOpenPrivacy, onEditNote }: VaultTabProps) {
  const {
    snapshot,
    biometricAvailable,
    biometryCapability,
    togglePinNote,
    updateSettings,
    setupPinLock,
    disablePinLock,
    setBiometricLock,
    lockAppNow,
    themePreference,
    setThemePreference,
    exportBackup,
    exportEncryptedBackup,
    importBackup,
    syncCloudTwoWay,
    signOutCloud,
    deleteCloudAccount,
    loadSampleDay,
    eraseAllData,
    copyNoteSecret,
    prefillCapture,
  } = useNisVoice();

  const activeCurrency = snapshot.settings.currency ?? "INR";

  const [subTab, setSubTab] = useState<VaultSubTab>("notes");
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleNoteCount, setVisibleNoteCount] = useState(35);

  // Security & Backup states
  const [pinDraft, setPinDraft] = useState("");
  const [pinConfirmDraft, setPinConfirmDraft] = useState("");
  const [pinSetupStep, setPinSetupStep] = useState<"enter" | "confirm">("enter");
  const [pinBioOpt, setPinBioOpt] = useState(true);
  const [pinError, setPinError] = useState<string | null>(null);
  const [showDisablePinBox, setShowDisablePinBox] = useState(false);
  const [disablePinDraft, setDisablePinDraft] = useState("");
  const [showPlainExportPinBox, setShowPlainExportPinBox] = useState(false);
  const [showPlainExportWarnBox, setShowPlainExportWarnBox] = useState(false);
  const [plainExportPin, setPlainExportPin] = useState("");
  const [geminiDraft, setGeminiDraft] = useState(snapshot.settings.geminiApiKey);
  const [syncPassDraft, setSyncPassDraft] = useState(
    snapshot.settings.cloudSyncPassphrase ?? ""
  );
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<string | null>(null);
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

  const searchResults = useMemo(() => {
    const effectiveQuery = selectedTag ? `#${selectedTag} ${query}`.trim() : query;
    const raw = searchSnapshotVault(snapshot, effectiveQuery);
    if (selectedTag && query.trim()) {
      const q = query.trim().toLowerCase();
      return {
        ...raw,
        notes: snapshot.notes
          .filter(
            (n) =>
              n.tags.includes(selectedTag) &&
              n.content.toLowerCase().includes(q)
          )
          .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
      };
    }
    if (selectedTag) {
      return {
        ...raw,
        notes: snapshot.notes
          .filter((n) => n.tags.includes(selectedTag))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
      };
    }
    return raw;
  }, [snapshot, query, selectedTag]);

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
    <div className="space-y-4 pb-4" data-testid="vault-screen">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-[-0.03em] text-[#111315] dark:text-[#F3F4F6]">
            Vault
          </h1>
          <p className="text-[12px] text-[#575F6B] dark:text-slate-400">
            Private codes, offline search &amp; AES-256 backups
          </p>
        </div>

        {snapshot.settings.lockEnabled && (
          <button
            type="button"
            onClick={lockAppNow}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3.5 py-2 text-[11px] font-semibold text-[#111315] dark:text-[#F3F4F6] active:scale-95"
          >
            <Lock className="h-3 w-3 text-[#1648F5] dark:text-[#4D78FF]" />
            Lock
          </button>
        )}
      </header>

      {/* 3-State Security Posture Bar */}
      <section className="grid grid-cols-3 divide-x divide-[#E4E6EB] dark:divide-white/[0.08] rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] chassis-shadow">
        <div className="px-3 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            Screen Blur
          </p>
          <p
            className={`font-mono-num mt-0.5 text-[14px] font-bold ${
              snapshot.settings.privacyScreenEnabled
                ? "text-[#15803D] dark:text-emerald-400"
                : "text-amber-700 dark:text-amber-300"
            }`}
          >
            {snapshot.settings.privacyScreenEnabled ? "On" : "Off"}
          </p>
        </div>

        <div className="px-3 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            App Lock
          </p>
          <p
            className={`font-mono-num mt-0.5 text-[14px] font-bold ${
              snapshot.settings.lockEnabled
                ? "text-[#1648F5] dark:text-[#4D78FF]"
                : "text-[#575F6B] dark:text-slate-300"
            }`}
          >
            {snapshot.settings.lockEnabled ? "Active" : "Off"}
          </p>
        </div>

        <div className="px-3 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            Backup
          </p>
          <p className="font-mono-num mt-0.5 truncate text-[14px] font-bold text-[#111315] dark:text-[#F3F4F6]">
            {syncStatus.email ? "Cloud" : "Local"}
          </p>
        </div>
      </section>

      {/* Notes & Search | Security & Backup Segmented Switcher */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-1">
        {(
          [
            { id: "notes", label: `Notes & Search (${snapshot.notes.length})` },
            { id: "security", label: "Security & Backup" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[44px] rounded-lg py-2 text-[11px] font-semibold ${
              subTab === tab.id
                ? "bg-[#111315] dark:bg-[#2554EB] text-white"
                : "text-[#575F6B] dark:text-slate-400"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === "notes" ? (
        <div className="space-y-3">
          {/* Search Input */}
          <div className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3.5 chassis-shadow">
            <Search className="h-4 w-4 shrink-0 text-[#575F6B] dark:text-slate-400" />
            <input
              type="search"
              aria-label="Search vault notes, codes, expenses, and friends"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleNoteCount(35);
              }}
              placeholder="Search gate codes, notes, expenses, friends..."
              className="min-h-[44px] w-full rounded-md bg-transparent text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1648F5] dark:focus-visible:ring-[#7FA2FF]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setVisibleNoteCount(35);
                }}
                className="inline-flex min-h-[44px] min-w-[44px] -mr-2 items-center justify-center rounded-full text-[#575F6B] hover:text-[#111315] dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Tag Filter Pills */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setSelectedTag(null);
                  setVisibleNoteCount(35);
                }}
                className={`min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-[11px] font-semibold transition ${
                  selectedTag === null
                    ? "bg-[#111315] dark:bg-[#2554EB] text-white"
                    : "border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#575F6B] dark:text-slate-300"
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
                  className={`min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-[11px] font-semibold transition ${
                    selectedTag === tag
                      ? "bg-[#1648F5] dark:bg-[#2554EB] text-white"
                      : "border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#575F6B] dark:text-slate-300"
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          {/* Notes List */}
          {searchResults.notes.length === 0 && !hasQuery ? (
            <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-6 text-center chassis-shadow">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#1648F5]/10 text-[#1648F5] dark:text-[#4D78FF]">
                <Bookmark className="h-5 w-5" />
              </div>
              <p className="font-display text-[15px] font-bold">
                Your offline memory vault is empty
              </p>
              <p className="mt-1 text-[12px] text-[#575F6B] dark:text-slate-400">
                Save Wi-Fi passphrases, gate codes, or quick ideas with #tags.
              </p>
              <button
                type="button"
                onClick={() => prefillCapture("Gate code 4491 #home")}
                className="mt-3.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-4 py-2.5 text-[12px] font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Gate Code Note
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {searchResults.notes.slice(0, visibleNoteCount).map((note) => {
                const isCopied = copiedId === note.id;
                return (
                  <article
                    key={note.id}
                    className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-medium leading-relaxed text-[#111315] dark:text-[#F3F4F6] break-words">
                        {note.content}
                      </p>
                      {note.pinned && (
                        <span className="shrink-0 rounded-full bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]">
                          Pinned
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E4E6EB] dark:border-white/[0.08]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {note.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-md bg-[#F4F5F6] dark:bg-[#0D0E11] px-2 py-0.5 text-[10px] font-semibold text-[#575F6B] dark:text-slate-300"
                          >
                            #{t}
                          </span>
                        ))}
                        <span className="font-mono-num text-[10px] text-[#575F6B] dark:text-slate-400">
                          {formatShortTimestamp(note.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyNote(note.id, note.content)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 py-2 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3 text-[#15803D]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={note.pinned ? "Unpin note" : "Pin note"}
                          aria-pressed={note.pinned}
                          onClick={() => void togglePinNote(note.id)}
                          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg ${
                            note.pinned
                              ? "text-[#1648F5] dark:text-[#4D78FF]"
                              : "text-[#575F6B] dark:text-slate-300"
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        {onEditNote && (
                          <button
                            type="button"
                            aria-label="Edit note"
                            onClick={() => onEditNote(note)}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
              {searchResults.notes.length > visibleNoteCount && (
                <button
                  type="button"
                  data-testid="vault-load-more-notes"
                  onClick={() => setVisibleNoteCount((c) => c + 35)}
                  className="min-h-[44px] w-full rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] py-2.5 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF] chassis-shadow"
                >
                  Show {Math.min(35, searchResults.notes.length - visibleNoteCount)} more notes (
                  {searchResults.notes.length - visibleNoteCount} remaining)
                </button>
              )}
            </div>
          )}

          {/* Cross-Workspace Other Matches when searching */}
          {hasQuery &&
            (searchResults.spends.length > 0 ||
              searchResults.ious.length > 0 ||
              searchResults.reminders.length > 0) && (
              <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                  Other Matches Across Ledger ({searchResults.spends.length + searchResults.ious.length + searchResults.reminders.length})
                </p>
                <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08] text-[12px]">
                  {searchResults.spends.slice(0, 20).map((s) => (
                    <div key={s.id} className="flex justify-between py-2">
                      <span className="font-medium truncate">{s.title}</span>
                      <span className="font-mono-num font-semibold">
                        {formatMoney(s.amount, s.currency ?? activeCurrency)}
                      </span>
                    </div>
                  ))}
                  {searchResults.ious.slice(0, 20).map((i) => (
                    <div key={i.id} className="flex justify-between py-2">
                      <span className="font-medium truncate">
                        {i.person} · {i.note || "Split"}
                      </span>
                      <span className="font-mono-num font-semibold text-[#1648F5] dark:text-[#4D78FF]">
                        {formatMoney(i.amount, i.currency ?? activeCurrency)}
                      </span>
                    </div>
                  ))}
                  {searchResults.reminders.slice(0, 20).map((r) => (
                    <div key={r.id} className="flex justify-between py-2">
                      <span className="font-medium truncate">{r.title}</span>
                      <span className="text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                        {r.kind}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Security & Privacy Guard Card */}
          <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-3.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#1648F5] dark:text-[#4D78FF]" />
              <h2 className="text-[13px] font-bold">Security &amp; Privacy Guard</h2>
            </div>

            <div className="flex items-center justify-between gap-3 py-1">
              <div>
                <p className="text-[13px] font-medium">
                  Screen Blur
                </p>
                <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                  Hides ledger when switching apps
                </p>
              </div>
              <SwissSwitch
                checked={snapshot.settings.privacyScreenEnabled}
                label="Toggle Screen Shield"
                onToggle={(next) =>
                  void updateSettings({ privacyScreenEnabled: next })
                }
              />
            </div>

            <div className="border-t border-[#E4E6EB] dark:border-white/[0.08] pt-3 space-y-2.5">
              {snapshot.settings.lockEnabled ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-[#15803D] dark:text-emerald-400">
                        PIN Vault Lock Active
                      </p>
                      <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                        Salted PBKDF2-SHA256 verification enabled
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={lockAppNow}
                        className="min-h-[44px] rounded-lg border border-[#E4E6EB] dark:border-white/10 px-3 py-2 text-[11px] font-semibold"
                      >
                        Lock Now
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDisablePinBox((v) => !v)}
                        className="min-h-[44px] rounded-lg border border-[#C81E1E]/30 px-3 py-2 text-[11px] font-semibold text-[#C81E1E] dark:text-red-400"
                      >
                        Disable
                      </button>
                    </div>
                  </div>

                  {showDisablePinBox && (
                    <div className="space-y-2 rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-3">
                      <p className="text-[11px] font-semibold">
                        Verify current PIN to remove Vault encryption lock:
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
                          className="font-mono-num min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-2 text-[12px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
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
                          className="min-h-[44px] rounded-lg bg-[#C81E1E] px-3.5 py-2 text-[11px] font-semibold text-white"
                        >
                          Confirm Disable
                        </button>
                      </div>
                    </div>
                  )}

                  {biometricAvailable ? (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[12px] font-medium">
                        {biometryCapability.label} Unlock
                      </span>
                      <SwissSwitch
                        checked={
                          snapshot.settings.biometricLockEnabled &&
                          snapshot.settings.biometricMethod !== "face"
                        }
                        label={`Toggle ${biometryCapability.label} Unlock`}
                        onToggle={(next) => void setBiometricLock(next)}
                      />
                    </div>
                  ) : biometryCapability.weakOnly ? (
                    <p className="text-[11px] text-[#575F6B] dark:text-slate-400 pt-1">
                      Biometric unlock is unavailable on this device because it only supports Class 2 (non-hardware-backed) biometrics. Device PIN unlock is required to protect your vault key.
                    </p>
                  ) : null}

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[12px] font-medium">Auto-Lock Timer</span>
                    <div className="inline-flex rounded-lg bg-[#F4F5F6] dark:bg-[#0D0E11] p-0.5">
                      {(
                        [
                          { sec: 0, label: "Now" },
                          { sec: 30, label: "30s" },
                          { sec: 120, label: "2m" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.sec}
                          type="button"
                          onClick={() =>
                            void updateSettings({ autoLockGraceSeconds: opt.sec })
                          }
                          className={`min-h-[44px] rounded-md px-3 py-2 text-[11px] font-semibold transition ${
                            (snapshot.settings.autoLockGraceSeconds ?? 0) === opt.sec
                              ? "bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] shadow-xs"
                              : "text-[#575F6B] dark:text-slate-400"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-[12px] font-medium">
                    {pinSetupStep === "enter"
                      ? "Set 4–8 Digit Vault PIN (Step 1 of 2)"
                      : "Confirm 4–8 Digit Vault PIN (Step 2 of 2)"}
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
                        className="font-mono-num min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => void handleEnablePin()}
                        className="min-h-[44px] shrink-0 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-3 min-[320px]:px-4 py-2 text-[12px] font-semibold text-white"
                      >
                        Next
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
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
                          className="font-mono-num min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPinConfirmDraft("");
                            setPinError(null);
                            setPinSetupStep("enter");
                          }}
                          className="min-h-[44px] shrink-0 rounded-xl border border-[#E4E6EB] dark:border-white/10 px-3 py-2 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleEnablePin()}
                          className="min-h-[44px] shrink-0 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-3 min-[320px]:px-4 py-2 text-[12px] font-semibold text-white"
                        >
                          Enable Lock
                        </button>
                      </div>
                    </div>
                  )}
                  {biometricAvailable ? (
                    <label className="flex min-h-[44px] items-center gap-2 text-[11px] text-[#575F6B] dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={pinBioOpt}
                        onChange={(e) => setPinBioOpt(e.target.checked)}
                        className="h-5 w-5 accent-[#1648F5]"
                      />
                      Also allow {biometryCapability.label} unlock
                    </label>
                  ) : biometryCapability.weakOnly ? (
                    <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                      Biometric unlock unavailable: this device lacks Class 3 hardware-backed biometrics, so Device PIN unlock is required.
                    </p>
                  ) : null}
                  {pinError && (
                    <p
                      role="alert"
                      className="text-[11px] font-medium text-[#C81E1E] dark:text-red-400"
                    >
                      {pinError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Optional Google Cloud Sync Card */}
          <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {syncStatus.email ? (
                  <Cloud className="h-4 w-4 text-[#15803D] dark:text-emerald-400" />
                ) : (
                  <CloudOff className="h-4 w-4 text-[#575F6B] dark:text-slate-400" />
                )}
                <h2 className="text-[13px] font-bold">Optional Google Cloud Sync</h2>
              </div>
              <span className="rounded-full bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-0.5 text-[10px] font-semibold text-[#575F6B] dark:text-slate-300">
                {syncStatus.email ? syncStatus.email : syncStatus.configured ? "Ready" : "Local-Only"}
              </span>
            </div>

            {(syncStatus.configured || syncStatus.email) && (
              <div className="flex gap-2">
                <input
                  type="password"
                  aria-label="E2EE sync passphrase"
                  value={syncPassDraft}
                  onChange={(e) => setSyncPassDraft(e.target.value)}
                  placeholder="E2EE Sync Passphrase (min 8 chars)"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[12px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const cleanKey = syncPassDraft.trim();
                    if (cleanKey.length > 0 && cleanKey.length < 8) {
                      const msg = "E2EE sync passphrase must be at least 8 characters.";
                      setSyncMessage(msg);
                      return;
                    }
                    setSyncMessage(null);
                    await updateSettings(
                      { cloudSyncPassphrase: cleanKey },
                      cleanKey ? "Sync passphrase saved" : "Sync passphrase cleared"
                    );
                  }}
                  className="min-h-[44px] rounded-xl border border-[#E4E6EB] dark:border-white/10 px-3.5 py-2 text-[11px] font-semibold"
                >
                  Save Key
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSyncAction()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-3.5 py-2 text-[12px] font-semibold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {syncStatus.email ? "Sync E2EE Now" : "Sign in with Google"}
              </button>
              {syncStatus.email && (
                <button
                  type="button"
                  onClick={() => void signOutCloud()}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 px-3.5 py-2 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              )}
            </div>

            {syncStatus.email && (
              <div className="flex items-center justify-between pt-1 border-t border-[#E4E6EB] dark:border-white/[0.08]">
                <span className="text-[11px] text-[#575F6B] dark:text-slate-400">
                  Cloud Sync Account
                </span>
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
                    className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-bold text-[#C81E1E] dark:text-red-400"
                  >
                    Confirm Delete Cloud Account
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAccount(true)}
                    className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-semibold text-[#C81E1E] dark:text-red-400"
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
                className="text-[11px] text-[#575F6B] dark:text-slate-300"
              >
                {syncMessage}
              </p>
            )}
          </section>

          {/* Appearance & Alerts */}
          <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-3">
            <h2 className="text-[13px] font-bold">Appearance &amp; Alerts</h2>

            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-1">
              {(["system", "light", "dark"] as ThemePreference[]).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  onClick={() => setThemePreference(pref)}
                  className={`min-h-[44px] rounded-lg py-2 text-[11px] font-semibold capitalize transition ${
                    themePreference === pref
                      ? "bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] shadow-xs"
                      : "text-[#575F6B] dark:text-slate-400"
                  }`}
                >
                  {pref}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[12px] font-medium">Haptic Feedback</span>
              <SwissSwitch
                checked={snapshot.settings.hapticsEnabled}
                label="Toggle Haptic Feedback"
                onToggle={(next) => void updateSettings({ hapticsEnabled: next })}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium">
                48h / 12h Pre-Alarms
              </span>
              <SwissSwitch
                checked={snapshot.settings.notificationsEnabled}
                label="Toggle Pre-Alarms"
                onToggle={(next) =>
                  void updateSettings({ notificationsEnabled: next })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium">
                Auto-Clear Copied Secrets (30s)
              </span>
              <SwissSwitch
                checked={(snapshot.settings.clipboardClearSeconds ?? 30) > 0}
                label="Toggle Auto-Clear Copied Secrets"
                onToggle={(next) =>
                  void updateSettings({ clipboardClearSeconds: next ? 30 : 0 })
                }
              />
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 pt-1 border-t border-[#E4E6EB] dark:border-white/[0.08]">
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                  Currency
                </span>
                <select
                  aria-label="Preferred Currency"
                  value={activeCurrency}
                  onChange={(e) =>
                    void updateSettings({
                      currency: e.target.value as SupportedCurrency,
                    })
                  }
                  className="min-h-[44px] w-full rounded-lg border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2 text-[12px] font-medium"
                >
                  {(Object.keys(CURRENCY_META) as SupportedCurrency[]).map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_META[code].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
                  Voice Language
                </span>
                <select
                  aria-label="Voice Recognition Language"
                  value={snapshot.settings.speechLocale ?? "en-IN"}
                  onChange={(e) =>
                    void updateSettings({
                      speechLocale: e.target.value as SupportedSpeechLocale,
                    })
                  }
                  className="min-h-[44px] w-full rounded-lg border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2 text-[12px] font-medium"
                >
                  {SPEECH_LOCALE_OPTIONS.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* Custom AI Key (Gemini) */}
          <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-2.5">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#1648F5] dark:text-[#4D78FF]" />
              <h2 className="text-[13px] font-bold">Custom AI Key (Gemini)</h2>
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                aria-label="Gemini API key"
                value={geminiDraft}
                onChange={(e) => setGeminiDraft(e.target.value)}
                placeholder="AIza... (kept only in IndexedDB)"
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[12px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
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
                className="min-h-[44px] shrink-0 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-3.5 min-[320px]:px-4 py-2 text-[12px] font-semibold text-white"
              >
                Save
              </button>
            </div>
          </section>

          {/* Encrypted .nisvault & JSON Backups */}
          <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4 chassis-shadow space-y-3">
            <h2 className="text-[13px] font-bold">
              Encrypted .nisvault &amp; JSON Backups
            </h2>

            <input
              type="password"
              aria-label="Vault passphrase for AES-256 export"
              value={backupPassphrase}
              onChange={(e) => setBackupPassphrase(e.target.value)}
              placeholder="Vault passphrase for AES-256 export"
              className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3 py-2 text-[12px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
            />

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  if (backupPassphrase.trim().length < 8) {
                    setImportError("Passphrase must be at least 8 characters for AES-256 export.");
                    return;
                  }
                  void exportEncryptedBackup(backupPassphrase.trim());
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-3 py-2.5 text-[12px] font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Encrypted Backup (.nisvault)
              </button>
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
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E4E6EB] dark:border-white/10 px-3 py-2 text-[11px] font-medium text-[#575F6B] dark:text-slate-300"
              >
                <Download className="h-3 w-3" />
                Export Unencrypted JSON
              </button>
            </div>

            {showPlainExportWarnBox && !snapshot.settings.lockEnabled && (
              <div
                role="region"
                aria-label="Plaintext export security warning"
                className="space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3"
              >
                <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  Unencrypted Plaintext Warning: this JSON file is NOT encrypted and exposes all Vault notes, expenses, and split IOUs in readable text. Prefer Encrypted Backup (.nisvault) for sharing or cloud storage.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPlainExportWarnBox(false)}
                    className="min-h-[44px] flex-1 rounded-lg border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-2 text-[11px] font-semibold text-[#575F6B] dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setShowPlainExportWarnBox(false);
                      await exportBackup();
                    }}
                    className="min-h-[44px] flex-1 rounded-lg bg-[#9A5B00] px-3 py-2 text-[11px] font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Unencrypted JSON Anyway
                  </button>
                </div>
              </div>
            )}

            {showPlainExportPinBox && snapshot.settings.lockEnabled && (
              <div className="space-y-2 rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-3">
                <p className="text-[11px] font-semibold">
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
                    className="font-mono-num min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-2 text-[12px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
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
                    className="min-h-[44px] rounded-lg border border-transparent bg-[#111315] dark:bg-[#2554EB] px-3.5 py-2 text-[11px] font-semibold text-white"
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
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#757C87] dark:border-white/25 py-2.5 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300"
            >
              <Upload className="h-3.5 w-3.5" />
              Import .nisvault / .json Backup
            </button>

            {pendingEncryptedRaw && (
              <div className="space-y-2 rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-3">
                <p className="text-[11px] font-semibold">
                  Enter passphrase to decrypt backup:
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    aria-label="Backup decryption passphrase"
                    value={importPassphrase}
                    onChange={(e) => setImportPassphrase(e.target.value)}
                    placeholder="Passphrase"
                    className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-2 text-[12px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDecryptAndImport()}
                    className="min-h-[44px] rounded-lg border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-3.5 py-2 text-[11px] font-semibold text-white"
                  >
                    Unlock
                  </button>
                </div>
              </div>
            )}

            {importError && (
              <p
                role="alert"
                className="text-[11px] font-medium text-[#C81E1E] dark:text-red-400"
              >
                {importError}
              </p>
            )}
          </section>

          {/* Bottom 3-Column Utility Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void loadSampleDay()}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] py-3 text-[11px] font-semibold text-[#1648F5] dark:text-[#4D78FF] chassis-shadow"
            >
              <Sparkles className="h-4 w-4" />
              Demo Day
            </button>

            <button
              type="button"
              onClick={onOpenPrivacy}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] py-3 text-[11px] font-semibold text-[#111315] dark:text-[#F3F4F6] chassis-shadow"
            >
              <FileText className="h-4 w-4" />
              Privacy Policy
            </button>

            {confirmErase ? (
              <button
                type="button"
                onClick={async () => {
                  setConfirmErase(false);
                  await eraseAllData();
                  resetSecretDrafts();
                }}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#C81E1E] py-3 text-[11px] font-semibold text-white shadow-xs"
              >
                <Trash2 className="h-4 w-4" />
                Confirm Wipe
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmErase(true)}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] py-3 text-[11px] font-semibold text-[#C81E1E] dark:text-red-400 chassis-shadow"
              >
                <Trash2 className="h-4 w-4" />
                Erase Data
              </button>
            )}
          </div>

          <nav
            aria-label="Legal and account deletion links"
            className="flex flex-wrap items-center justify-center gap-4 pt-1"
          >
            <Link
              href="/terms/"
              className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
            >
              Terms of Service
            </Link>
            <Link
              href="/delete-account/"
              className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
            >
              Data &amp; Account Deletion
            </Link>
          </nav>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, BatteryCharging, ChevronRight, KeyRound, Upload, X } from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { ToggleSwitch } from "@/components/nisvoice/SettingsControls";
import { FlatListRow, SegmentedControl } from "@/components/nisvoice/shared";
import {
  SPEECH_LOCALE_OPTIONS,
  type SupportedSpeechLocale,
} from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";
import { hideMobileKeyboard } from "@/lib/nisvoice/use-mobile-keyboard";

export interface AdvancedSettingsSheetProps {
  open: boolean;
  onBack: () => void;
  onClose: () => void;
  focusSection?: "ai-parsing";
  onReplayWalkthrough?: () => void;
}

export function AdvancedSettingsSheet({
  open,
  onBack,
  onClose,
  focusSection,
  onReplayWalkthrough,
}: AdvancedSettingsSheetProps) {
  if (!open) return null;
  return (
    <AdvancedSettingsSheetInner
      onBack={onBack}
      onClose={onClose}
      focusSection={focusSection}
      onReplayWalkthrough={onReplayWalkthrough}
    />
  );
}

function AdvancedSettingsSheetInner({
  onBack,
  onClose,
  focusSection,
  onReplayWalkthrough,
}: Omit<AdvancedSettingsSheetProps, "open">) {
  const {
    snapshot,
    updateSettings,
    openBatteryWhitelistSettings,
    exportBackup,
    importBackup,
    hasDemoData,
    loadSampleDay,
    clearDemoData,
  } = useNisVoice();

  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const geminiInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [geminiDraft, setGeminiDraft] = useState(snapshot.settings.geminiApiKey);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<string | null>(
    null
  );
  const [importPassphrase, setImportPassphrase] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [showPlainExportWarnBox, setShowPlainExportWarnBox] = useState(false);
  const [showPlainExportPinBox, setShowPlainExportPinBox] = useState(false);
  const [plainExportPin, setPlainExportPin] = useState("");

  useEffect(() => {
    if (focusSection === "ai-parsing") {
      geminiInputRef.current?.scrollIntoView({ block: "center" });
      geminiInputRef.current?.focus();
    }
  }, [focusSection]);

  const handleSaveGeminiKey = () => {
    const cleanGeminiKey = geminiDraft.trim();
    void hideMobileKeyboard();
    void updateSettings(
      { geminiApiKey: cleanGeminiKey },
      cleanGeminiKey ? "Gemini key saved locally" : "Gemini key cleared"
    );
  };

  const handleClearGeminiKey = () => {
    setGeminiDraft("");
    void updateSettings({ geminiApiKey: "" }, "Gemini key cleared");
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
    const res = await importBackup(text, importMode);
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
    const res = await importBackup(
      pendingEncryptedRaw,
      importMode,
      importPassphrase
    );
    if (res.ok) {
      void hideMobileKeyboard();
      setPendingEncryptedRaw(null);
      setImportPassphrase("");
    } else {
      setImportError(res.error ?? "Incorrect passphrase.");
    }
  };

  const handlePlaintextExportWithPin = async () => {
    const ok = await exportBackup(plainExportPin.trim());
    if (ok) {
      void hideMobileKeyboard();
      setPlainExportPin("");
      setShowPlainExportPinBox(false);
    }
  };

  const hasSavedGeminiKey = Boolean(snapshot.settings.geminiApiKey.trim());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Advanced Settings"
      data-testid="advanced-settings-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[95dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-5 pt-4 pb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Settings"
              className="nv-icon-btn shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-[19px] font-bold tracking-[-0.02em]">
                Advanced
              </h2>
              <p className="nv-meta-quiet truncate">
                AI parsing, language, battery, backups &amp; haptics
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close advanced settings"
            className="nv-icon-btn shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-6">
          {/* 1. AI & Parsing */}
          <section className="space-y-2" aria-label="AI and Parsing">
            <p className="nv-label-quiet px-1">AI &amp; Parsing</p>
            <FlatListRow
              divider={false}
              className="px-1"
              leading={
                <KeyRound className="h-4 w-4 text-[var(--nv-accent-ink)]" />
              }
              title={
                <label htmlFor="nv-adv-gemini-key" className="cursor-pointer">
                  Custom AI Key (Gemini)
                </label>
              }
              subtitle="Optional · stored only on this device"
            />
            <div className="px-1 space-y-2">
              <div className="flex gap-2">
                <input
                  id="nv-adv-gemini-key"
                  ref={geminiInputRef}
                  type="password"
                  enterKeyHint="done"
                  aria-label="Gemini API key"
                  value={geminiDraft}
                  onChange={(e) => setGeminiDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSaveGeminiKey();
                    }
                  }}
                  placeholder="AIza... (stored only on this device)"
                  className="nv-input min-w-0 flex-1 px-3 py-2 text-[13px]"
                />
                <button
                  type="button"
                  onClick={handleSaveGeminiKey}
                  className="nv-btn-secondary shrink-0 px-4 text-[12px] text-[var(--nv-accent-ink)]"
                >
                  Save
                </button>
                {hasSavedGeminiKey && (
                  <button
                    type="button"
                    onClick={handleClearGeminiKey}
                    aria-label="Clear Gemini API key"
                    className="nv-btn-tertiary shrink-0 px-2.5 text-[12px] text-[var(--nv-muted)]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="nv-meta-quiet leading-relaxed">
                NisVoice works fully offline without this. Adding your own key
                only improves recognition of unusual phrasing — most people never
                need it.
              </p>
              <p className="nv-meta-quiet leading-relaxed">
                When enabled, NisVoice may make a small, targeted AI request only
                for complex sentences the offline parser can&apos;t fully
                understand (such as partial reimbursements). This uses your own
                API key and quota, and only happens when truly needed — not on
                every capture.
              </p>
            </div>
          </section>

          {/* 2. Voice Language */}
          <section className="space-y-1" aria-label="Voice Language">
            <p className="nv-label-quiet px-1 pb-1">Voice Language</p>
            <FlatListRow
              divider={false}
              className="px-1"
              title={
                <label htmlFor="nv-settings-speech" className="cursor-pointer">
                  Voice Language
                </label>
              }
              subtitle="Optional — Indian English default handles casual Hinglish"
              trailing={
                <select
                  id="nv-settings-speech"
                  aria-label="Voice Recognition Language"
                  value={snapshot.settings.speechLocale ?? "en-IN"}
                  onChange={(e) =>
                    void updateSettings({
                      speechLocale: e.target.value as SupportedSpeechLocale,
                    })
                  }
                  className="nv-input min-h-[44px] px-3 py-2 text-[13px] font-semibold max-w-[160px]"
                >
                  {SPEECH_LOCALE_OPTIONS.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              }
            />
            <p className="nv-meta-quiet px-1 leading-relaxed">
              Hinglish &amp; Hindi support is best-effort and depends on your OS
              speech recognizer and keyword matching — it won&apos;t catch every
              phrasing. Pick हिन्दी (IN) above if you primarily speak pure Hindi.
            </p>
          </section>

          {/* 3. Backups */}
          <section className="space-y-2" aria-label="Backups">
            <p className="nv-label-quiet px-1">Backups</p>
            <FlatListRow
              className="px-1"
              title="Restore Backup"
              subtitle={
                importMode === "merge"
                  ? "Merge imported entries with existing data"
                  : "Replace local data with imported backup"
              }
              trailing={
                <SegmentedControl
                  ariaLabel="Backup restore mode"
                  surface="sheet"
                  size="sm"
                  value={importMode}
                  onChange={setImportMode}
                  options={[
                    { id: "merge", label: "Merge" },
                    { id: "replace", label: "Replace" },
                  ]}
                  className="w-[144px]"
                />
              }
            />

            <div className="px-1 pt-1 space-y-2.5">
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
                      enterKeyHint="done"
                      aria-label="Backup decryption passphrase"
                      value={importPassphrase}
                      onChange={(e) => setImportPassphrase(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleDecryptAndImport();
                        }
                      }}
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
                    Unencrypted Plaintext Warning: this JSON file is NOT encrypted
                    and exposes all Vault notes, expenses, and Friend splits in
                    readable text. Prefer Encrypted Backup (.nisvault) for
                    sharing or cloud storage.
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
                      className="nv-btn-secondary flex-1 bg-[#8F5200] text-[12px] text-white"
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
                  <p className="text-[11px] leading-relaxed text-[var(--nv-warning)]">
                    Unencrypted JSON exposes all Vault notes, expenses, and
                    Friend splits in readable text.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      enterKeyHint="done"
                      aria-label="Current PIN for unencrypted export"
                      inputMode="numeric"
                      maxLength={8}
                      value={plainExportPin}
                      onChange={(e) => setPlainExportPin(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handlePlaintextExportWithPin();
                        }
                      }}
                      placeholder="Current PIN"
                      className="nv-input font-mono-num min-w-0 flex-1 bg-[var(--nv-surface-1)] px-3 py-2 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePlaintextExportWithPin()}
                      className="nv-btn-secondary px-3.5 text-[12px] text-[var(--nv-accent-ink)]"
                    >
                      Verify &amp; Export
                    </button>
                  </div>
                </div>
              )}
            </div>

            <p className="nv-meta-quiet px-1 leading-relaxed">
              To create an encrypted .nisvault backup, go to Vault → Lock &amp; Backups.
            </p>
          </section>

          {/* 4. Haptics */}
          <section className="space-y-1" aria-label="Haptics">
            <p className="nv-label-quiet px-1 pb-1">Haptics</p>
            <FlatListRow
              divider={false}
              className="px-1"
              title="Haptics"
              subtitle="Subtle touch feedback on save & settle"
              trailing={
                <ToggleSwitch
                  checked={snapshot.settings.hapticsEnabled}
                  label="Toggle Haptic Feedback"
                  onToggle={(next) =>
                    void updateSettings({ hapticsEnabled: next })
                  }
                />
              }
            />
          </section>

          {/* 5. Background Alerts */}
          <section className="space-y-1" aria-label="Background Alerts">
            <p className="nv-label-quiet px-1 pb-1">Background Alerts</p>
            <FlatListRow
              divider={false}
              className="px-1 rounded-[16px]"
              testId="advanced-battery-settings-btn"
              leading={
                <BatteryCharging className="h-4 w-4 text-[var(--nv-accent-ink)]" />
              }
              title="Allow Background Alerts"
              subtitle="On vivo, Oppo, Realme, Xiaomi & similar phones, allow background usage so scheduled alerts fire on time"
              trailing={
                <ChevronRight className="h-4 w-4 text-[var(--nv-muted)]" />
              }
              onClick={() => void openBatteryWhitelistSettings()}
            />
          </section>

          {/* 5. Sample Data */}
          <section className="space-y-1" aria-label="Sample Data">
            <p className="nv-label-quiet px-1 pb-1">Sample Data</p>
            <FlatListRow
              divider={false}
              className="px-1 rounded-[16px]"
              testId="advanced-load-sample-data-btn"
              title={
                hasDemoData
                  ? "Clear Demo Data"
                  : "Load Sample Data (for exploring the app)"
              }
              subtitle={
                hasDemoData
                  ? "Sample demo workspace is currently active — tap to clear demo entries only"
                  : "Adds tagged sample entries you can clear anytime"
              }
              trailing={
                <span
                  className={`text-[12px] font-semibold ${
                    hasDemoData
                      ? "text-[var(--nv-danger)]"
                      : "text-[var(--nv-accent-ink)]"
                  }`}
                >
                  {hasDemoData ? "Clear" : "Load"}
                </span>
              }
              onClick={async () => {
                if (hasDemoData) {
                  await clearDemoData();
                } else {
                  await loadSampleDay();
                }
                onClose();
              }}
            />
          </section>
          {/* 6. Walkthrough */}
          {onReplayWalkthrough && (
            <section className="space-y-1" aria-label="App Walkthrough">
              <p className="nv-label-quiet px-1 pb-1">Walkthrough</p>
              <FlatListRow
                divider={false}
                className="px-1 rounded-[16px]"
                testId="advanced-replay-walkthrough-btn"
                title="Replay Walkthrough"
                subtitle="View the quick overview of Capture, Schedule, Money & Vault"
                trailing={
                  <ChevronRight className="h-4 w-4 text-[var(--nv-muted)]" />
                }
                onClick={() => {
                  onClose();
                  onReplayWalkthrough();
                }}
              />
            </section>
          )}
        </div>

        <div className="shrink-0 px-5 pt-2 pb-3">
          <button
            type="button"
            onClick={onClose}
            className="nv-btn-primary w-full px-5 text-[14px]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

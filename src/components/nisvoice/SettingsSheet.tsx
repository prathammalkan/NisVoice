"use client";

import React, { useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { AdvancedSettingsSheet } from "@/components/nisvoice/AdvancedSettingsSheet";
import {
  useNisVoice,
  type ThemePreference,
} from "@/components/nisvoice/NisVoiceProvider";
import { ToggleSwitch } from "@/components/nisvoice/SettingsControls";
import { FlatListRow, SegmentedControl } from "@/components/nisvoice/shared";
import {
  CURRENCY_META,
  SPEECH_LOCALE_OPTIONS,
  type SupportedCurrency,
  type SupportedSpeechLocale,
} from "@/lib/nisvoice/types";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
}

const THEME_OPTIONS: ReadonlyArray<{ id: ThemePreference; label: string }> = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export function SettingsSheet({ open, onClose }: SettingsSheetProps) {
  if (!open) return null;
  return <SettingsSheetInner onClose={onClose} />;
}

function SettingsSheetInner({ onClose }: { onClose: () => void }) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  if (showAdvanced) {
    return (
      <AdvancedSettingsSheet
        open
        onBack={() => setShowAdvanced(false)}
        onClose={onClose}
      />
    );
  }

  return (
    <SettingsMainDialog
      onClose={onClose}
      onOpenAdvanced={() => setShowAdvanced(true)}
    />
  );
}

function SettingsMainDialog({
  onClose,
  onOpenAdvanced,
}: {
  onClose: () => void;
  onOpenAdvanced: () => void;
}) {
  const {
    snapshot,
    updateSettings,
    themePreference,
    setThemePreference,
  } = useNisVoice();
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);

  const activeCurrency = snapshot.settings.currency ?? "INR";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Settings"
      data-testid="settings-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="font-display text-[19px] font-bold tracking-[-0.02em]">
              Settings
            </h2>
            <p className="nv-meta-quiet">
              Appearance, currency, voice language &amp; alerts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-6">
          {/* 1. Appearance */}
          <section className="space-y-2.5">
            <p className="nv-label-quiet px-1">Appearance</p>
            <FlatListRow
              divider={false}
              className="px-1 py-1"
              title="Theme"
              subtitle="Match system or choose light or dark"
            />
            <SegmentedControl
              ariaLabel="Theme"
              surface="sheet"
              value={themePreference}
              onChange={setThemePreference}
              options={THEME_OPTIONS}
            />
          </section>

          {/* 2. Currency & Language */}
          <section className="space-y-1">
            <p className="nv-label-quiet px-1 pb-1">Currency &amp; Language</p>
            <FlatListRow
              className="px-1"
              title={
                <label htmlFor="nv-settings-currency" className="cursor-pointer">
                  Currency
                </label>
              }
              subtitle="Default for new captures and totals"
              trailing={
                <select
                  id="nv-settings-currency"
                  aria-label="Preferred Currency"
                  value={activeCurrency}
                  onChange={(e) =>
                    void updateSettings({
                      currency: e.target.value as SupportedCurrency,
                    })
                  }
                  className="nv-input min-h-[44px] px-3 py-2 text-[13px] font-semibold"
                >
                  {(Object.keys(CURRENCY_META) as SupportedCurrency[]).map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_META[code].label}
                    </option>
                  ))}
                </select>
              }
            />

            <FlatListRow
              divider={false}
              className="px-1"
              title={
                <label htmlFor="nv-settings-speech" className="cursor-pointer">
                  Voice Language
                </label>
              }
              subtitle="Speech recognition accent & locale"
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
          </section>

          {/* 3. Alerts */}
          <section className="space-y-1">
            <p className="nv-label-quiet px-1 pb-1">Alerts</p>
            <FlatListRow
              className="px-1"
              title="Haptics"
              subtitle="Subtle touch feedback on save & settle"
              trailing={
                <ToggleSwitch
                  checked={snapshot.settings.hapticsEnabled}
                  label="Toggle Haptic Feedback"
                  onToggle={(next) => void updateSettings({ hapticsEnabled: next })}
                />
              }
            />

            <FlatListRow
              divider={false}
              className="px-1"
              title="Pre-Alarms"
              subtitle="48h & 12h early warnings before due dates"
              trailing={
                <ToggleSwitch
                  checked={snapshot.settings.notificationsEnabled}
                  label="Toggle Pre-Alarms"
                  onToggle={(next) =>
                    void updateSettings({ notificationsEnabled: next })
                  }
                />
              }
            />
          </section>

          {/* 4. Advanced */}
          <section className="space-y-1">
            <FlatListRow
              divider={false}
              className="px-1 rounded-[16px]"
              testId="settings-advanced-row"
              title="Advanced"
              subtitle="AI key, voice language, backups & haptics"
              trailing={<ChevronRight className="h-4 w-4 text-[var(--nv-muted)]" />}
              onClick={onOpenAdvanced}
            />
          </section>

          <p className="px-1 text-[12px] text-[var(--nv-muted)]">
            App Lock, biometrics, Cloud Sync, AI key, and backups live under Vault → Lock &amp; Backups.
          </p>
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

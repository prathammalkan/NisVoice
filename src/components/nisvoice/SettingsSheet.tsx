"use client";

import React from "react";
import { X } from "lucide-react";
import {
  useNisVoice,
  type ThemePreference,
} from "@/components/nisvoice/NisVoiceProvider";
import { ToggleSwitch } from "@/components/nisvoice/SettingsControls";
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

export function SettingsSheet({ open, onClose }: SettingsSheetProps) {
  const {
    snapshot,
    updateSettings,
    themePreference,
    setThemePreference,
  } = useNisVoice();
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const activeCurrency = snapshot.settings.currency ?? "INR";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Settings"
      data-testid="settings-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] shadow-2xl overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between border-b border-[#E4E6EB] dark:border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-[17px] font-bold tracking-[-0.01em]">
              Settings
            </h2>
            <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
              Appearance, currency, voice language &amp; alerts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E4E6EB] dark:border-white/10 text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Theme */}
          <section className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
              Theme
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-1">
              {(["system", "light", "dark"] as ThemePreference[]).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  aria-pressed={themePreference === pref}
                  onClick={() => setThemePreference(pref)}
                  className={`min-h-[44px] rounded-lg border border-transparent py-2 text-[12px] font-semibold capitalize transition ${
                    themePreference === pref
                      ? "bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] shadow-xs"
                      : "text-[#575F6B] dark:text-slate-400"
                  }`}
                >
                  {pref}
                </button>
              ))}
            </div>
          </section>

          {/* Currency & Voice Language */}
          <section className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 pt-1 border-t border-[#E4E6EB] dark:border-white/[0.08]">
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
                className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2 text-[12px] font-medium"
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
                className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-2.5 py-2 text-[12px] font-medium"
              >
                {SPEECH_LOCALE_OPTIONS.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.label}
                  </option>
                ))}
              </select>
            </label>
          </section>

          {/* Haptics & Pre-Alarms */}
          <section className="space-y-2 pt-1 border-t border-[#E4E6EB] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium">Haptic Feedback</p>
                <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                  Subtle touch pulses on save &amp; settle
                </p>
              </div>
              <ToggleSwitch
                checked={snapshot.settings.hapticsEnabled}
                label="Toggle Haptic Feedback"
                onToggle={(next) => void updateSettings({ hapticsEnabled: next })}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium">48h / 12h Pre-Alarms</p>
                <p className="text-[11px] text-[#575F6B] dark:text-slate-400">
                  Early notifications before trials and due dates
                </p>
              </div>
              <ToggleSwitch
                checked={snapshot.settings.notificationsEnabled}
                label="Toggle Pre-Alarms"
                onToggle={(next) =>
                  void updateSettings({ notificationsEnabled: next })
                }
              />
            </div>
          </section>

          <p className="pt-1 border-t border-[#E4E6EB] dark:border-white/[0.08] text-[11px] text-[#575F6B] dark:text-slate-400">
            PIN lock, biometrics, Cloud Sync, AI key, and backups remain under Vault → Security &amp; Backup.
          </p>
        </div>

        <div className="shrink-0 border-t border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] py-2.5 text-[13px] font-semibold text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

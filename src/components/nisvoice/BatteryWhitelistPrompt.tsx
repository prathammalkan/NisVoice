"use client";

import React from "react";
import { BatteryCharging } from "lucide-react";

interface BatteryWhitelistPromptProps {
  onDismiss: () => void;
  onOpenSettings: () => void;
}

export function BatteryWhitelistPrompt({
  onDismiss,
  onOpenSettings,
}: BatteryWhitelistPromptProps) {
  return (
    <div
      role="region"
      aria-label="Battery optimization notice"
      data-testid="battery-whitelist-prompt"
      className="nv-fade-enter mb-3.5 rounded-[22px] bg-[var(--nv-surface-2)] p-4 space-y-3"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
          <BatteryCharging className="h-4 w-4" />
        </span>
        <p className="text-[13px] leading-relaxed text-[var(--nv-ink)] font-medium">
          Some phone brands (like vivo, Oppo, Realme, Xiaomi, and others) can
          stop alerts from firing in the background unless you allow it. Tap
          below to make sure your alerts always arrive on time.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          data-testid="dismiss-battery-prompt-btn"
          onClick={onDismiss}
          className="nv-btn-tertiary px-3.5 text-[12px]"
        >
          Maybe later
        </button>
        <button
          type="button"
          data-testid="open-battery-settings-btn"
          onClick={onOpenSettings}
          className="nv-btn-primary px-4 text-[12px]"
        >
          Open Battery Settings
        </button>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Settings } from "lucide-react";

export function ToggleSwitch({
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
        className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-200 ${
          checked
            ? "bg-[var(--nv-accent)]"
            : "bg-[#8B94A3] dark:bg-white/25"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-200 ease-[cubic-bezier(0.22,1.15,0.36,1)] ${
            checked ? "translate-x-[24px]" : "translate-x-[4px]"
          }`}
        />
      </span>
    </button>
  );
}

export function SettingsTriggerButton({ onClick }: { onClick?: () => void }) {
  if (!onClick) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open Settings"
      data-testid="open-settings-btn"
      className="nv-icon-btn"
    >
      <Settings className="h-4 w-4" strokeWidth={2} />
    </button>
  );
}

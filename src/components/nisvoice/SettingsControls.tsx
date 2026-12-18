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
        className={`relative inline-flex h-6 w-11 items-center rounded-full border border-transparent transition-colors ${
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

export function SettingsTriggerButton({ onClick }: { onClick?: () => void }) {
  if (!onClick) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open Settings"
      data-testid="open-settings-btn"
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#575F6B] dark:text-slate-300 hover:bg-[#F4F5F6] dark:hover:bg-white/5 active:scale-95"
    >
      <Settings className="h-4 w-4" />
    </button>
  );
}

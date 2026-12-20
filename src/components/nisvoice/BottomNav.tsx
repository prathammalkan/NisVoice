"use client";

import React from "react";
import { CalendarClock, Lock, Mic, Wallet } from "lucide-react";
import type { NisVoiceTab } from "@/components/nisvoice/NisVoiceProvider";
import { getSegmentedIndicatorStyle } from "@/components/nisvoice/shared";

interface BottomNavProps {
  activeTab: NisVoiceTab;
  onSelectTab: (tab: NisVoiceTab) => void;
  scheduleBadge?: number;
  splitsBadge?: number;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  scheduleBadge = 0,
  splitsBadge = 0,
}: BottomNavProps) {
  const tabs: Array<{
    id: NisVoiceTab;
    label: string;
    icon: typeof Mic;
    badge?: number;
    badgeTone?: "warning" | "accent";
  }> = [
    { id: "capture", label: "Capture", icon: Mic },
    {
      id: "today",
      label: "Schedule",
      icon: CalendarClock,
      badge: scheduleBadge > 0 ? scheduleBadge : undefined,
      badgeTone: "warning",
    },
    {
      id: "money",
      label: "Money",
      icon: Wallet,
      badge: splitsBadge > 0 ? splitsBadge : undefined,
      badgeTone: "accent",
    },
    { id: "vault", label: "Vault", icon: Lock },
  ];

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab)
  );
  const pillStyle = getSegmentedIndicatorStyle(activeIndex, tabs.length);

  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 w-full bg-[var(--nv-surface-1)]/92 backdrop-blur-md safe-bottom z-30"
    >
      <div className="mx-auto max-w-md px-3 py-1.5">
        <div className="relative grid grid-cols-4 rounded-full p-1">
          <span
            aria-hidden="true"
            data-testid="bottom-nav-active-pill"
            className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full bg-[var(--nv-accent-soft)] transition-transform duration-300 ease-[cubic-bezier(0.22,1.18,0.36,1)]"
            style={pillStyle}
          />

          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`nav-tab-${tab.id}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => onSelectTab(tab.id)}
                className={`nv-press relative z-10 flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-full py-1.5 px-1 transition-colors ${
                  isActive
                    ? "text-[var(--nv-accent-ink)]"
                    : "text-[var(--nv-muted)] hover:text-[var(--nv-ink)]"
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className="h-[19px] w-[19px]"
                    strokeWidth={isActive ? 2.2 : 1.85}
                  />
                  {tab.badge !== undefined && (
                    <span
                      data-testid={`nav-badge-${tab.id}`}
                      className={`font-mono-num absolute -top-1.5 left-4 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-semibold leading-none inline-flex items-center justify-center ring-2 ring-[var(--nv-surface-1)] ${
                        tab.badgeTone === "warning"
                          ? "bg-[#8F5200] text-white dark:bg-amber-400 dark:text-[#0B0D11]"
                          : "bg-[var(--nv-accent)] text-white"
                      }`}
                    >
                      {tab.badge > 99 ? "99+" : tab.badge}
                    </span>
                  )}
                </span>

                <span
                  className={`text-[11px] leading-none tracking-[-0.01em] ${
                    isActive ? "font-semibold" : "font-medium"
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

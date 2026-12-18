"use client";

import React from "react";
import { BellRing, IndianRupee, Mic, Shield } from "lucide-react";
import type { NisVoiceTab } from "@/components/nisvoice/NisVoiceProvider";

interface BottomNavProps {
  activeTab: NisVoiceTab;
  onSelectTab: (tab: NisVoiceTab) => void;
  radarBadge?: number;
  splitsBadge?: number;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  radarBadge = 0,
  splitsBadge = 0,
}: BottomNavProps) {
  const tabs: Array<{
    id: NisVoiceTab;
    label: string;
    icon: typeof Mic;
    badge?: number;
    badgeTone?: "amber" | "cobalt";
  }> = [
    { id: "capture", label: "Capture", icon: Mic },
    {
      id: "today",
      label: "Radar",
      icon: BellRing,
      badge: radarBadge > 0 ? radarBadge : undefined,
      badgeTone: "amber",
    },
    {
      id: "money",
      label: "Money",
      icon: IndianRupee,
      badge: splitsBadge > 0 ? splitsBadge : undefined,
      badgeTone: "cobalt",
    },
    { id: "vault", label: "Vault", icon: Shield },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 w-full border-t border-[#E4E6EB] dark:border-white/[0.09] bg-[#FFFFFF]/95 dark:bg-[#16181D]/95 backdrop-blur-md safe-bottom z-30"
    >
      <div className="mx-auto grid max-w-md grid-cols-4">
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
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 py-2 px-1 active:scale-95 ${
                isActive
                  ? "text-[#1648F5] dark:text-[#7FA2FF]"
                  : "text-[#575F6B] dark:text-slate-300 hover:text-[#111315] dark:hover:text-slate-100"
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-[2px] w-10 rounded-b-full bg-[#1648F5] dark:bg-[#7FA2FF]"
                />
              )}

              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.2 : 1.85} />
                {tab.badge !== undefined && (
                  <span
                    className={`font-mono-num absolute -top-2 left-5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-semibold leading-none inline-flex items-center justify-center text-white ring-2 ring-[#FFFFFF] dark:ring-[#16181D] ${
                      tab.badgeTone === "amber"
                        ? "bg-[#9A5B00] dark:bg-amber-400 dark:text-[#0D0E11]"
                        : "bg-[#1648F5] dark:bg-[#2554EB]"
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
    </nav>
  );
}

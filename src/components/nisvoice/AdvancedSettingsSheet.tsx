"use client";

import React from "react";
import { ArrowLeft, X } from "lucide-react";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

export interface AdvancedSettingsSheetProps {
  open: boolean;
  onBack: () => void;
  onClose: () => void;
}

export function AdvancedSettingsSheet({
  open,
  onBack,
  onClose,
}: AdvancedSettingsSheetProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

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
        className="nv-sheet-enter flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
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
                AI parsing, language, backups &amp; haptics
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
          <p className="nv-meta-quiet px-1">
            Advanced preferences and tools.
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

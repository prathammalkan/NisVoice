"use client";

import React from "react";
import { RotateCcw, X } from "lucide-react";

export interface UndoToastProps {
  message: string;
  canUndo?: boolean;
  onUndo?: () => void;
  onDismiss: () => void;
}

/**
 * Tonal floating toast with spring entrance and 5-second undo pill action.
 */
export function UndoToast({
  message,
  canUndo = false,
  onUndo,
  onDismiss,
}: UndoToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="undo-toast"
      className="nv-toast-enter fixed bottom-[90px] left-1/2 z-[60] w-[calc(100%-32px)] max-w-[416px] -translate-x-1/2 pointer-events-auto"
    >
      <div className="flex items-center justify-between gap-2.5 rounded-[22px] bg-[#181C24] dark:bg-[#252A36] px-4 py-2.5 text-[#F9FAFB]">
        <span className="text-[13px] font-medium truncate">{message}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {canUndo && onUndo && (
            <button
              type="button"
              data-testid="toast-undo-btn"
              onClick={onUndo}
              className="nv-press inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--nv-accent,#1648F5)] dark:bg-[var(--nv-accent,#2554EB)] px-3.5 py-2 text-[12px] font-semibold text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss toast"
            className="nv-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/10 text-white/85 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function ErrorPage({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("Route boundary caught error:", error?.message || "Unexpected route error");
  }, [error]);

  const handleRecover = () => {
    if (typeof retry === "function") {
      retry();
      return;
    }
    if (typeof reset === "function") {
      reset();
      return;
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  return (
    <main
      role="alert"
      className="flex min-h-dvh flex-col items-center justify-center bg-[var(--nv-canvas)] px-6 text-[var(--nv-ink)]"
    >
      <div className="w-full max-w-sm text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-[var(--nv-danger-soft)] text-[var(--nv-danger)]">
          <AlertTriangle className="h-6 w-6" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-[22px] font-bold tracking-[-0.02em]">
            Unable to load this view
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
            Something unexpected interrupted this view. Your locally saved data is unaffected.
          </p>
        </div>

        <div className="space-y-2 pt-2">
          <Link href="/" className="nv-btn-primary w-full text-[14px]">
            Return to Capture
          </Link>

          <button
            type="button"
            onClick={handleRecover}
            className="nv-btn-tertiary w-full text-[13px] text-[var(--nv-muted)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      </div>
    </main>
  );
}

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
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F5F6] dark:bg-[#0D0E11] px-6 text-[#111315] dark:text-[#F3F4F6]">
      <div
        role="alert"
        className="w-full max-w-sm rounded-3xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-6 text-center chassis-shadow space-y-4"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-red-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-[19px] font-bold tracking-[-0.02em]">
            Unable to load this view
          </h1>
          <p className="text-[13px] leading-relaxed text-[#575F6B] dark:text-slate-300">
            An unexpected interruption occurred. Your locally saved financial data is unaffected.
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={handleRecover}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[13px] font-semibold text-white active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E4E6EB] dark:border-white/10 px-4 py-2.5 text-[13px] font-semibold text-[#111315] dark:text-[#F3F4F6]"
          >
            Return to NisVoice
          </Link>
        </div>
      </div>
    </main>
  );
}

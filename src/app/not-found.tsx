import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";

export const metadata: Metadata = {
  title: "Page Not Found — NisVoice",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F5F6] dark:bg-[#0D0E11] px-6 text-[#111315] dark:text-[#F3F4F6]">
      <div className="w-full max-w-sm rounded-3xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-6 text-center chassis-shadow space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 text-[#1648F5] dark:text-[#7FA2FF]">
          <Shield className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400">
            404 · Route Unavailable
          </p>
          <h1 className="font-display text-[20px] font-bold tracking-[-0.02em]">
            Page not found
          </h1>
          <p className="text-[13px] leading-relaxed text-[#575F6B] dark:text-slate-300">
            The requested NisVoice route does not exist. Your encrypted local ledger and notes remain safely stored on this device.
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[13px] font-semibold text-white active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to NisVoice
          </Link>
          <div className="flex items-center justify-center gap-4 pt-1 text-[12px] font-semibold text-[#575F6B] dark:text-slate-400">
            <Link href="/privacy/" className="inline-flex min-h-[44px] items-center hover:text-[#111315] dark:hover:text-white">
              Privacy
            </Link>
            <Link href="/terms/" className="inline-flex min-h-[44px] items-center hover:text-[#111315] dark:hover:text-white">
              Terms
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";

export const metadata: Metadata = {
  title: "Page Not Found — NisVoice",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--nv-canvas)] px-6 text-[var(--nv-ink)]">
      <div className="w-full max-w-sm text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
          <Shield className="h-6 w-6" />
        </div>

        <div className="space-y-2">
          <p className="nv-label-quiet">404 · Route Unavailable</p>
          <h1 className="font-display text-[24px] font-bold tracking-[-0.02em]">
            Page not found
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
            That page doesn&apos;t exist. Your private on-device ledger and Vault notes remain intact.
          </p>
        </div>

        <div className="space-y-2 pt-2">
          <Link href="/" className="nv-btn-primary w-full text-[14px]">
            <ArrowLeft className="h-4 w-4" />
            Return to NisVoice
          </Link>

          <div className="flex items-center justify-center gap-3">
            <Link
              href="/privacy/"
              className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-muted)]"
            >
              Privacy
            </Link>
            <Link
              href="/terms/"
              className="nv-btn-tertiary px-3 text-[12px] text-[var(--nv-muted)]"
            >
              Terms
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

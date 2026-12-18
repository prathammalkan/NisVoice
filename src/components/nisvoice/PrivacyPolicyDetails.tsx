"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

const POLICY_SECTIONS = [
  {
    num: "01",
    title: "100% On-Device by Default",
    body: "All expenses, split IOUs, Radar alerts, Vault notes, and voice drop transcripts live strictly inside local IndexedDB storage on your phone. Zero background analytics or telemetry servers run at any time.",
  },
  {
    num: "02",
    title: "Voice Input & OS Speech Recognition",
    body: "NisVoice never stores audio recordings or operates its own speech server. When you tap Speak, speech-to-text is performed by your browser Web Speech API or your OS speech recognizer (Google Speech Services on Android / Chrome, or Apple Siri Dictation on iOS), which may transmit audio to that vendor under its privacy policy. Typing entries stays 100% offline with zero audio capture.",
  },
  {
    num: "03",
    title: "Hardware PIN & AES-256 Vault Encryption",
    body: "Device PINs are salted and hashed with 120,000 PBKDF2-SHA256 iterations and constant-time verified. Portable .nisvault backups use WebCrypto AES-256-GCM encryption controlled by your passphrase.",
  },
  {
    num: "04",
    title: "Optional Gemini BYOK AI Assist",
    body: "Offline multi-clause parsing works with zero keys. Gemini Flash is contacted only when you explicitly add your own API key in Vault and tap AI Split.",
  },
  {
    num: "05",
    title: "Optional Zero-Knowledge Cloud Sync",
    body: "Google + Supabase sync stays dormant until signed in. Before any item leaves your device, NisVoice encrypts the payload client-side with AES-256-GCM derived from your 8+ char E2EE sync passphrase and per-user salt, isolated by Postgres FORCE ROW LEVEL SECURITY.",
  },
  {
    num: "06",
    title: "Instant Wipe & Account Deletion",
    body: "You can wipe all on-device data in two taps inside Vault -> Security & Backup, tap Delete Cloud Account while signed in, or use the public /delete-account page from any browser (no login or app install needed) to submit a cloud data deletion request.",
  },
  {
    num: "07",
    title: "Data Controller & DPDP Grievance Officer",
    body: "Organisation: NisFlow · Data Controller & DPDP Grievance Officer: Pratham Malkan (Co-founder, NisFlow) · Email: prathammalkan04@gmail.com. Write to this address for access, correction, grievance redressal, or cloud account deletion requests under India's DPDP Act or other applicable privacy laws.",
  },
];

export function PrivacyPolicyDetails() {
  return (
    <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-5 chassis-shadow">
      <div className="flex items-center gap-2.5 border-b border-[#E4E6EB] dark:border-white/10 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#15803D]/10 dark:bg-emerald-500/15 text-[#15803D] dark:text-emerald-400">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#111315] dark:text-[#F3F4F6]">
            NisVoice Privacy Architecture
          </h1>
          <p className="text-[12px] text-[#575F6B] dark:text-slate-400">
            Zero-server execution · Verifiable local security
          </p>
        </div>
      </div>

      <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08]">
        {POLICY_SECTIONS.map((sec) => (
          <div key={sec.num} className="py-3.5 flex gap-3.5">
            <span className="font-mono-num shrink-0 pt-0.5 text-[11px] font-semibold text-[#1648F5] dark:text-[#4D78FF]">
              {sec.num}
            </span>
            <div>
              <h2 className="text-[13px] font-bold text-[#111315] dark:text-[#F3F4F6]">
                {sec.title}
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-[#575F6B] dark:text-slate-400">
                {sec.body}
              </p>
            </div>
          </div>
        ))}
      </div>

      <nav
        aria-label="Terms and deletion links"
        className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E6EB] dark:border-white/10 pt-3"
      >
        <Link
          href="/terms/"
          className="inline-flex min-h-[44px] items-center px-1 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
        >
          Terms of Service
        </Link>
        <Link
          href="/delete-account/"
          className="inline-flex min-h-[44px] items-center px-1 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
        >
          Delete Account &amp; Data
        </Link>
      </nav>
    </div>
  );
}

export function PrivacySheetModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Privacy Policy"
      data-testid="privacy-sheet-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] sm:p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] shadow-2xl overflow-hidden safe-bottom"
      >
        <div className="flex items-center justify-between border-b border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-5 py-3.5">
          <span className="font-display text-[15px] font-bold text-[#111315] dark:text-[#F3F4F6]">
            Privacy & Security Ledger
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Policy"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E4E6EB] dark:border-white/10 text-[#575F6B] dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto nis-scroll p-4">
          <PrivacyPolicyDetails />
        </div>

        <div className="border-t border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] py-3 text-[13px] font-semibold text-white active:scale-[0.98]"
          >
            Close Policy
          </button>
        </div>
      </div>
    </div>
  );
}

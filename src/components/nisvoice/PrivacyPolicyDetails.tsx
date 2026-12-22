"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";
import { useModalA11y } from "@/lib/nisvoice/use-modal-a11y";

const POLICY_SECTIONS = [
  {
    num: "01",
    title: "100% On-Device by Default",
    body: "All expenses, Friend splits, Schedule alerts, Vault notes, and voice capture transcripts live strictly inside local IndexedDB storage on your phone. Zero background analytics or telemetry servers run at any time.",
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
    title: "Custom AI Key (Gemini)",
    body: "Offline multi-clause parsing works with zero keys. Gemini Flash is contacted only when you explicitly add your own API key in Settings → Advanced and tap AI Split.",
  },
  {
    num: "05",
    title: "Optional Zero-Knowledge Cloud Sync",
    body: "Google + Supabase sync stays dormant until signed in. Before any item leaves your device, NisVoice encrypts the payload client-side with AES-256-GCM derived from your 8+ char E2EE sync passphrase and per-user salt, isolated by Postgres FORCE ROW LEVEL SECURITY.",
  },
  {
    num: "06",
    title: "Instant Wipe & Account Deletion",
    body: "You can wipe all on-device data in two taps inside Vault -> Lock & Backups, tap Delete Cloud Account while signed in, or use the public /delete-account page from any browser (no login or app install needed) to submit a cloud data deletion request.",
  },
  {
    num: "07",
    title: "Data Controller & DPDP Grievance Officer",
    body: "Organisation: NisFlow · Data Controller & DPDP Grievance Officer: Pratham Malkan (Co-founder, NisFlow) · Email: prathammalkan04@gmail.com. Write to this address for access, correction, grievance redressal, or cloud account deletion requests under India's DPDP Act or other applicable privacy laws.",
    extraLine: "Registered Address: AHMEDABAD , GUJARAT - 380015",
  },
  {
    num: "08",
    title: "Grievance Redressal Timeline",
    body: "We will acknowledge your grievance within 7 days of receipt and aim to resolve it within 30 days, in accordance with the Digital Personal Data Protection Rules, 2025.",
  },
  {
    num: "09",
    title: "Children's Data",
    body: "NisVoice is not directed at or intended for use by individuals under 18 years of age. We do not knowingly collect personal data from children. If you believe a child has provided personal data to us, please contact our Grievance Officer above for prompt review and removal.",
  },
  {
    num: "10",
    title: "Data Retention & Logs",
    body: "Personal data, including locally stored entries and any processing logs generated through optional Cloud Sync, is retained only for as long as necessary for the purposes described in this policy, or until you request deletion, whichever is earlier.",
  },
  {
    num: "11",
    title: "Right to Nominate",
    body: "You may nominate another individual to exercise your rights under this policy on your behalf in the event of your death or incapacity, by writing to our Grievance Officer.",
  },
];

export function PrivacyPolicyDetails() {
  return (
    <article className="space-y-8">
      <header className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[var(--nv-success-soft)] text-[var(--nv-success)]">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-[-0.02em] text-[var(--nv-ink)]">
            NisVoice Privacy Architecture
          </h1>
          <p className="nv-meta-quiet mt-1">
            Private &amp; Offline First · Verifiable local security
          </p>
        </div>
      </header>

      <div className="space-y-6">
        {POLICY_SECTIONS.map((sec) => (
          <section key={sec.num} className="space-y-1.5">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono-num text-[12px] font-semibold text-[var(--nv-accent-ink)]">
                {sec.num}
              </span>
              <h2 className="text-[15px] font-semibold text-[var(--nv-ink)]">
                {sec.title}
              </h2>
            </div>
            <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
              {sec.body}
            </p>
            {"extraLine" in sec && sec.extraLine ? (
              <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
                {sec.extraLine}
              </p>
            ) : null}
          </section>
        ))}
      </div>

      <nav
        aria-label="Terms and deletion links"
        className="flex flex-wrap items-center gap-4 pt-2"
      >
        <Link
          href="/terms/"
          className="nv-btn-tertiary px-2 text-[13px] text-[var(--nv-accent-ink)]"
        >
          Terms of Service
        </Link>
        <Link
          href="/delete-account/"
          className="nv-btn-tertiary px-2 text-[13px] text-[var(--nv-accent-ink)]"
        >
          Delete Account &amp; Data
        </Link>
      </nav>
    </article>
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="nv-sheet-enter flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--nv-sheet-bg)] text-[var(--nv-ink)] overflow-hidden safe-bottom"
      >
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <span className="font-display text-[17px] font-bold tracking-[-0.02em]">
            Privacy &amp; Security
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Policy"
            className="nv-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto nis-scroll px-5 py-4">
          <PrivacyPolicyDetails />
        </div>

        <div className="shrink-0 px-5 py-4 bg-[var(--nv-sheet-bg)]">
          <button
            type="button"
            onClick={onClose}
            className="nv-btn-primary w-full text-[14px]"
          >
            Close Policy
          </button>
        </div>
      </div>
    </div>
  );
}

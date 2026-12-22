import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export const metadata: Metadata = {
  title: "Terms of Service — NisVoice",
  description:
    "Terms of Service for NisVoice, operated by NisFlow.",
};

const TERMS_SECTIONS = [
  {
    num: "01",
    title: "Operator & Scope",
    body: "NisVoice (com.nisvoice.app) is a personal expense, Friend split, Schedule alert, and local Vault utility operated by NisFlow (Contact: Pratham Malkan, prathammalkan04@gmail.com). By installing or using the web or Android application, you agree to these Terms.",
  },
  {
    num: "02",
    title: "Informational Utility — Not Financial Advice",
    body: "NisVoice organizes notes, expenses, and split calculations based on your entries. Automated voice transcription, deterministic parsing, and optional AI parsing can misread complex inputs; always review amounts, dates, currencies, and settlement totals before making payments or canceling trials.",
  },
  {
    num: "03",
    title: "On-Device Storage & Passphrase Responsibility",
    body: "By default, all data remains in local storage on your device. App Lock PINs, .nisvault backup passphrases, and Cloud Sync E2EE passphrases are never uploaded or stored in plaintext by NisFlow. We cannot reset or recover lost passphrases or decrypt sealed cloud or .nisvault backups without them.",
  },
  {
    num: "04",
    title: "Optional Third-Party Integrations",
    body: "Tapping Speak uses your browser or operating system speech recognizer, which is governed by that platform vendor's terms. Adding a Custom AI Key (Gemini) enables optional AI Split calls directly from your device to Google's Gemini API under your own key and quota. Optional Google Cloud Sync authenticates with Google and stores client-encrypted payloads on Supabase.",
  },
  {
    num: "05",
    title: "Service Availability & Acceptable Use",
    body: "You agree to use NisVoice only for lawful personal record-keeping, protect any third-party API keys you enter, and not misuse or overload optional sync endpoints. Features relying on external OS notifications, speech recognition, AI APIs, or cloud connectivity are provided on an as-available basis.",
  },
  {
    num: "06",
    title: "Termination, Data Deletion & Contact",
    body: "You may stop using NisVoice and wipe local data at any time inside Vault -> Lock & Backups. To erase optional cloud sync data—even after uninstalling the app—use the /delete-account page or contact Data Controller & DPDP Grievance Officer Pratham Malkan at prathammalkan04@gmail.com.",
    linkToPrivacyPolicy: true,
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-dvh bg-[var(--nv-canvas)] text-[var(--nv-ink)] px-5 safe-top safe-bottom">
      <main className="mx-auto max-w-lg space-y-8 py-8 pb-20">
        <Link
          href="/"
          className="nv-btn-secondary px-4 text-[13px]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to NisVoice
        </Link>

        <article className="space-y-8">
          <header className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-[24px] font-bold tracking-[-0.02em] text-[var(--nv-ink)]">
                NisVoice Terms of Service
              </h1>
              <p className="nv-meta-quiet mt-1">
                Operated by NisFlow · Effective December 2026
              </p>
            </div>
          </header>

          <div className="space-y-6">
            {TERMS_SECTIONS.map((sec) => (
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
                {"linkToPrivacyPolicy" in sec && sec.linkToPrivacyPolicy ? (
                  <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
                    For full details on your data protection rights, grievance
                    redressal process, and our Grievance Officer&apos;s contact
                    information, see our{" "}
                    <Link
                      href="/privacy/"
                      className="underline underline-offset-2 text-[var(--nv-accent-ink)]"
                    >
                      Privacy Policy
                    </Link>
                    .
                  </p>
                ) : null}
              </section>
            ))}
          </div>
        </article>

        <nav
          aria-label="Legal and deletion links"
          className="flex flex-wrap items-center gap-4 pt-2"
        >
          <Link
            href="/privacy/"
            className="nv-btn-tertiary px-2 text-[13px] text-[var(--nv-accent-ink)]"
          >
            Privacy Policy
          </Link>
          <Link
            href="/delete-account/"
            className="nv-btn-tertiary px-2 text-[13px] text-[var(--nv-accent-ink)]"
          >
            Delete Account &amp; Data
          </Link>
        </nav>
      </main>
    </div>
  );
}

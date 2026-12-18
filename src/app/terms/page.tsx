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
    body: "NisVoice (com.nisvoice.app) is a personal expense, split IOU, reminder, and local vault utility operated by NisFlow (Contact: Pratham Malkan, prathammalkan04@gmail.com). By installing or using the web, Android, or iOS application, you agree to these Terms.",
  },
  {
    num: "02",
    title: "Informational Utility — Not Financial Advice",
    body: "NisVoice organizes notes, expenses, and split calculations based on your entries. Automated voice transcription, deterministic parsing, and optional AI parsing can misread complex inputs; always review amounts, dates, currencies, and settlement totals before making payments or canceling trials.",
  },
  {
    num: "03",
    title: "On-Device Storage & Passphrase Responsibility",
    body: "By default, all data remains in local storage on your device. Device PINs, .nisvault backup passphrases, and Cloud Sync E2EE passphrases are never uploaded or stored in plaintext by NisFlow. We cannot reset or recover lost passphrases or decrypt sealed cloud or .nisvault backups without them.",
  },
  {
    num: "04",
    title: "Optional Third-Party Integrations",
    body: "Tapping Speak uses your browser or operating system speech recognizer, which is governed by that platform vendor's terms. Adding a Gemini API key enables optional AI Split calls directly from your device to Google's Gemini API under your own key and quota. Optional Google Cloud Sync authenticates with Google and stores client-encrypted payloads on Supabase.",
  },
  {
    num: "05",
    title: "Service Availability & Acceptable Use",
    body: "You agree to use NisVoice only for lawful personal record-keeping, protect any third-party API keys you enter, and not misuse or overload optional sync endpoints. Features relying on external OS notifications, speech recognition, AI APIs, or cloud connectivity are provided on an as-available basis.",
  },
  {
    num: "06",
    title: "Termination, Data Deletion & Contact",
    body: "You may stop using NisVoice and wipe local data at any time inside Vault -> Security & Backup. To erase optional cloud sync data—even after uninstalling the app—use the /delete-account page or contact Data Controller & DPDP Grievance Officer Pratham Malkan at prathammalkan04@gmail.com.",
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-dvh bg-[#F4F5F6] dark:bg-[#0D0E11] text-[#111315] dark:text-[#F3F4F6] px-4 safe-top safe-bottom">
      <main className="mx-auto max-w-md space-y-4 py-5 pb-16">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-4 py-2 text-[12px] font-semibold text-[#111315] dark:text-[#F3F4F6] active:scale-95 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to NisVoice
        </Link>

        <div className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-5 chassis-shadow">
          <div className="flex items-center gap-2.5 border-b border-[#E4E6EB] dark:border-white/10 pb-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 text-[#1648F5] dark:text-[#7FA2FF]">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-[19px] font-bold tracking-[-0.02em]">
                NisVoice Terms of Service
              </h1>
              <p className="text-[12px] text-[#575F6B] dark:text-slate-400">
                Operated by NisFlow · Effective December 2026
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#E4E6EB] dark:divide-white/[0.08]">
            {TERMS_SECTIONS.map((sec) => (
              <section key={sec.num} className="py-3.5 flex gap-3.5">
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
              </section>
            ))}
          </div>
        </div>

        <nav
          aria-label="Legal and deletion links"
          className="flex flex-wrap items-center justify-center gap-4"
        >
          <Link
            href="/privacy/"
            className="inline-flex min-h-[44px] items-center px-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
          >
            Privacy Policy
          </Link>
          <Link
            href="/delete-account/"
            className="inline-flex min-h-[44px] items-center px-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
          >
            Delete Account &amp; Data
          </Link>
        </nav>
      </main>
    </div>
  );
}

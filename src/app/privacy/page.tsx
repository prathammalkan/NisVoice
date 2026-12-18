import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrivacyPolicyDetails } from "@/components/nisvoice/PrivacyPolicyDetails";

export const metadata: Metadata = {
  title: "Privacy Policy & DPDP Notice — NisVoice",
  description:
    "How NisVoice by NisFlow handles local storage, OS speech recognition, BYOK Gemini, encrypted sync, and DPDP grievance contact.",
};

export default function PrivacyPage() {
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

        <PrivacyPolicyDetails />
      </main>
    </div>
  );
}

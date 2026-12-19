import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrivacyPolicyDetails } from "@/components/nisvoice/PrivacyPolicyDetails";

export const metadata: Metadata = {
  title: "Privacy Policy & DPDP Notice — NisVoice",
  description:
    "How NisVoice by NisFlow handles local storage, OS speech recognition, Custom AI Key (Gemini), encrypted sync, and DPDP grievance contact.",
};

export default function PrivacyPage() {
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

        <PrivacyPolicyDetails />
      </main>
    </div>
  );
}

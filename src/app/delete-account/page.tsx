import type { Metadata } from "next";
import { DeleteAccountClient } from "@/components/nisvoice/DeleteAccountClient";

export const metadata: Metadata = {
  title: "Delete Account & Data — NisVoice",
  description:
    "Self-service cloud deletion or unauthenticated DPDP data removal request for NisVoice by NisFlow.",
};

export default function DeleteAccountPage() {
  return (
    <div className="min-h-dvh bg-[#F4F5F6] dark:bg-[#0D0E11] text-[#111315] dark:text-[#F3F4F6] px-4 safe-top safe-bottom">
      <main className="mx-auto max-w-md py-5 pb-16">
        <DeleteAccountClient />
      </main>
    </div>
  );
}

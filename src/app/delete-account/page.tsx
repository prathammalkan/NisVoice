import type { Metadata } from "next";
import { DeleteAccountClient } from "@/components/nisvoice/DeleteAccountClient";

export const metadata: Metadata = {
  title: "Delete Account & Data — NisVoice",
  description:
    "Self-service cloud deletion or unauthenticated DPDP data removal request for NisVoice by NisFlow.",
};

export default function DeleteAccountPage() {
  return (
    <div className="min-h-dvh bg-[var(--nv-canvas)] text-[var(--nv-ink)] px-5 safe-top safe-bottom">
      <main className="mx-auto max-w-lg py-8 pb-20">
        <DeleteAccountClient />
      </main>
    </div>
  );
}

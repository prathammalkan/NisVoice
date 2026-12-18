"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  LogIn,
  Mail,
  Trash2,
} from "lucide-react";
import {
  deleteCloudAccountAndData,
  getCloudSyncStatus,
  signInWithGoogleForSync,
  subscribeCloudAuth,
  type CloudSyncStatus,
} from "@/lib/nisvoice/sync/supabase-sync";

const INITIAL_STATUS: CloudSyncStatus = {
  configured: false,
  mode: "local-only",
  email: null,
  userId: null,
};

export function DeleteAccountClient() {
  const [status, setStatus] = useState<CloudSyncStatus>(INITIAL_STATUS);
  const [confirmSelfDelete, setConfirmSelfDelete] = useState(false);
  const [working, setWorking] = useState(false);
  const [cloudResult, setCloudResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [requestEmail, setRequestEmail] = useState("");
  const [requestReason, setRequestReason] = useState("");
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestSubmitted, setRequestSubmitted] = useState(false);
  const [copiedMailText, setCopiedMailText] = useState(false);

  useEffect(() => {
    let active = true;
    void getCloudSyncStatus().then((st) => {
      if (active) setStatus(st);
    });
    const unsub = subscribeCloudAuth((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setWorking(true);
    setCloudResult(null);
    try {
      const res = await signInWithGoogleForSync("/delete-account/");
      setCloudResult({ ok: res.ok, message: res.message });
    } finally {
      setWorking(false);
    }
  };

  const handleSelfDelete = async () => {
    setWorking(true);
    setCloudResult(null);
    try {
      const res = await deleteCloudAccountAndData();
      setCloudResult(res);
      setConfirmSelfDelete(false);
      const refreshed = await getCloudSyncStatus();
      setStatus(refreshed);
    } finally {
      setWorking(false);
    }
  };

  const cleanEmail = requestEmail.trim();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const deletionSubject = `NisVoice Cloud Account & Data Deletion Request (${cleanEmail || "account email"})`;
  const deletionBody = [
    "Hello Pratham Malkan (Data Controller & DPDP Grievance Officer, NisFlow),",
    "",
    "Please permanently delete all NisVoice cloud sync records, encryption profile salt, and authentication data associated with:",
    `Google Account Email: ${cleanEmail || "[enter your email]"}`,
    requestReason.trim() ? `Notes: ${requestReason.trim()}` : null,
    "",
    "Submitted via NisVoice public deletion page (/delete-account).",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  const mailtoHref = `mailto:prathammalkan04@gmail.com?subject=${encodeURIComponent(
    deletionSubject
  )}&body=${encodeURIComponent(deletionBody)}`;

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError(null);
    if (!emailValid) {
      setRequestError("Enter a valid Google account email address.");
      return;
    }
    setRequestSubmitted(true);
  };

  const handleCopyDetails = async () => {
    if (!emailValid) {
      setRequestError("Enter a valid email address first.");
      return;
    }
    try {
      await navigator.clipboard.writeText(
        `To: prathammalkan04@gmail.com\nSubject: ${deletionSubject}\n\n${deletionBody}`
      );
      setCopiedMailText(true);
      window.setTimeout(() => setCopiedMailText(false), 3000);
    } catch {
      setRequestError("Clipboard unavailable — please email prathammalkan04@gmail.com directly.");
    }
  };

  return (
    <div className="space-y-4">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-4 py-2 text-[12px] font-semibold text-[#111315] dark:text-[#F3F4F6] active:scale-95 transition"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to NisVoice
      </Link>

      <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-5 chassis-shadow space-y-3">
        <div className="flex items-center gap-2.5 border-b border-[#E4E6EB] dark:border-white/10 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-red-400">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-[19px] font-bold tracking-[-0.02em]">
              Delete NisVoice Account &amp; Data
            </h1>
            <p className="text-[12px] text-[#575F6B] dark:text-slate-400">
              No app install required · Self-service or DPDP request
            </p>
          </div>
        </div>

        <p className="text-[12px] leading-relaxed text-[#575F6B] dark:text-slate-400">
          By default, NisVoice stores all expenses, IOUs, reminders, and notes strictly inside your browser or phone storage. Uninstalling the app or clearing browser site data permanently erases local-only data. Use either option below if you previously enabled optional Google Cloud Sync and want your cloud records removed.
        </p>
      </section>

      {/* Option 1: Instant Authenticated Cloud Deletion */}
      <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-5 chassis-shadow space-y-3">
        <h2 className="text-[14px] font-bold">
          Option 1: Instant Self-Service Cloud Deletion
        </h2>
        <p className="text-[12px] leading-relaxed text-[#575F6B] dark:text-slate-400">
          Sign in with the Google account used for NisVoice Cloud Sync to run the authenticated deletion RPC immediately. This permanently erases your synced encrypted ledger items, profile salt, and cloud auth user record.
        </p>

        {status.email ? (
          <div className="space-y-2.5 rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] p-3.5">
            <p className="text-[12px] font-semibold">
              Signed in as <span className="font-mono-num">{status.email}</span>
            </p>
            {confirmSelfDelete ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={working}
                  onClick={() => void handleSelfDelete()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C81E1E] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-65 disabled:cursor-not-allowed"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {working ? "Deleting..." : "Confirm Permanent Cloud Deletion"}
                </button>
                <button
                  type="button"
                  disabled={working}
                  onClick={() => setConfirmSelfDelete(false)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E4E6EB] dark:border-white/10 px-3.5 py-2 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSelfDelete(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C81E1E] px-4 py-2 text-[12px] font-semibold text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Cloud Account Now
              </button>
            )}
          </div>
        ) : status.configured ? (
          <button
            type="button"
            disabled={working}
            onClick={() => void handleGoogleSignIn()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[13px] font-semibold text-white disabled:bg-[#D8DCE3] disabled:text-[#4A525D] dark:disabled:bg-white/10 dark:disabled:text-slate-300 disabled:cursor-not-allowed"
          >
            <LogIn className="h-4 w-4" />
            Sign in with Google to Delete Cloud Account
          </button>
        ) : (
          <p className="rounded-xl bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2.5 text-[12px] text-[#575F6B] dark:text-slate-400">
            This deployment runs in local-only mode without live cloud credentials. Use Option 2 below if you synced via another NisVoice distribution.
          </p>
        )}

        {cloudResult && (
          <p
            role="status"
            className={`text-[12px] font-medium ${
              cloudResult.ok
                ? "text-[#116932] dark:text-emerald-300"
                : "text-[#C81E1E] dark:text-red-400"
            }`}
          >
            {cloudResult.message}
          </p>
        )}
      </section>

      {/* Option 2: Unauthenticated Deletion Request (No Sign-In Needed) */}
      <section className="rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-5 chassis-shadow space-y-3">
        <h2 className="text-[14px] font-bold">
          Option 2: Request Deletion Without Signing In
        </h2>
        <p className="text-[12px] leading-relaxed text-[#575F6B] dark:text-slate-400">
          If you uninstalled NisVoice or cannot complete Google Sign-In on this device, enter your Google-linked email below to generate a verified DPDP erasure request to{" "}
          <span className="font-semibold text-[#111315] dark:text-[#F3F4F6]">
            Pratham Malkan (prathammalkan04@gmail.com)
          </span>
          .
        </p>

        <form onSubmit={handleRequestSubmit} className="space-y-2.5">
          <div>
            <label
              htmlFor="nv-delete-email"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400 mb-1"
            >
              Google Account Email
            </label>
            <input
              id="nv-delete-email"
              type="email"
              required
              value={requestEmail}
              onChange={(e) => {
                setRequestEmail(e.target.value);
                setRequestSubmitted(false);
              }}
              placeholder="name@example.com"
              className="min-h-[44px] w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
            />
          </div>

          <div>
            <label
              htmlFor="nv-delete-note"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#575F6B] dark:text-slate-400 mb-1"
            >
              Optional Details
            </label>
            <textarea
              id="nv-delete-note"
              rows={2}
              value={requestReason}
              onChange={(e) => setRequestReason(e.target.value)}
              placeholder="Optional platform (Android / Web) or verification notes"
              className="w-full rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#F4F5F6] dark:bg-[#0D0E11] px-3.5 py-2 text-[13px] placeholder:text-[#575F6B] dark:placeholder:text-slate-400"
            />
          </div>

          {requestError && (
            <p role="alert" className="text-[12px] font-medium text-[#C81E1E] dark:text-red-400">
              {requestError}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-4 py-2 text-[12px] font-semibold text-white"
            >
              <Mail className="h-3.5 w-3.5" />
              Prepare Deletion Request
            </button>

            <button
              type="button"
              onClick={() => void handleCopyDetails()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E4E6EB] dark:border-white/10 px-3.5 py-2 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedMailText ? "Copied" : "Copy Details"}
            </button>
          </div>
        </form>

        {requestSubmitted && emailValid && (
          <div
            role="status"
            className="rounded-xl border border-[#15803D]/30 bg-[#15803D]/10 p-3.5 space-y-2"
          >
            <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#116932] dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Request prepared for {cleanEmail}
            </p>
            <p className="text-[12px] text-[#575F6B] dark:text-slate-300">
              Send the pre-filled email below from your inbox (for ownership verification), or copy the details and mail{" "}
              <span className="font-mono-num">prathammalkan04@gmail.com</span> directly.
            </p>
            <a
              href={mailtoHref}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2 text-[12px] font-semibold text-white"
            >
              <Mail className="h-3.5 w-3.5" />
              Open Email App to Send Request
            </a>
          </div>
        )}
      </section>

      <nav
        aria-label="Legal and privacy links"
        className="flex flex-wrap items-center justify-center gap-4 pt-1"
      >
        <Link
          href="/privacy/"
          className="inline-flex min-h-[44px] items-center px-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
        >
          Privacy Policy
        </Link>
        <Link
          href="/terms/"
          className="inline-flex min-h-[44px] items-center px-2 text-[12px] font-semibold text-[#1648F5] dark:text-[#7FA2FF]"
        >
          Terms of Service
        </Link>
      </nav>
    </div>
  );
}

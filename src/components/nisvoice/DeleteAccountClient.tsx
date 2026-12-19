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
import { TonalCard } from "@/components/nisvoice/shared";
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
  const [cloudResult, setCloudResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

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
      setRequestError(
        "Clipboard unavailable — please email prathammalkan04@gmail.com directly."
      );
    }
  };

  return (
    <div className="space-y-8">
      <Link href="/" className="nv-btn-secondary px-4 text-[13px]">
        <ArrowLeft className="h-4 w-4" />
        Back to NisVoice
      </Link>

      <header className="space-y-3">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[var(--nv-danger-soft)] text-[var(--nv-danger)]">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-[24px] font-bold tracking-[-0.02em] text-[var(--nv-ink)]">
              Delete Cloud Account &amp; Data
            </h1>
            <p className="nv-meta-quiet mt-1">
              No app install required · Self-service or DPDP request
            </p>
          </div>
        </div>

        <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
          By default, NisVoice stores all expenses, Friend splits, Schedule alerts, and Vault notes strictly inside your browser or phone storage. Uninstalling the app or clearing browser site data permanently erases local-only data. Use either option below if you previously enabled optional Google Cloud Sync and want your cloud records removed.
        </p>
      </header>

      {/* Option 1: Instant Authenticated Cloud Deletion */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold text-[var(--nv-ink)]">
          Option 1: Instant Self-Service Cloud Deletion
        </h2>
        <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
          Sign in with the Google account used for NisVoice Cloud Sync to run the authenticated deletion RPC immediately. This permanently erases your synced encrypted ledger items, profile salt, and cloud auth user record.
        </p>

        {status.email ? (
          <TonalCard surface="base" padding="md" className="space-y-3">
            <p className="text-[13px] font-semibold text-[var(--nv-ink)]">
              Signed in as <span className="font-mono-num">{status.email}</span>
            </p>
            {confirmSelfDelete ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={working}
                  onClick={() => void handleSelfDelete()}
                  className="nv-btn-secondary bg-[#B91C1C] px-4 text-[13px] text-white"
                >
                  <AlertTriangle className="h-4 w-4" />
                  {working ? "Deleting..." : "Confirm Permanent Cloud Deletion"}
                </button>
                <button
                  type="button"
                  disabled={working}
                  onClick={() => setConfirmSelfDelete(false)}
                  className="nv-btn-tertiary px-3.5 text-[13px]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSelfDelete(true)}
                className="nv-btn-secondary bg-[#B91C1C] px-4 text-[13px] text-white"
              >
                <Trash2 className="h-4 w-4" />
                Delete Cloud Account Now
              </button>
            )}
          </TonalCard>
        ) : status.configured ? (
          <button
            type="button"
            disabled={working}
            onClick={() => void handleGoogleSignIn()}
            className="nv-btn-primary w-full px-5 text-[13px]"
          >
            <LogIn className="h-4 w-4" />
            Sign in with Google to Delete Cloud Account
          </button>
        ) : (
          <TonalCard surface="base" padding="md">
            <p className="text-[13px] leading-relaxed text-[var(--nv-muted)]">
              This deployment runs in Private &amp; Offline First mode without live cloud credentials. Use Option 2 below if you synced via another NisVoice distribution.
            </p>
          </TonalCard>
        )}

        {cloudResult && (
          <p
            role="status"
            className={`text-[13px] font-medium ${
              cloudResult.ok
                ? "text-[var(--nv-success)]"
                : "text-[var(--nv-danger)]"
            }`}
          >
            {cloudResult.message}
          </p>
        )}
      </section>

      {/* Option 2: Unauthenticated Deletion Request */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold text-[var(--nv-ink)]">
          Option 2: Request Deletion Without Signing In
        </h2>
        <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
          If you uninstalled NisVoice or cannot complete Google Sign-In on this device, enter your Google-linked email below to generate a verified DPDP erasure request to{" "}
          <span className="font-semibold text-[var(--nv-ink)]">
            Pratham Malkan (prathammalkan04@gmail.com)
          </span>
          .
        </p>

        <form onSubmit={handleRequestSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="nv-delete-email"
              className="nv-label-quiet block mb-1.5"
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
              className="nv-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div>
            <label
              htmlFor="nv-delete-note"
              className="nv-label-quiet block mb-1.5"
            >
              Optional Details
            </label>
            <textarea
              id="nv-delete-note"
              rows={2}
              value={requestReason}
              onChange={(e) => setRequestReason(e.target.value)}
              placeholder="Optional platform (Android / Web) or verification notes"
              className="nv-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          {requestError && (
            <p role="alert" className="text-[13px] font-medium text-[var(--nv-danger)]">
              {requestError}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              className="nv-btn-primary flex-1 px-4 text-[13px]"
            >
              <Mail className="h-4 w-4" />
              Prepare Deletion Request
            </button>

            <button
              type="button"
              onClick={() => void handleCopyDetails()}
              className="nv-btn-secondary px-4 text-[13px]"
            >
              <Copy className="h-4 w-4" />
              {copiedMailText ? "Copied" : "Copy Details"}
            </button>
          </div>
        </form>

        {requestSubmitted && emailValid && (
          <div
            role="status"
            className="rounded-[20px] bg-[var(--nv-success-soft)] p-4 space-y-2.5"
          >
            <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--nv-success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Request prepared for {cleanEmail}
            </p>
            <p className="text-[13px] leading-relaxed text-[var(--nv-ink)]">
              Send the pre-filled email below from your inbox (for ownership verification), or copy the details and mail{" "}
              <span className="font-mono-num">prathammalkan04@gmail.com</span> directly.
            </p>
            <a href={mailtoHref} className="nv-btn-primary px-5 text-[13px]">
              <Mail className="h-4 w-4" />
              Open Email App to Send Request
            </a>
          </div>
        )}
      </section>

      <nav
        aria-label="Legal and privacy links"
        className="flex flex-wrap items-center gap-4 pt-2"
      >
        <Link
          href="/privacy/"
          className="nv-btn-tertiary px-2 text-[13px] text-[var(--nv-accent-ink)]"
        >
          Privacy Policy
        </Link>
        <Link
          href="/terms/"
          className="nv-btn-tertiary px-2 text-[13px] text-[var(--nv-accent-ink)]"
        >
          Terms of Service
        </Link>
      </nav>
    </div>
  );
}

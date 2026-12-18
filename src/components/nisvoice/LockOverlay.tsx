"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Delete,
  Fingerprint,
  Lock,
  ScanFace,
  ShieldCheck,
} from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";

const MAX_ATTEMPTS_PER_TIER = 3;

export function LockOverlay() {
  const {
    snapshot,
    isManualLock,
    biometricAvailable,
    biometryCapability,
    failedLockAttempts,
    lockCooldownUntil,
    unlockWithPin,
    unlockWithBiometrics,
    eraseAllData,
  } = useNisVoice();

  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [forgotStep, setForgotStep] = useState<0 | 1 | 2>(0);
  const [wiping, setWiping] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const didAutoPromptRef = useRef(false);

  const remainingSec = lockCooldownUntil
    ? Math.max(0, Math.ceil((lockCooldownUntil - nowTick) / 1000))
    : 0;
  const lockedOut = remainingSec > 0;

  useEffect(() => {
    if (!lockCooldownUntil || lockCooldownUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNowTick(t);
      if (t >= lockCooldownUntil) {
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [lockCooldownUntil]);

  const handleDigit = useCallback(
    (digit: string) => {
      if (checking || lockedOut) return;
      setError(null);
      setPin((prev) => (prev.length >= 8 ? prev : prev + digit));
    },
    [checking, lockedOut]
  );

  const handleBackspace = useCallback(() => {
    if (checking || lockedOut) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [checking, lockedOut]);

  const handleSubmit = useCallback(async () => {
    if (checking || lockedOut) return;
    if (pin.length < 4) {
      setError("Enter at least 4 digits.");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const ok = await unlockWithPin(pin);
      if (!ok) {
        setPin("");
        setNowTick(Date.now());
        const mod = (failedLockAttempts + 1) % MAX_ATTEMPTS_PER_TIER;
        const left = mod === 0 ? 0 : MAX_ATTEMPTS_PER_TIER - mod;
        if (left > 0) {
          setError(`Incorrect PIN · ${left} attempt${left === 1 ? "" : "s"} before cooldown`);
        }
      }
    } catch {
      setPin("");
      setError("Could not decrypt vault — verify your PIN.");
    } finally {
      setChecking(false);
    }
  }, [checking, failedLockAttempts, lockedOut, pin, unlockWithPin]);

  const handleBiometric = useCallback(async () => {
    if (checking || lockedOut) return;
    if (!biometricAvailable || !snapshot.settings.biometricLockEnabled) {
      setError("Biometric unlock is not enabled on this device.");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const ok = await unlockWithBiometrics();
      if (!ok) {
        setError(`${biometryCapability.label} check did not succeed. Use your Vault PIN.`);
      }
    } finally {
      setChecking(false);
    }
  }, [
    biometricAvailable,
    biometryCapability.label,
    checking,
    lockedOut,
    snapshot.settings.biometricLockEnabled,
    unlockWithBiometrics,
  ]);

  useEffect(() => {
    const bioEnabled =
      biometricAvailable && snapshot.settings.biometricLockEnabled && !lockedOut;
    if (!bioEnabled || isManualLock || didAutoPromptRef.current) return;
    didAutoPromptRef.current = true;
    const t = window.setTimeout(() => {
      void handleBiometric();
    }, 240);
    return () => window.clearTimeout(t);
  }, [
    biometricAvailable,
    handleBiometric,
    isManualLock,
    lockedOut,
    snapshot.settings.biometricLockEnabled,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "0" && e.key <= "9") {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleBackspace();
      } else if (e.key === "Enter" && pin.length >= 4) {
        void handleSubmit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBackspace, handleDigit, handleSubmit, pin.length]);

  const bioReady =
    biometricAvailable && snapshot.settings.biometricLockEnabled && !lockedOut;

  return (
    <div
      data-testid="lock-overlay"
      className="fixed inset-0 z-50 overflow-y-auto flex flex-col justify-between bg-[#F4F5F6] dark:bg-[#0D0E11] text-[#111315] dark:text-[#F3F4F6] safe-top safe-bottom px-6 py-6 [@media(max-height:500px)]:py-2"
    >
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-between [@media(max-height:500px)]:justify-start [@media(max-height:500px)]:gap-2">
        <div className="pt-4 [@media(max-height:500px)]:pt-1 text-center">
          <div className="mx-auto mb-3.5 [@media(max-height:500px)]:mb-1.5 inline-flex h-12 w-12 [@media(max-height:500px)]:h-9 [@media(max-height:500px)]:w-9 items-center justify-center rounded-2xl border border-[#1648F5]/20 dark:border-[#4D78FF]/30 bg-[#1648F5]/10 dark:bg-[#4D78FF]/15 text-[#1648F5] dark:text-[#7FA2FF]">
            <Lock className="h-5 w-5 [@media(max-height:500px)]:h-4 [@media(max-height:500px)]:w-4" />
          </div>
          <h1 className="font-display text-[22px] [@media(max-height:500px)]:text-[18px] font-bold tracking-[-0.02em]">
            NisVoice Locked
          </h1>
          <p className="mt-1 [@media(max-height:500px)]:hidden text-[13px] text-[#575F6B] dark:text-slate-400">
            AES-256 encrypted storage sealed until unlocked
          </p>

          <div
            aria-label={`Entered ${pin.length} of up to 8 digits`}
            className="mt-6 [@media(max-height:500px)]:mt-2 flex items-center justify-center gap-2.5"
          >
            {Array.from({ length: 8 }).map((_, idx) => {
              const filled = idx < pin.length;
              const isExtended = idx >= 4;
              return (
                <span
                  key={idx}
                  className={`h-3.5 w-3.5 rounded-full transition-all ${
                    filled
                      ? "scale-105 bg-[#1648F5] dark:bg-[#4D78FF] border border-[#1648F5] dark:border-[#4D78FF]"
                      : isExtended
                      ? "border border-dashed border-[#8C939E] dark:border-white/25 bg-transparent"
                      : "border border-[#757C87] dark:border-white/40 bg-transparent"
                  }`}
                />
              );
            })}
          </div>

          <div className="mt-3 [@media(max-height:500px)]:mt-1.5 min-h-[42px] [@media(max-height:500px)]:min-h-[28px] flex items-center justify-center">
            {lockedOut ? (
              <div
                role="alert"
                className="inline-flex items-center gap-2 rounded-xl border border-[#C81E1E]/35 bg-[#C81E1E]/10 px-3.5 py-2 text-[12px] font-semibold text-[#C81E1E] dark:text-red-400"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Too many wrong attempts · Retry in {remainingSec}s</span>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="inline-flex items-center gap-2 rounded-xl border border-[#C81E1E]/35 bg-[#C81E1E]/10 px-3.5 py-2 text-[12px] font-medium text-[#C81E1E] dark:text-red-400"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#575F6B] dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-[#15803D] dark:text-emerald-400" />
                PBKDF2-SHA256 Zero-Server Lock
              </span>
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-[292px] py-2 [@media(max-height:500px)]:py-0.5">
          <div className="grid grid-cols-3 gap-3 [@media(max-height:500px)]:gap-1.5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={lockedOut || checking}
                onClick={() => handleDigit(digit)}
                className="font-mono-num flex h-14 [@media(max-height:500px)]:h-11 items-center justify-center rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[22px] [@media(max-height:500px)]:text-[18px] font-semibold text-[#111315] dark:text-[#F3F4F6] shadow-xs active:scale-95 active:bg-[#EBEEF3] dark:active:bg-white/10 disabled:opacity-65 disabled:cursor-not-allowed transition"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void handleBiometric()}
              disabled={!bioReady || checking}
              aria-label={`Unlock with ${biometryCapability.label}`}
              className={`flex h-14 [@media(max-height:500px)]:h-11 flex-col items-center justify-center rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[10px] font-semibold tracking-tight active:scale-95 transition ${
                bioReady
                  ? "text-[#1648F5] dark:text-[#4D78FF]"
                  : "text-[#575F6B] dark:text-slate-400 opacity-75"
              }`}
            >
              {biometryCapability.faceSupported ? (
                <ScanFace className="h-5 w-5" />
              ) : (
                <Fingerprint className="h-5 w-5" />
              )}
              <span className="mt-0.5 truncate max-w-[78px]">
                {bioReady ? biometryCapability.label : "Bio Off"}
              </span>
            </button>

            <button
              type="button"
              disabled={lockedOut || checking}
              onClick={() => handleDigit("0")}
              className="font-mono-num flex h-14 [@media(max-height:500px)]:h-11 items-center justify-center rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[22px] [@media(max-height:500px)]:text-[18px] font-semibold text-[#111315] dark:text-[#F3F4F6] shadow-xs active:scale-95 active:bg-[#EBEEF3] dark:active:bg-white/10 disabled:opacity-45 transition"
            >
              0
            </button>

            <button
              type="button"
              disabled={lockedOut || checking || pin.length === 0}
              onClick={handleBackspace}
              aria-label="Delete digit"
              className="flex h-14 [@media(max-height:500px)]:h-11 items-center justify-center rounded-2xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] text-[#111315] dark:text-[#F3F4F6] active:scale-95 disabled:opacity-65 disabled:cursor-not-allowed transition"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="pb-2 [@media(max-height:500px)]:pb-1 space-y-2">
          <button
            type="button"
            data-testid="unlock-submit-btn"
            disabled={pin.length < 4 || lockedOut || checking || wiping}
            onClick={() => void handleSubmit()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-transparent bg-[#111315] dark:bg-[#2554EB] py-3.5 [@media(max-height:500px)]:py-2.5 text-[14px] font-semibold text-white shadow-sm active:scale-[0.98] disabled:bg-[#D8DCE3] disabled:text-[#4A525D] dark:disabled:bg-white/10 dark:disabled:text-slate-300 disabled:shadow-none disabled:cursor-not-allowed transition"
          >
            <Lock className="h-4 w-4" />
            {checking ? "Decrypting Vault…" : "Unlock"}
          </button>

          {forgotStep === 0 && (
            <button
              type="button"
              data-testid="forgot-pin-btn"
              onClick={() => setForgotStep(1)}
              className="flex min-h-[44px] w-full items-center justify-center text-[12px] font-semibold text-[#575F6B] dark:text-slate-300 underline underline-offset-2 hover:text-[#111315] dark:hover:text-white"
            >
              Forgot PIN? Reset &amp; Erase Vault
            </button>
          )}

          {forgotStep === 1 && (
            <div
              role="region"
              aria-label="Reset Vault Step 1"
              className="rounded-2xl border border-[#C81E1E]/35 bg-[#FFFFFF] dark:bg-[#16181D] p-3.5 space-y-2.5 text-left shadow-xs"
            >
              <p className="text-[12px] font-bold text-[#C81E1E] dark:text-red-400">
                Resetting removes your Vault PIN and wipes all local data
              </p>
              <p className="text-[11px] leading-relaxed text-[#575F6B] dark:text-slate-400">
                Because NisVoice encrypts secrets locally with your PIN, forgotten PINs cannot be recovered. Continuing permanently erases local expenses, splits, alerts, and Vault notes on this device.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setForgotStep(0)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 px-3 py-2 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="forgot-pin-continue-btn"
                  onClick={() => setForgotStep(2)}
                  className="min-h-[44px] flex-1 rounded-xl border border-transparent bg-[#111315] dark:bg-[#2554EB] px-3 py-2 text-[12px] font-semibold text-white"
                >
                  Continue Reset
                </button>
              </div>
            </div>
          )}

          {forgotStep === 2 && (
            <div
              role="alertdialog"
              aria-label="Confirm Permanent Vault Erase"
              className="rounded-2xl border border-[#C81E1E]/50 bg-[#C81E1E]/10 p-3.5 space-y-2.5 text-left"
            >
              <p className="text-[12px] font-bold text-[#A91818] dark:text-red-300">
                Final confirmation: erase everything?
              </p>
              <p className="text-[11px] leading-relaxed text-[#575F6B] dark:text-slate-300">
                All on-device data will be destroyed unless you exported a .nisvault backup or enabled Cloud Sync.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={wiping}
                  onClick={() => setForgotStep(0)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] px-3 py-2 text-[12px] font-semibold text-[#575F6B] dark:text-slate-300"
                >
                  Go Back
                </button>
                <button
                  type="button"
                  data-testid="forgot-pin-confirm-btn"
                  disabled={wiping}
                  onClick={async () => {
                    setWiping(true);
                    try {
                      await eraseAllData();
                    } finally {
                      setWiping(false);
                    }
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#C81E1E] px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-65 disabled:cursor-not-allowed"
                >
                  {wiping ? "Erasing…" : "Confirm Wipe"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

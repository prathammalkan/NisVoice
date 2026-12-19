"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Fingerprint,
  Lock,
  ScanFace,
} from "lucide-react";
import { useNisVoice } from "@/components/nisvoice/NisVoiceProvider";
import { NumericKeypad, TonalCard } from "@/components/nisvoice/shared";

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
        setError(`${biometryCapability.label} check did not succeed. Use your PIN.`);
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
      className="fixed inset-0 z-50 overflow-y-auto flex flex-col bg-[var(--nv-canvas)] text-[var(--nv-ink)] safe-top safe-bottom px-6 py-6 [@media(max-height:500px)]:py-2"
    >
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-between [@media(max-height:500px)]:justify-start [@media(max-height:500px)]:gap-2">
        {/* Top Centered Label & Digit Dots */}
        <div className="flex flex-col items-center pt-8 [@media(max-height:500px)]:pt-1 text-center">
          <div className="mb-3 [@media(max-height:500px)]:mb-1.5 inline-flex h-12 w-12 [@media(max-height:500px)]:h-9 [@media(max-height:500px)]:w-9 items-center justify-center rounded-full bg-[var(--nv-accent-soft)] text-[var(--nv-accent-ink)]">
            <Lock className="h-5 w-5 [@media(max-height:500px)]:h-4 [@media(max-height:500px)]:w-4" />
          </div>
          <h1 className="font-display text-[20px] [@media(max-height:500px)]:text-[17px] font-semibold tracking-[-0.02em] text-[var(--nv-ink)]">
            Enter PIN
          </h1>

          <div
            aria-label={`Entered ${pin.length} of up to 8 digits`}
            className="mt-5 [@media(max-height:500px)]:mt-2 flex items-center justify-center gap-2.5"
          >
            {Array.from({ length: 8 }).map((_, idx) => {
              const filled = idx < pin.length;
              const isExtended = idx >= 4;
              return (
                <span
                  key={idx}
                  className={`h-3 w-3 rounded-full transition-transform duration-150 ${
                    filled
                      ? "scale-110 bg-[var(--nv-accent)]"
                      : isExtended
                      ? "bg-[var(--nv-surface-3)] opacity-45"
                      : "bg-[var(--nv-surface-3)]"
                  }`}
                />
              );
            })}
          </div>

          <div className="mt-3 [@media(max-height:500px)]:mt-1 min-h-[36px] [@media(max-height:500px)]:min-h-[24px] flex items-center justify-center">
            {lockedOut ? (
              <div
                role="alert"
                className="inline-flex items-center gap-2 rounded-full bg-[var(--nv-danger-soft)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--nv-danger)]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Too many attempts · Retry in {remainingSec}s</span>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="inline-flex items-center gap-2 rounded-full bg-[var(--nv-danger-soft)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--nv-danger)]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Lower Half: Shared NumericKeypad + Primary Unlock + Tertiary Biometric & Forgot PIN */}
        <div className="w-full max-w-[300px] space-y-3 [@media(max-height:500px)]:space-y-1.5 pb-2 [@media(max-height:500px)]:pb-1">
          <div className="relative">
            <NumericKeypad
              onDigit={handleDigit}
              onBackspace={handleBackspace}
              disabled={lockedOut || checking}
              backspaceDisabled={pin.length === 0}
              surface="canvas"
            />

            {bioReady && (
              <button
                type="button"
                onClick={() => void handleBiometric()}
                disabled={checking}
                aria-label={`Unlock with ${biometryCapability.label}`}
                title={`Unlock with ${biometryCapability.label}`}
                className="nv-btn-tertiary absolute -right-12 bottom-1.5 h-11 w-11 min-w-[44px] text-[var(--nv-accent-ink)] max-[370px]:static max-[370px]:mt-1 max-[370px]:w-full"
              >
                {biometryCapability.faceSupported ? (
                  <ScanFace className="h-5 w-5" />
                ) : (
                  <Fingerprint className="h-5 w-5" />
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="unlock-submit-btn"
            disabled={pin.length < 4 || lockedOut || checking || wiping}
            onClick={() => void handleSubmit()}
            className="nv-btn-primary w-full px-5 text-[14px] [@media(max-height:500px)]:min-h-[44px] [@media(max-height:500px)]:py-2"
          >
            <Lock className="h-4 w-4" />
            {checking ? "Unlocking..." : "Unlock"}
          </button>

          {forgotStep === 0 && (
            <button
              type="button"
              data-testid="forgot-pin-btn"
              onClick={() => setForgotStep(1)}
              className="nv-btn-tertiary w-full text-[12px]"
            >
              Forgot PIN?
            </button>
          )}

          {forgotStep === 1 && (
            <TonalCard
              surface="base"
              radius="md"
              padding="md"
              className="nv-fade-enter space-y-2.5 text-left"
              ariaLabel="Reset Vault Step 1"
            >
              <p className="text-[12px] font-bold text-[var(--nv-danger)]">
                Resetting removes your PIN and erases local data
              </p>
              <p className="text-[11px] leading-relaxed text-[var(--nv-muted)]">
                Forgotten PINs cannot be recovered because local secrets are encrypted with your PIN. Continuing erases expenses, splits, alerts, and notes on this device.
              </p>
              <div className="flex gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setForgotStep(0)}
                  className="nv-btn-secondary flex-1 px-3 text-[12px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="forgot-pin-continue-btn"
                  onClick={() => setForgotStep(2)}
                  className="nv-btn-primary flex-1 px-3 text-[12px]"
                >
                  Continue Reset
                </button>
              </div>
            </TonalCard>
          )}

          {forgotStep === 2 && (
            <div
              role="alertdialog"
              aria-label="Confirm Permanent Vault Erase"
              className="nv-fade-enter rounded-[22px] bg-[var(--nv-danger-soft)] p-4 space-y-2.5 text-left"
            >
              <p className="text-[12px] font-bold text-[var(--nv-danger)]">
                Final confirmation: erase everything?
              </p>
              <p className="text-[11px] leading-relaxed text-[var(--nv-ink)]">
                All on-device data will be erased unless you exported a .nisvault backup or enabled Cloud Sync.
              </p>
              <div className="flex gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={wiping}
                  onClick={() => setForgotStep(0)}
                  className="nv-btn-secondary flex-1 px-3 text-[12px]"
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
                  className="nv-press min-h-[44px] flex-1 rounded-full bg-[var(--nv-danger)] px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-55"
                >
                  {wiping ? "Erasing..." : "Confirm Wipe"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

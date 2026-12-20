# NisVoice (`com.nisvoice.app`) v1.0.0 — Final Pre-Release Gate & Release Readiness Record

**Date:** 2026-12-19  
**Package ID:** `com.nisvoice.app`  
**Version:** `1.0.0`  
**Base Commit:** `080e8e3` (`Ship RECUR-05: Auto-rollover and reschedule passed RecurringEvent occurrences`) + final pre-release parser, mobile keyboard UX, `QuickAmountSheet` fix, CSP sync, and regression tests  
**Final Verdict:** **NO-GO**

> Release remains **blocked (`NO-GO`)** until:
> 1. All **four** Part 4 human checklist items are executed and signed off (`☐ Open` -> `☑ Done-by-[name]-on-[date]`).
> 2. Explicit release confirmation on Part 3.2 (`.env` currently injects `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` pointing at `hrdrsahopyiopynkkinx.supabase.co` into `out/` vs dormant local-only build) and Part 3.3 (`style-src 'self' 'unsafe-inline'` open exception for React/Recharts).
> 3. Final uncommitted release changes are committed and verified with a clean `git status --short`.

---

## 1. `RECUR-01` through `RECUR-05` Changelog, Notification Verification & Live UX Fixes

| Item | Commit | Summary of Implemented Behavior & Files | Verification Status |
| :--- | :--- | :--- | :--- |
| **RECUR-01** | `9fb24d5` | Added `getNextOccurrence(event, now)` (`ledger-math.ts`, anchoring monthly/yearly occurrences at 23:30 local time with month-length clamping) and optional `cadence`, `monthOfYear`, `notificationIds`, `scheduledForOccurrenceAt` fields. | **PASS** (`NV-M09`) |
| **RECUR-02** | `aabf2ca` | Added `scheduleRecurringAlarms` (`src/lib/nisvoice/native/notifications.ts`) using shared `NotificationDriver` (`48h/12h/0h` for `Trial Exit` / `Subscription`; `24h/2h/0h` for `Warranty` / `EMI / Bill`); wired create/update/delete/undo/rationale/demo scheduling & cancellation. | **PASS** (`NV-B07`, `NV-S18`) |
| **RECUR-03** | `efefba4` | Added `bucketScheduleItems` combining `ReminderEntry` and `RecurringEvent` next occurrences across Schedule Timeline, donut chart, Capture/Today KPIs, and BottomNav badge. | **PASS** (`NV-M10`, Playwright `FINAL-09`) |
| **RECUR-04** | `0486fbd` | Aligned toast copy (`"alerts set for 48h & 12h before"` / `"24h & 2h before"`) and `RadarCalendarView.tsx` subtitle copy with scheduled offsets. | **PASS** (Playwright `FINAL-09`) |
| **RECUR-05** | `080e8e3` | Added `reconcileRecurringEvents` / `reconcileRecurringAlarms` on mount/hydrate, resume, unlock, backup import, and cloud sync to cancel stale alarms and schedule the next occurrence. | **PASS** (`NV-S19`, Playwright `RECUR-05`) |

### Physical-Device Notification Verification Result (Part 1)
- **Status:** **PASS (Verified Live on `CPH2251` Hardware)**
- **Device Tested:** Oppo `CPH2251` (`JRRWPFJVONWO8LN7`, Android 13 SDK 33, ColorOS).
- **Procedure & Observed Hardware Evidence:**
  1. Disabled `auto_time` via Android `Date & time` settings and set device clock to `Sat Dec 19 21:27:00 IST 2026`.
  2. Created monthly `EMI / Bill` recurring alert `Power` for day `19` (`Monthly Alert` -> `Alerts set for 24h & 2h before each cycle`; observed toast `"Power — alerts set for 24h & 2h before"`).
  3. Confirmed Android `AlarmManager` registered `origWhen=2026-12-19 21:30:00.000` (`TimedNotificationPublisher`, `flags=0x4`, `window=+1m38s622ms`).
  4. Backgrounded NisVoice (`KEYCODE_HOME`) and locked the screen (`KEYCODE_SLEEP`, `mWakefulness=Dozing`; ColorOS `OplusHansManager` froze `uid: 10367 com.nisvoice.app`).
  5. Inspected `adb shell dumpsys notification --noredact` and `dumpsys alarm` after `21:30`:
     - **`NotificationRecord(pkg=com.nisvoice.app id=909966414 channel=nisvoice-alerts importance=4)`** posted at **`when=1797696011176` (`2026-12-19 21:30:11.176`)** (`+1` wakeup, `mSoundNotificationKey` & `mVibrateNotificationKey` active).
     - Payload verified: `android.title="Bill Due Reminder"`, `android.text="2h left — Power"`.
  6. Restored automatic device clock (`auto_time=1`).

### Live Device Parser & Mobile Keyboard UX Fixes Resolved During Gate
- **Parser (`src/lib/nisvoice/parser.ts`, `test/nisvoice-parser.test.ts` `NV-P16`):**
  - Stopped bare `1900–2099` rupee amounts from being stripped as calendar years when no month/date context is present; scoped `IDENTIFIER_NUMBER_PATTERN`.
  - Prevented bare keywords (`wifi`, `locker`) inside paid spend phrases from misrouting expenses into Vault Notes, kept timestamped paid bills (`Paid ... bill at 8pm`) as spends, and added `sent`, `transferred`, `booked`, `gave`, `donated`, `credited`, `debited` plus `gpay`/`upi`/`phonepe`/`paytm` handling and leading `to`/`from` cleanup.
- **Mobile Keyboard UX (`src/lib/nisvoice/use-mobile-keyboard.ts`, Capture, Quick Amount, modals/tabs):**
  - Added `hideMobileKeyboard()` and `useMobileKeyboardOpen()`, hiding `BottomNav` while the soft keyboard is open.
  - Added live classification preview pill (`composer-inline-status`), inline Save action (`composer-save-btn`), `enterKeyHint` hints, and `Enter` submission across Capture, Quick Amount note, Edit modal, Vault PIN/E2EE/backup forms, and Advanced decrypt/export inputs.
  - Fixed `QuickAmountSheet.tsx` focus/backdrop collapse bug where synchronous `onFocus` keypad hiding shrunk the bottom sheet mid-tap and hit backdrop `onClick` dismissal; `showKeypad` now tracks `keyboardOpen` cleanly and backdrop clicks ignore pointer-downs originating inside the sheet.
  - Re-tested live on `CPH2251`: `"paid 2000 to harpal"` classified as `Expense · Harpal ₹2,000` and saved directly above keyboard (`composer-save-btn` bottom `328 <= 472`); `"sent 1999 to ravi via gpay"` submitted via `KEYCODE_ENTER`; updated `app-debug.apk` (`15,116,481` bytes) confirmed `Optional spend note` focus inside `QuickAmountSheet` stays open (`sheetStillOpen: true`, `keypadHidden: true`, `hasShowKeypadBtn: true`, `saveBottomCss: 450 <= 472`) and saves `Paid ₹245 Chai` into `₹670 Today` without dismissing the keyboard first.

---

## 2. Full Regression Gate Results (Part 2.1)

All 6 required checks ran after the final code/test edits (`src/components/nisvoice/QuickAmountSheet.tsx`, `playwright/nisvoice.spec.ts`):

| Check | Command | Outcome | Observed Result |
| :--- | :--- | :--- | :--- |
| TypeScript | `npx tsc --noEmit` | **PASS** | Exit 0 (0 errors) |
| ESLint | `npm run lint` | **PASS** | Exit 0 (0 errors/warnings) |
| Unit & Security Tests | `npm test` | **PASS** | **71 / 71 passed** across all 7 test files (`NV-B01..B07`, `NV-M01..M10`, `NV-NAT01..03`, `NV-P01..P16`, `NV-SEC01..SEC10`, `SHARED-01..05`, `TOKENS-01`, `NV-S01..S19`; 0 failed, 0 skipped) |
| Production Build & CSP | `npm run build` + `harden-static-csp.mjs --sync-vercel` | **PASS** | Next.js 16.5.1 static export succeeded; 7/7 HTML files hardened; 36/36 unique `script-src` SHA-256 hashes synced to `vercel.json` (`Missing in vercel.json: []`, `Extra in vercel.json: []`) |
| Android JVM Tests & Compile | `npm run android:test -- --rerun-tasks` | **PASS** | `318 actionable tasks: 318 executed`; **10 / 10 passed** (`MainActivityTest`: `tests=3 failures=0 errors=0 skipped=0`, `SensitiveClipboardPluginTest`: `tests=7 failures=0 errors=0 skipped=0`); `compileDebugAndroidTestJavaWithJavac` passed |
| Playwright E2E Suite | `npm run playwright:e2e` | **PASS** | **21 / 21 passed** in `49.0s` (`playwright/nisvoice.spec.ts`, including PIN-disable unseal, `RECUR-05`, and `DEVICE-UX`) |

---

## 3. Security & Scope Re-Verification Results (Part 2.2 & Part 2.4)

| Verification Item | Status | Observed Evidence |
| :--- | :--- | :--- |
| **Biometric Vault Key ACL (no `AccessControl.NONE`)** | **PASS** | Repo-wide search for `AccessControl` finds only `AccessControl.BIOMETRY_ANY` + `authValidityDuration: 0` in `src/lib/nisvoice/native/security-bridge.ts` (line 234) and test assertions (`test/nisvoice-bridges.test.ts`); zero `AccessControl.NONE` paths exist in application/plugin code (`NV-B05`). Class 2 biometric rejection confirmed live on `CPH2251`. |
| **Cloud Sync Salt Resolution (no silent overwrite)** | **PASS** | `ensureUserSyncSalt` in `src/lib/nisvoice/sync/supabase-sync.ts` (lines 350–410) throws on Supabase select errors and malformed salts, uses `upsert(..., { onConflict: 'user_id', ignoreDuplicates: true })` / `.update(...).is('encryption_salt', null)` only when unset, and verifies the canonical salt (`NV-SEC10`). |
| **PIN Disable IndexedDB Unsealing Order** | **PASS** | `disablePinLock` in `src/components/nisvoice/NisVoiceProvider.tsx` (lines 1165–1176) writes `lockEnabled: false` via `store.updateSettings(...)` while seal context is still set before clearing biometrics and calling `driver.setSealContext(null)`. Covered permanently in `playwright/nisvoice.spec.ts` (lines 99–102) and re-confirmed live across cold restarts on `CPH2251`. |
| **Multi-Currency Isolation** | **PASS** | Spends, IOUs, and Trip Groups freeze explicit currency values; `ledger-math.ts` summarizes strictly per currency without silent relabeling across currency switches (`NV-M07`, `NV-S13`, `FINAL-03`). |
| **No Unprotected One-Tap Destructive Deletes** | **PASS** | Entry deletions occur inside edit modals/sheets (`EditEntrySheet`, `EditGroupExpenseModal`, `RecurringCalendarSheet`) with 5s Undo toast; Group delete, Cloud account delete, Erase All Data, and Forgot PIN reset require explicit two-step confirmation (`Confirm Delete Group`, `Confirm Delete Cloud Account`, `Confirm Wipe`), verified via codebase search and Playwright (`FINAL-01`, `FINAL-05`). |
| **Part 2.4 Deferred / Rejected Scope Check** | **PASS** | Git log (`663c1e5`) and repo search confirm deferred/rejected items (`DesignPrimitives`, `@capacitor/network`, `ACCESS_NETWORK_STATE`) remain completely absent across source and manifests. |

---

## 4. Real Physical Android Device Manual Walkthrough (Part 2.3)

**Device Tested:** Oppo `CPH2251` (`JRRWPFJVONWO8LN7`, Android 13 SDK 33)

| Step | Walkthrough Flow | Status | Observed Evidence |
| :--- | :--- | :--- | :--- |
| 01 | Cold install fresh APK & `FLAG_SECURE` | **PASS** | Uninstalled prior build, cold-installed fresh `app-debug.apk`, `LaunchState: COLD` (`2338ms`), `dumpsys window windows` confirmed `SECURE` (`screencap` returns 0 bytes while foregrounded). |
| 02 | First-run Demo / Exit Demo paths | **PASS** | `Try a Demo Instead` seeded `₹425 Today`, `3 Friends`, `10 Schedule`, granted native `POST_NOTIFICATIONS` + `nisvoice-alerts` channel; `Exit Demo & Clear Sample Data` cancelled demo alarms (`reason=alarm_cancelled`) and cleared sample items. |
| 03 | Voice Capture (`@capacitor-community/speech-recognition`) & Text Capture | **PASS** | `Tap & Speak Your First Capture` -> `Continue to Mic` -> granted native `RECORD_AUDIO` -> Android recognizer (`en-IN`, `SodaSpeechRecognizer`/`NetworkSpeechRecognizer`) opened `BUILTIN_AUDIO_ROUTE` and recovered cleanly on `NO_SPEECH_DETECTED`; live `"paid 2000 to harpal"` & `"sent 1999 to ravi via gpay"` saved via inline Save & `KEYCODE_ENTER`. |
| 04 | Quick Amount mode (`NumericKeypad`, note focus, direct Save) | **PASS** | Entered `245` via keypad (`₹245 Today`); on final `15,116,481`-byte APK, tapping `Optional spend note` kept `quick-amount-sheet` open, hid keypad via `keyboardOpen`, kept `quick-amount-save-btn` above keyboard (`bottom 450 <= 472`), and saved `Paid ₹245 Chai` into `₹670 Today`. |
| 05 | All 4 tabs (`Capture`, `Schedule`, `Money`, `Vault`) | **PASS** | Navigated across all 4 tabs cleanly with keyboard-aware `BottomNav` hide/restore. |
| 06 | Settings & Advanced Settings | **PASS** | Opened `Settings` and `Advanced Settings` sheets; verified controls and keyboard behavior. |
| 07 | PIN enable + PIN disable (unsealing fix) | **PASS** | Enabled `4291` -> `force-stop` + cold restart showed `"Enter PIN"` blocking DOM data; unlocked, ran `Disable` -> `4291` -> `Confirm Disable`; `force-stop` + cold restart (`1459ms`) opened unlocked with `₹245 Today` preserved. |
| 08 | Biometric unlock | **PASS** | `CPH2251` displayed fallback notice: `"Biometric unlock is unavailable on this device because it only supports Class 2 biometrics. Device PIN unlock is required."` (`AUD-001` Class 2 rejection verified on device). |
| 09 | Cloud sync UI state | **PASS** | Displayed `Google Cloud Sync · End-to-end encrypted sync ready · Ready` and `Sign in with Google` (live OAuth/sync against Supabase remains in Part 4). |
| 10 | Recurring Event creation + **real OS notification receipt** | **PASS** | Monthly `EMI / Bill` alert `Power` fired real Android notification `id=909966414` (`Bill Due Reminder` / `2h left — Power`) on `nisvoice-alerts` at `21:30:11.176` under `mWakefulness=Dozing` & `OplusHansManager` freeze. |
| 11 | Erase All Data -> clean first-run state | **PASS** | Re-verified on final `15,116,481`-byte APK: `Erase All Data` -> `Confirm Wipe` -> `force-stop` + cold start restored clean onboarding (`One messy line. Four calm workspaces.`, `₹0 Today`, `0 Friends`, `0 Schedule`) with `0` active NisVoice alarms (`[]`). |

---

## 5. Final Security & Privacy Sign-Off (Part 3)

### 3.1 `npm audit`
- **`npm audit --omit=dev` (runtime dependencies):** **0 vulnerabilities** (exit 0).
- **`npm audit` (full, including devDependencies):** **4 moderate** severity advisories (`css-what` `2.0.0 - 8.0.0` via `css-select` -> `node-html-parser` -> `@capacitor/assets`), **0 high**, **0 critical**. `@capacitor/assets` is a build/icon CLI devDependency only and is never bundled into `out/`, Android, or iOS.

### 3.2 Shipped `out/` Secret / Staging / Debug Scan
- Scanned all **112** files in `out/` for Gemini keys (`AIza*`), JWTs, `sb_secret_*`, `service_role`, private keys, `sk-*` keys, debug flags (`CAPACITOR_DEBUG`, `webContentsDebuggingEnabled`, `NEXT_PUBLIC_DEBUG`, `__DEBUG__`, `DEBUG_MODE`), and staging/localhost URLs:
  - **0 secrets, 0 private keys, 0 `service_role`, 0 `sb_secret_*`, 0 Gemini keys, 0 debug flags** found.
  - Single `http://localhost:9999` string in `out/_next/static/chunks/3-gcacirduyqq.js` is `@supabase/auth-js`'s library `DEFAULT_OPTIONS` constant, overridden when a Supabase URL is configured.
  - **OPEN BUILD CONFIG FLAG:** `.env` bakes `NEXT_PUBLIC_SUPABASE_URL=https://hrdrsahopyiopynkkinx.supabase.co` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xpuDm2F56WWaBGtYjGCRxQ_TmeYAxqX` into `_next/static/chunks/0ctqo9_zga1p3.js` and `354kz9x_fwlh2.js`. These are public client Supabase credentials (not secret keys), meaning the built artifact runs with Cloud Sync UI `Ready` pointing at `hrdrsahopyiopynkkinx.supabase.co` unless built without `.env` for a dormant `local-only` bundle.

### 3.3 Production CSP (`vercel.json` + `out/*.html`)
- `node scripts/harden-static-csp.mjs --sync-vercel` synced **36 unique `script-src` SHA-256 hashes** across all 7 HTML exports and `vercel.json` (`Missing in vercel.json: []`, `Extra in vercel.json: []`).
- `script-src` permits `'self'` and exact SHA-256 hashes only: **0 `'unsafe-inline'` in `script-src`**, **0 `'unsafe-eval'`**.
- **OPEN EXCEPTION:** `style-src 'self' 'unsafe-inline'` remains present in `vercel.json` and all 7 static HTML `<meta>` tags (used for React/Recharts inline styles).

### 3.4 App Permissions (`AndroidManifest.xml`)
- App `android/app/src/main/AndroidManifest.xml` declares only `RECORD_AUDIO`, `INTERNET`, `USE_BIOMETRIC`, `POST_NOTIFICATIONS`, `VIBRATE`, plus `<queries>` for `android.speech.RecognitionService`.
- Merged debug manifest (`android/app/build/intermediates/merged_manifest/debug/processDebugMainManifest/AndroidManifest.xml`) adds only expected Capacitor/AndroidX entries: `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `SCHEDULE_EXACT_ALARM`, `USE_FINGERPRINT`, and `com.nisvoice.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
- `@capacitor/network`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, location, camera, and external-storage permissions are **absent**.

### 3.5 `/privacy/` and `/terms/` Accuracy Audit
- Reviewed `src/components/nisvoice/PrivacyPolicyDetails.tsx`, `src/app/privacy/page.tsx`, and `src/app/terms/page.tsx` against current app behavior:
  - Accurately describe local IndexedDB storage, Web Speech API / OS speech recognition audio disclosure (`Google Speech Services on Android / Chrome, or Apple Siri Dictation on iOS`), 120,000-iteration PBKDF2-SHA256 PINs, AES-256-GCM `.nisvault` backups, optional Custom AI Key (Gemini) in `Settings -> Advanced`, optional E2EE Supabase Google Cloud Sync with `FORCE ROW LEVEL SECURITY`, local wipe in `Vault -> Lock & Backups`, and `/delete-account` cloud deletion flow.
  - Registered postal/mailing address and independent legal counsel approval remain open in Part 4.

---

## 6. Part 4 — Human Release Checklist (Outside Codebase)

- ☐ Open — **Live Supabase + Google OAuth test:** Two real devices/accounts against a staging Supabase project: sign in, sync, force a conflict, confirm Last-Write-Wins resolves correctly, run `nisvoice_delete_my_account()` and confirm all rows are actually gone. *(DONE = a written note of what was tested and the result, by a human who actually ran it.)*
- ☐ Open — **Live Gemini API key test:** A real Google AI Studio key, run AI Split against 5–10 real varied sentences, confirm responses validate against the schema and don't silently fall back every time, including at least one failure case (bad key, rate limit) and how the app handled it. *(DONE = a written note of what was tested, including at least one failure case and how the app handled it.)*
- ☐ Open — **macOS + Xcode iOS build:** Full `npx cap sync ios`, Xcode archive build, run on Simulator and at least one physical iOS device, test Face ID, confirm `PrivacyInfo.xcprivacy` validates in App Store Connect without warnings. *(DONE = a successful signed build artifact exists and has been installed/run on a real iOS device at least once.)*
- ☐ Open — **Legal & DPDP compliance:** A real registered postal/mailing address added to the Grievance Officer section, and the final `/terms/` and `/privacy/` pages reviewed and approved by an actual lawyer (not self-reviewed). *(DONE = counsel sign-off in writing, address live on both pages.)*

---

## 7. Final Verdict

- **Final Verdict:** **NO-GO**  
  Code, security verification, regression gates, and physical Android (`CPH2251`) testing—including real background/Doze OS notification delivery—all passed. Release remains **NO-GO** strictly until every Part 4 human item (`☐ Open` above) is signed off, `.env` (`hrdrsahopyiopynkkinx.supabase.co`) and `style-src 'unsafe-inline'` are explicitly confirmed, and all changes are committed cleanly.

---

## 8. Working Tree Status (`git status --short`)

- **Clean tree confirmed?** **NO** (uncommitted changes remain in working tree; commit before release tagging):
  - `M playwright/nisvoice.spec.ts`
  - `M src/components/nisvoice/AdvancedSettingsSheet.tsx`
  - `M src/components/nisvoice/CaptureTab.tsx`
  - `M src/components/nisvoice/EditEntrySheet.tsx`
  - `M src/components/nisvoice/GroupSplitsView.tsx`
  - `M src/components/nisvoice/MoneyTab.tsx`
  - `M src/components/nisvoice/NisVoiceApp.tsx`
  - `M src/components/nisvoice/QuickAmountSheet.tsx`
  - `M src/components/nisvoice/RadarCalendarView.tsx`
  - `M src/components/nisvoice/TodayTab.tsx`
  - `M src/components/nisvoice/VaultTab.tsx`
  - `M src/lib/nisvoice/parser.ts`
  - `M test/nisvoice-parser.test.ts`
  - `M vercel.json`
  - `?? docs/NISVOICE_RELEASE_READINESS.md`
  - `?? src/lib/nisvoice/use-mobile-keyboard.ts`

# NisVoice (`com.nisvoice.app`) v1.0.0 — Final Pre-Release Gate & Release Readiness Record

**Date:** 2026-12-23  
**Package ID:** `com.nisvoice.app`  
**Version:** `1.0.0`  
**Verified Engineering Head:** `073a970` (`Ship HW-02: Add isListening watchdog for swallowed Android speech errors`) + synced `vercel.json` & readiness doc commit on `main`  
**Final Verdict:** **NO-GO**

> Release remains **blocked (`NO-GO`)** strictly until the **four** Part 4 human checklist items below are completed and signed off (`☐ Open` -> `☑ Done-by-[name]-on-[date]`).

---

## 1. Release Closure Changelog (`HW-01` through `HW-05` & Prior Milestones)

Prior release milestones verified in earlier rounds and preserved in git history:
- `RECUR-01`..`05` (`080e8e3`): Recurring occurrence scheduling (`48h/12h/0h` trials/subscriptions, `24h/2h/0h` bills/warranties), schedule bucketing, toast/calendar alignment, and occurrence rollover reconciliation.
- `CLOSE-01`..`10` (`26284f9`..`3d3ec02`): Cross-round integration and UX fixes (group currency `+ New`, cross-device reminder/recurring alarm rescheduling, Pre-Alarms toggle cancel/reschedule, yearly cadence calendar display, naming cleanup, unified alert creation, group header action clarity, backup cross-references, demo clear toggle, Vault Note delete hierarchy).
- `LIVE-01`..`04` (`656cd63`..`10a506f`): PWA manifest token/copy alignment, bridge terminology sweep, scoped `/terms/` platform availability (`web` and `Android`), and dynamic build-time `sitemap.xml` `lastmod`.

| Item | Status | Commit(s) | Files Changed | Verification Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **HW-01** | **CLOSED** | `3837638` | `eslint.config.mjs` | Added `.vercel/**` and `.turbo/**` to `globalIgnores`; verified `npm run lint` exits `0` with local `.vercel/output/static/` present. |
| **HW-02** | **CLOSED** | `2837500`, `073a970` | `src/lib/nisvoice/native/speech.ts`, `src/components/nisvoice/CaptureTab.tsx`, `test/nisvoice-bridges.test.ts`, `playwright/nisvoice.spec.ts` | Preserves `partialResults` across a 400 ms grace window after `listeningState: stopped`; polls `SpeechRecognition.isListening()` to recover from swallowed Android `"No match"` / `"Client side error"` callbacks; keeps failed mic attempts as `TEXT` on subsequent typed saves. Verified via `NV-B04`, Playwright (`HW-02`), and live vivo V2427 hardware (`"Gate code 4491"` captured 136 ms after `stopped`; timeout recovery `ime=[mInputShown=false]`, `mic=[Speak]`, calm banner; `"Paid 240 chai"` tagged `TEXT`). |
| **HW-03** | **CLOSED** | `9bd938f`, `02b2ab8` | `android/app/src/main/java/com/nisvoice/app/BatterySettingsPlugin.java`, `MainActivity.java`, `BatterySettingsPluginTest.java`, `MainActivityTest.java`, `notifications.ts`, `share.ts`, `storage.ts`, `BatteryWhitelistPrompt.tsx`, `NisVoiceProvider.tsx`, `NisVoiceApp.tsx`, `AdvancedSettingsSheet.tsx`, `UndoToast.tsx`, `test/*`, `playwright/nisvoice.spec.ts` | One-time OEM battery optimization education banner (`batteryWhitelistPromptShown`) shown after notification rationale is accepted; deep-links via `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS` (`ACTION_APPLICATION_DETAILS_SETTINGS` / `ACTION_SETTINGS` fallback); re-openable in `Settings -> Advanced -> Allow Background Alerts`. Hardware verification caught & fixed Capacitor `registerPlugin` Proxy async `.then()` trap in both `BatterySettings` and `SensitiveClipboard` (`02b2ab8`), then verified full OS intent launch (`com.iqoo.powersaving/.BackgroundHighUsageActivity` -> `user,com.nisvoice.app,10365` whitelisted -> `PROMPT_AFTER_2ND_REMINDER: NONE`). |
| **HW-04** | **CLOSED (with HW-04.3 HW note)** | Verification only | N/A (physical device tests on vivo V2427, `UID 10365`) | Executed all 3 incomplete physical checks cleanly on vivo V2427 (`Android 16`, OriginOS 6):<br>1. **1.10 Erase All Data — PASS** (`0` active `TimedNotificationPublisher` alarms post-wipe, clean onboarding restored across cold restart).<br>2. **3.2 Natural Doze — PASS** (`"Doze Idle Test"` scheduled `03:34:00.000 +05:30`, delivered at `03:34:00.048 +05:30` [**+48 ms**] while device was in genuine Deep Doze `deep-idle: -13m3s741ms`).<br>3. **4.3 Biometric Mismatch — STILL UNTESTABLE ON CURRENT HARDWARE** (device has Class 2 Face only `biometricStrength=4095`, `0` Class 3 fingerprints enrolled, `strongBiometryIsAvailable: false`; `AUD-001` blocks weak biometrics and enforces PIN-only fallback). |
| **HW-05** | **CLOSED** | `934005b` | `package.json`, `scripts/harden-static-csp.mjs`, `README.md`, `docs/NISVOICE_RELEASE_PLAYBOOK.md`, `test/nisvoice-native-build.test.ts` | Enforced `--sync-vercel --verify-vercel` inside `build:prod` and `deploy`, plus `csp:verify` and `NV-NAT04`; verified `36` SHA-256 hashes synced cleanly with `0 missing, 0 extra`. |

---

## 2. Final Full Regression Gate Results (Post-Final Code Edit `073a970`)

| Check | Command | Outcome | Observed Result |
| :--- | :--- | :--- | :--- |
| TypeScript | `npx tsc --noEmit` | **PASS** | Exit `0` (`0` errors) |
| ESLint | `npm run lint` | **PASS** | Exit `0` (`0` errors/warnings; `.vercel/**` ignored) |
| Unit & Security Tests | `npm test` | **PASS** | **78 / 78 passed** (`0` failed, `0` skipped) |
| Production Build & CSP | `npm run build:prod` + `npm run csp:verify` | **PASS** | Next.js 16.5.1 static export succeeded (`7/7` HTML files hardened); **36** `script-src` SHA-256 hashes synced and verified against `vercel.json` (`0 missing, 0 extra`) |
| Android JVM Tests & Compile | `npm run android:test -- --rerun-tasks` | **PASS** | `318 actionable tasks: 318 executed`; **14 / 14 passed** (`BatterySettingsPluginTest`: `4`, `MainActivityTest`: `3`, `SensitiveClipboardPluginTest`: `7`); `compileDebugAndroidTestJavaWithJavac` passed |
| Playwright E2E Suite | `npm run playwright:e2e` | **PASS** | **32 / 32 passed** (`1.7m`), including `HW-02` and `HW-03` |

---

## 3. Physical Hardware Re-Verification Evidence (`vivo V2427`)

- **Device Tested:** `vivo V2427` (`10BF3A0C3M002LE`, `product:V2427i`, **Android 16 / SDK 36**, OriginOS 6, `UID 10365`)

| Check | Status | Actual Hardware Observation & Timestamps |
| :--- | :--- | :--- |
| **HW-02: Voice grace window, silent error watchdog & `TEXT` source** | **PASS** | Silent `Speak` timeout hit OS `No match` (`03:08:47.997`), watchdog exited listening cleanly (`mInputShown=false`, button back to `Speak`, calm `"Give it a second and try again."` banner); rapid re-tap recovered cleanly (`03:08:42.762 -> .773` -> `Speak`); typed `"Paid 240 chai"` after voice failure showed badge `TEXT`. Live voice input (`"I paid 240 rupees of petrol via upi, Rohan owes me 400 launch ,, Gate code 4491"`) captured trailing `"Gate code 4491"` (`partialResults` at `03:14:05.624`, **136 ms after** `listeningState: {"status":"stopped"}` at `03:14:05.488`, cleanup at `03:14:05.897`, badge `VOICE`). |
| **HW-03: OEM battery whitelist prompt & OS intent bridge** | **PASS** | On clean APK install, saving `"Hotstar 7 day trial ends Sunday 6pm"` showed `Reminder permission prompt` (`Allow Alerts`) -> granted `POST_NOTIFICATIONS` -> displayed `Battery optimization notice` -> `Open Battery Settings` launched `com.iqoo.powersaving/.BackgroundHighUsageActivity` -> switching NisVoice to `"Allow background power usage"` added `user,com.nisvoice.app,10365` to `dumpsys deviceidle whitelist`. Creating `"Prime 5 day trial ends Friday"` produced `PROMPT_AFTER_2ND_REMINDER: NONE`. `Settings -> Advanced -> Allow Background Alerts` launched `com.iqoo.powersaving/.activity.ExcessivePowerDescriptionActivity`. |
| **HW-04.1: Erase All Data (Part 1.10)** | **PASS** | `Vault -> Lock & Backups -> Erase All Data -> Confirm Wipe` -> `am force-stop` + cold restart (`TotalTime: 1400ms`) restored clean first-run hero (`One messy line. Four calm workspaces.`, `Tap & Speak Your First Capture`, `₹0 Today`, `0 Friends`, `0 Schedule`, `App Lock: Off`, `Screen Blur: On`, `Theme` options present), `NOTIF_MATCH_COUNT: 0`, and **`0` active `TimedNotificationPublisher` alarms** in `dumpsys alarm` (only cancelled historical entries remained). |
| **HW-04.2: Natural Doze (Part 3.2)** | **PASS** | With `"Allow background power usage"` enabled (`user,com.nisvoice.app,10365`), scheduled `"Doze Idle Test"` (`Free Trial Alert`, `rem_43ad1242-202`, `id=893700594`) for `2026-12-23 03:34:00.000 +05:30` (`RTC_WAKEUP`, `flags=0x9`, `allow-listed`), backgrounded app via Home, unplugged USB (`mCharging=false`), and left screen off/untouched ~18 minutes. `dumpsys deviceidle` confirmed genuine Deep Doze (`Idling history: deep-idle: -13m3s741ms`). Reconnected at `03:35:08 IST`: `dumpsys notification --noredact` confirmed `NotificationRecord(0x05f508f1: pkg=com.nisvoice.app id=893700594 channel=nisvoice-alerts)` delivered at `when=1797977040048` (**`2026-12-23 03:34:00.048 +05:30`**, **+48 ms** vs scheduled). |
| **HW-04.3: Biometric Mismatch (Part 4.3)** | **UNTESTABLE ON CURRENT HARDWARE** | `dumpsys biometric` showed `ID(1) modality 8 oemStrength=4095` (Class 2 Face) and `ID(0) modality 2 oemStrength=15` (Class 3 Fingerprint), `dumpsys fingerprint` showed only `sensorId=1` Class 2 Face auth events (`0` enrolled fingerprints), and `NativeBiometric.isAvailable` returned `{"biometryType":6,"deviceIsSecure":true,"strongBiometryIsAvailable":false,"errorCode":3,"isAvailable":false,"authenticationStrength":0}`. `AUD-001` blocks weak biometrics and enforces PIN-only fallback; physical wrong-finger rejection cannot be executed on this device until a Class 3 fingerprint is enrolled. |

---

## 4. Security & Privacy Sign-Off Summary (Post-`073a970` Build)

- **Biometric Key ACL:** Repo scan of `src/`, `android/`, `test/` finds **0** occurrences of `AccessControl.NONE`; `src/lib/nisvoice/native/security-bridge.ts` enforces `AccessControl.BIOMETRY_ANY` + `authValidityDuration: 0` (`NV-B05`).
- **`npm audit --omit=dev` (shipped runtime deps):** **0 vulnerabilities** (`found 0 vulnerabilities`).
- **`npm audit` (full incl. devDependencies):** **11 vulnerabilities (2 moderate, 9 high)** across CLI/asset tooling (`css-what` `2.0.0 - 8.0.0`, `domutils` `<=4.0.2`, `plist` `<5.0.1` via `@capacitor/assets` / `@capacitor/cli`); dev/build CLI tools only, not bundled into `out/`, Android, or iOS.
- **`out/` Secret & Debug Scan (`113` files):** **0** embedded secrets, Gemini keys (`AIza*`), private keys, or native debug flags. Single `sb_secret_` string in `out/_next/static/chunks/3-gcacirduyqq.js` is `@supabase/auth-js`'s own key-prefix classifier (`startsWith("sb_publishable_")||a.startsWith("sb_secret_")`). Two chunks (`2pehvjy31x_7s.js`, `33a6z4vw9b-eq.js`) contain public client Supabase config (`NEXT_PUBLIC_SUPABASE_URL` / publishable key from `.env`).
- **CSP (`vercel.json` + `out/*.html`):** `csp:verify` confirmed all `7/7` HTML files and `vercel.json` share the exact **36** `script-src` SHA-256 hashes (`0 missing, 0 extra`), with **0 `'unsafe-inline'`** in `script-src` and **0 `'unsafe-eval'`** (`style-src 'self' 'unsafe-inline'` remains for React/Recharts inline styles).
- **`AndroidManifest.xml`:** App manifest declares only `RECORD_AUDIO`, `INTERNET`, `USE_BIOMETRIC`, `POST_NOTIFICATIONS`, `VIBRATE` (+ `<queries>` `android.speech.RecognitionService`); merged debug manifest adds only `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `SCHEDULE_EXACT_ALARM`, `USE_FINGERPRINT`, and `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. No `@capacitor/network`, location, camera, or external-storage permissions exist.

---

## 5. Part 4 — Remaining Human Checklist (Outside Codebase)

- ☐ Open — **Live Supabase + Google OAuth test:** Two real devices/accounts against a staging Supabase project: sign in, sync, force a conflict, confirm Last-Write-Wins resolves correctly, run `nisvoice_delete_my_account()` and confirm all rows are actually gone. *(DONE = a written note of what was tested and the result, by a human who actually ran it.)*
- ☐ Open — **Live Gemini API key test:** A real Google AI Studio key, run AI Split against 5–10 real varied sentences, confirm responses validate against the schema and don't silently fall back every time, including at least one failure case (bad key, rate limit) and how the app handled it. *(DONE = a written note of what was tested, including at least one failure case and how the app handled it.)*
- ☐ Open — **macOS + Xcode iOS build:** Full `npx cap sync ios`, Xcode archive build, run on Simulator and at least one physical iOS device, test Face ID, confirm `PrivacyInfo.xcprivacy` validates in App Store Connect without warnings. *(DONE = a successful signed build artifact exists and has been installed/run on a real iOS device at least once.)*
- ☐ Open — **Legal & DPDP compliance:** A real registered postal/mailing address added to the Grievance Officer section, and the final `/terms/` and `/privacy/` pages reviewed and approved by an actual lawyer (not self-reviewed). *(DONE = counsel sign-off in writing, address live on both pages.)*

---

## 6. Final Verdict & Working Tree Status

- **Final Verdict:** **NO-GO** — All hardware-findable issues are fixed or honestly mitigated; release remains blocked strictly on the 4 human checklist items above.
- **Git & Remote State:** Working tree clean (`git status --short` empty) with `main` pushed to `origin`.

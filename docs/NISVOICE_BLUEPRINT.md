# NisVoice — Product & Engineering Blueprint

**Tagline:** *"Say it once. Stay organized."*  
**Package ID:** `com.nisvoice.app`  
**Architecture:** 100% Offline-First Local Engine (`IndexedDB` + Deterministic NLP Parser) · Next.js Static Export (`out/`) · Capacitor Native Shell (Android APK/AAB + 1-Step iOS Pipeline)

---

## 1. Why NisVoice Exists (What Paywalled Apps Lock Away)

Everyday tools split your life into painful silos and lock core features behind monthly paywalls:
1. **AI voice-dump apps** (AudioPen, Motion) charge **$10–$30/month** just to turn one messy spoken sentence into clean action items.
2. **Split trackers** (Splitwise) throttle free users with **daily expense caps and cooldown timers**.
3. **Subscription/trial trackers** (Rocket Money) charge monthly fees just to warn you before free trials auto-debit.
4. **Personal finance apps** force **8 taps and accounting forms** just to log `₹240 petrol`.

**NisVoice** combines all four into **one zero-paywall, zero-login, offline-first daily companion**: speak or type **one messy sentence in 2 seconds**, and the engine automatically splits it into structured **Money**, **Friends**, **Schedule / Trial Alerts**, and **Vault Notes**.

---

## 2. The 4-Pillar Product Mixture

A single capture like:
> *"Paid 240 petrol via UPI, Aman owes me 800 dinner, Netflix 7 day trial ends Sunday, gate code 4491"*

routes offline in `< 5 ms` into four clean structures:

| Pillar | What It Captures | Daily Value |
| :--- | :--- | :--- |
| **1. Quick Money Flow** | Instant spends (`₹240 · Fuel · UPI`) & income/refunds | Zero accounting forms; instant daily & monthly pulse |
| **2. Friends & Groups** | Net lent/borrowed balances + multi-way splits (`split 1200 dinner with Aman, Riya`) | Unlimited splits, Who Pays Whom (Fewest Transfers), 1-tap share message |
| **3. Schedule & Trial Alerts** | Tasks, Trial Alerts (`trial_exit`), bill dues (`bill_due`), warranties (`warranty_expiry`) | Native local alarms (`48h`, `12h`, `due`) so auto-debits & deadlines never surprise you |
| **4. Private Quick Vault** | PINs, gate codes, Wi-Fi passwords, gift ideas, health/work notes with `#tags` | Fast Notes search + Lock & Backups without digging through WhatsApp |

---

## 3. Lean 4-Tab Information Architecture

No 28-page sidebar maze. Every screen serves one job in under 2 taps:

1. **Capture:** Thumb-first circular tonal mic button, optional Quick Amount mode, live auto-split preview cards (`Spend / Split / Alert / Note`) with full-width **Save** and **Recent Captures** list.
2. **Schedule:** **Timeline** donut breakdown (Overdue / Today / Next 7 Days / Later), local search, `+ New` create sheet, and **Calendar** recurring ledger.
3. **Money:** **Spending** hero monthly total + local filter + 7-day & category bars, **Friends** balances with collapsible Settled History, and **Groups** multi-person **Who Pays Whom (Fewest Transfers)**.
4. **Vault:** **Notes** search & minimal card sheet + **Lock & Backups** (`Hide Screen in App Switcher`, App PIN, Cloud Sync, Custom AI Key (Gemini), Encrypted Backup `.nisvault`).

---

## 4. Bottom-Up MNC Build Roadmap

1. **Step 1 (Level 0 — Core Domain & Offline Parser):** Product spec, TypeScript schema, deterministic multi-clause NLP parser (India `₹`/shorthand, split math, natural date/duration parsing, IOU direction, trial/warranty detection), ledger math, and Level 0 unit tests.
2. **Step 2 (Level 1 — Local Storage & Undo Engine):** IndexedDB + fallback persistent store, atomic `commitDrop()` / `undoDrop()` transactions, JSON export/import backup, and onboarding examples.
3. **Step 3 (Level 2 — Native Bridges):** Speech-to-Text voice recognition (Capacitor + Web Speech fallback), Local Notification alarm scheduling (`48h / 12h / due`), tactile Haptics, Share Sheet, and App Lifecycle integration.
4. **Step 4 (Level 3 — Sleek 4-Tab Mobile UI):** High-craft mobile-first UI with safe-area ergonomics, live mic waveform feedback, editable split-preview chips, and instant offline zero-login UX.
5. **Step 5 (Level 4 — Optional AI Boost & Full QA):** Optional client-only Gemini parser upgrade for long messy paragraphs + `next build` static export + `tsc` / `eslint` / unit / Playwright browser verification.
6. **Step 6 (Level 5 — Android APK/AAB & 1-Step iOS):** Rebrand Capacitor project to `NisVoice` (`com.nisvoice.app`), configure `RECORD_AUDIO` + notification permissions, generate assets, build & sign Android APK/AAB, and verify 1-step iOS pipeline.

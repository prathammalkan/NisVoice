# NisVoice — Release, Security & Cloud-Last Playbook

**App Name:** `NisVoice`  
**Bundle / Package ID:** `com.nisvoice.app`  
**Architecture:** Private & Offline First (`out/` bundled locally) · Next.js 16 Static Export · Capacitor 9 (Android + iOS) · Web Crypto (`PBKDF2-SHA256` + `AES-256-GCM`)

---

## 1. Security Architecture (Built-In By Default)

- **Private & Offline First:** All NLP parsing, spends, Friends/Groups splits, reminder scheduling, search, and UI run 100% on-device via `IndexedDB` (`NisVoiceStore`).
- **Hide Screen in App Switcher (`PrivacyScreen`):** Enabled by default in `capacitor.config.ts` and synced live in Vault → Lock & Backups (`FLAG_SECURE` on Android, app-switcher veil on iOS) to stop screenshots and background preview leaks.
- **App Lock PIN + Hardware Biometrics (`LockOverlay`):**
  - PINs (`4–8` digits) are hashed with **PBKDF2-SHA256** (`120,000` iterations, unique 16-byte CSPRNG salt, constant-time byte comparison).
  - Unlocks seamlessly via Fingerprint / Face ID (`@capgo/capacitor-native-biometric`) and automatically re-locks when the native app returns from background.
- **Encrypted Backup (`.nisvault`):** Portable exports strip local credentials (`pinHash`, `pinSalt`, `geminiApiKey`), and `.nisvault` backups use PBKDF2-SHA256 + AES-256-GCM (`nisvoice-e2e-v1`) validated via strict **Zod** schemas + prototype-pollution key sanitization (`__proto__`, `constructor`, `prototype` stripped).
- **Prompt-Injection Defense:** Optional client Gemini (`gemini-3.5-flash-lite`, `store: false`) isolates voice input inside `<user_capture>` boundaries and validates structured JSON through Zod before entering the preview queue.

---

## 2. Android App Build (`android/`) & Production Web Deploy

Before deploying to Vercel, run `npm run build:prod` (or `npm run deploy`), which enforces `node scripts/harden-static-csp.mjs --sync-vercel --verify-vercel` so `vercel.json` `script-src` SHA-256 hashes always match `out/**/*.html` with zero drift.

```bash
npm run build:prod            # Static export + harden HTML meta CSP + sync & verify vercel.json
npm run deploy                # Sync/verify CSP hashes and deploy production bundle to Vercel
npm run mobile:assets         # Generate NisVoice icons & splashes for Android, iOS & PWA
npm run cap:sync              # Build offline static export (out/) and sync all native plugins
npm run android:test          # Run Android JVM unit tests
npm run android:build:debug   # Build debug APK
npm run android:build:release # Build R8-shrunk signed Release APK
npm run android:bundle        # Build signed Play Store Bundle (.aab)
```

### Key Outputs
- **Debug APK:** `android/app/build/outputs/apk/debug/app-debug.apk`
- **Signed Release APK:** `android/app/build/outputs/apk/release/app-release.apk`
- **Signed Play Store AAB:** `android/app/build/outputs/bundle/release/app-release.aab`
- Keep gitignored signing files (`android/release.keystore` + `android/key.properties`, or `NISVOICE_KEYSTORE_*` CI env vars) backed up safely outside version control.

---

## 3. iOS App — One Step Away (`ios/`)

- Bundle ID: `com.nisvoice.app`
- `Info.plist` includes `NSFaceIDUsageDescription`, `NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription`, `ITSAppUsesNonExemptEncryption = false`, and `nisvoice://` URL scheme.
- Build on any macOS machine or via GitHub Actions ([ios-build.yml](../.github/workflows/ios-build.yml)):

```bash
bash scripts/build-ios.sh --simulator           # Unsigned Simulator build
IOS_TEAM_ID=<APPLE_TEAM_ID> bash scripts/build-ios.sh  # Signed .ipa export
```

---

## 4. Connecting Supabase & Google Auth (At Last — Optional Cloud Sync)

When you are ready to enable multi-device Google Sign-In backup & sync:
1. Create a Supabase project and enable **Google OAuth** in **Authentication → Providers → Google**.
2. Add your redirect URLs (`nisvoice://auth-callback` for mobile + your web domain).
3. Run [001_nisvoice_sync_rls.sql](../supabase/migrations/001_nisvoice_sync_rls.sql) and [002_nisvoice_e2ee_and_account_delete.sql](../supabase/migrations/002_nisvoice_e2ee_and_account_delete.sql) in Supabase SQL Editor (`FORCE ROW LEVEL SECURITY`, `(select auth.uid()) = user_id`, locked `search_path`, zero `anon` privileges, plus `nisvoice_delete_my_account()`).
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (never put any secret keys in `NEXT_PUBLIC_*`), run `npm run cap:sync`, and tap **Connect Google Sync** inside **Vault**.

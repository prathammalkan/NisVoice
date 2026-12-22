# NisVoice

Voice-first daily capture and private money companion engineered as an offline-first static Next.js + Capacitor app (`com.nisvoice.app`) for Android, iOS, and the web.

Every calculation, voice parse, vault backup, and cryptographic lock runs on-device by default, keeping server load near zero while protecting your financial and personal records.

## Core Capabilities

- **4-Pillar Flow:** `Capture` (one-tap voice-to-action batch parser + Quick Amount), `Schedule` (Timeline, Calendar, Trial Alerts, and due bills), `Money` (Spending analytics, Friends splits, and Groups), and `Vault` (Notes and Lock & Backups).
- **On-Device Voice & Natural Language Parser:** Splits multi-clause speech/text into structured spends, Friends/Group splits, reminders, and private notes locally, with optional Gemini (`gemini-3.5-flash-lite`) structured parsing using a Custom AI Key (Gemini).
- **Privacy & Hardware Security:**
  - PBKDF2-SHA256 App Lock PIN + native Face Recognition / Fingerprint biometric unlock (`@capgo/capacitor-native-biometric`) and configurable inactivity auto-lock.
  - Hide Screen in App Switcher protection (`FLAG_SECURE` on Android, task-switcher blur on iOS), OS sensitive clipboard tagging (`EXTRA_IS_SENSITIVE`), and automatic 30-second clipboard clear (`SensitiveClipboardPlugin` on Android & iOS).
  - Portable Encrypted Backup (`.nisvault`) (PBKDF2-SHA256 + AES-256-GCM) with prototype-pollution and strict Zod validation, stripping local credentials from exports.
- **Optional Zero-Knowledge Cloud Sync:** Client-side AES-256-GCM encrypted payload sync with Supabase (`FORCE ROW LEVEL SECURITY`) plus in-app account and cloud data deletion via `nisvoice_delete_my_account()`.

## Tech Stack

- **App / UI:** Next.js 16 (static export `output: 'export'`), React 19, TypeScript, Tailwind CSS 4, Recharts, Lucide React
- **Native Runtime:** Capacitor 9 (Android Java + iOS Swift / SwiftPM)
- **Validation & AI:** Zod 4, optional `@google/genai`, optional `@supabase/supabase-js`

## Quickstart

```bash
git clone https://github.com/prathammalkan/NisVoice.git
cd NisVoice
npm install
npm run dev
```

## Verification & Native Builds

```bash
# Type check, unit + security tests, lint, and CSP-hardened static export
npx tsc --noEmit
npm test
npm run lint
npm run build
npm run build:prod   # Rebuild out/ and sync/verify vercel.json CSP SHA-256 hashes before deploy
npm run deploy       # Sync CSP hashes cleanly and deploy production bundle to Vercel

# Sync web bundle to Android / generate release APK & AAB
npm run cap:sync
npm run android:build:release
npm run android:bundle

# Build iOS archive (macOS + Xcode)
bash scripts/build-ios.sh
```

Release Android builds require signing credentials via gitignored `android/key.properties` or `NISVOICE_KEYSTORE_*` environment variables (or `-PallowUnsignedRelease` for verification-only builds).

## Documentation

- [Product Blueprint](docs/NISVOICE_BLUEPRINT.md)
- [Release & Security Playbook](docs/NISVOICE_RELEASE_PLAYBOOK.md)
- [Security Policy](SECURITY.md)
- [Supabase Setup](supabase/README.md)

## License

[MIT](LICENSE)

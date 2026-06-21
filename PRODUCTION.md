# Production Deployment Guide — Dessra Smart Gate

This guide covers deploying the **web app** (`gatepass-app`) and **Android field app** (`gatepass-android`) for production use with Firebase.

---

## Pre-deployment checklist

Complete these steps before going live:

- [ ] **Firebase project** — Create or confirm project (e.g. `dessra-smart-gate`) in [Firebase Console](https://console.firebase.google.com/).
- [ ] **Web app credentials** — Copy `gatepass-app/src/environments/environment.prod.example.ts` to `environment.prod.ts` and replace all `YOUR_*` placeholders with real Firebase Web app config values.
- [ ] **Android credentials** — Download `google-services.json` from Firebase Console and place it at `gatepass-android/app/google-services.json` (replace any placeholder).
- [ ] **Firebase Auth users** — Create email/password accounts for each officer, admin, and manager who will sign in.
- [ ] **Firestore user profiles** — For each Auth user, create `users/{uid}` with at least:
  ```json
  {
    "fullName": "James Mwangi",
    "email": "security@dessra.com",
    "role": "Security Officer",
    "department": "Gate",
    "active": true
  }
  ```
- [ ] **Firestore security rules** — Review and deploy `firestore.rules` and `storage.rules` from `gatepass-app`.
- [ ] **Firestore indexes** — Deploy indexes if prompted by Firebase after first use.
- [ ] **Production flags** — Confirm `useMockData: false` in `environment.prod.ts` and release Android builds use `USE_DEMO_MODE=false` (default for `assembleRelease`).
- [ ] **Smoke test** — Sign in on web and Android with real accounts; verify plate capture sync to Live Captures page.

---

## Web deployment

From the `gatepass-app` directory:

```bash
npm install
npm run build
firebase deploy
```

Deploy rules only (without hosting):

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

Hosting only:

```bash
npm run build
firebase deploy --only hosting
```

Production builds use `src/environments/environment.prod.ts` (`production: true`, `useMockData: false`). Demo UI (quick-pick login chips, simulate capture buttons, demo password hints) is hidden automatically.

---

## Android release build

Release builds set `USE_DEMO_MODE=false` in `app/build.gradle.kts` (release build type).

```powershell
cd gatepass-android
.\gradlew.bat assembleRelease
```

APK output: `app/build/outputs/apk/release/app-release-unsigned.apk`

Sign the APK (or use Android Studio **Build → Generate Signed Bundle/APK**) before distributing to devices.

For internal debug testing with demo mode, use `assembleDebug` instead — demo chips and local-only data remain available.

---

## What still uses mock / in-memory data

When `useMockData: false` (production web config), the following are **honest limitations** until Firestore wiring is completed:

| Area | Production behavior today |
|------|---------------------------|
| **Authentication** | Firebase Auth + Firestore `users/{uid}` profiles (production-ready) |
| **Plate captures (Live Captures)** | Firestore `plateCaptures` + Storage when Firebase configured |
| **Visitors, approvals, vehicles, gate passes** | Still backed by in-memory `DataStoreService` — starts **empty** in production (no demo seed). Data is **not persisted** across page reloads until Firestore services are wired. |
| **Employees, suppliers, company cars** | Same in-memory store — empty at startup in production |
| **System config / user management** | Partially stubbed; verify before relying on in production |

Plan follow-up work to replace `DataStoreService` reads/writes with AngularFire Firestore calls for each collection.

---

## Development & testing

Dev-only tooling lives under **`gatepass-app/dev/`**:

| Tool | Purpose |
|------|---------|
| `dev/test-relay/` | Local HTTP relay for same-Wi-Fi E2E (plate captures + approvals) |
| `dev/run-e2e-wifi.ps1` | Starts test relay + web app with E2E config |

```powershell
cd gatepass-app
npm run test-relay          # relay on port 3456
npm run start:e2e           # web with testMode enabled
.\dev\run-e2e-wifi.ps1      # both + Gradle command hint
```

Android E2E (debug only):

```powershell
cd gatepass-android
.\gradlew.bat installDebug -PTEST_RELAY_URL=http://<PC_LAN_IP>:3456
```

See `gatepass-app/README.md` and `gatepass-android/README.md` for demo credentials and full E2E flow.

---

## Quick reference

| Setting | Development | Production |
|---------|-------------|------------|
| Web `useMockData` | `true` (default in `environment.ts`) | `false` in `environment.prod.ts` |
| Web demo UI | Visible | Hidden |
| Android `USE_DEMO_MODE` | `true` (debug build) | `false` (release build) |
| Android demo chips | Visible in debug | Hidden in release |
| Data seed | Seeded demo data when `useMockData: true` | Empty collections when `useMockData: false` |

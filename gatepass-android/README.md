# Dessra GatePass — Android Field App

Security Officer and Department Officer mobile app for field gate operations. Uploads plate photos to Firebase Storage and creates `plateCaptures` documents in Firestore, which appear in real time on the **Dessra Smart Gate** web back-office (`gatepass-app`).

---

## Features

- **Login** — Firebase Auth (same project as web) with demo mode in debug builds only
- **Camera capture** — CameraX live preview + shutter
- **On-device OCR** — ML Kit Text Recognition extracts plate text before upload
- **Firebase sync** — Storage (`plate-captures/{uid}/{filename}`) + Firestore (`plateCaptures`)
- **Department approvals** — Review visitor requests routed to your department
- **Recent captures** — List of the officer's uploads with status

---

## Production Setup

1. Add Android app in [Firebase Console](https://console.firebase.google.com/) (package `com.dessra.gatepass`).
2. Download `google-services.json` → `gatepass-android/app/google-services.json`.
3. Create Firebase Auth accounts + Firestore `users/{uid}` profiles with appropriate `role`.
4. Deploy rules from `gatepass-app`:

   ```bash
   cd gatepass-app
   firebase deploy --only firestore:rules,storage
   ```

5. Build release APK (`USE_DEMO_MODE=false` automatically):

   ```powershell
   cd gatepass-android
   .\gradlew.bat assembleRelease
   ```

See **[PRODUCTION.md](../PRODUCTION.md)** for the full deployment checklist.

---

## Build & Run (development)

1. Open **`gatepass-android`** in Android Studio (Ladybug 2024.2+ recommended)
2. Set **Gradle JDK** to **17**
3. Sync Gradle, connect a device, click **Run** ▶

Or from terminal:

```powershell
cd gatepass-android
.\gradlew.bat assembleDebug
```

Debug builds use `USE_DEMO_MODE=true` — demo login chips and local-only fallback are available.

---

## Prerequisites

- [Android Studio](https://developer.android.com/studio) Ladybug (2024.2+) or newer
- Android SDK 35
- JDK 17+
- Physical Android device with camera (recommended)

---

## How It Connects to the Web Back Office

```
Android App                    Firebase                    Web App (gatepass-app)
───────────                    ────────                    ────────────────────
CameraX photo  ──►  Storage: plate-captures/{uid}/file.jpg
ML Kit OCR     ──►  Firestore: plateCaptures/{id}  ──►  Live Captures page
                     (onSnapshot listener)              /live-captures
```

### Firestore schema: `plateCaptures/{id}`

| Field | Type | Description |
|-------|------|-------------|
| `imageUrl` | string | Firebase Storage download URL |
| `storagePath` | string | e.g. `plate-captures/{uid}/1234.jpg` |
| `plateNumber` | string \| null | ML Kit OCR result (if detected) |
| `capturedBy` | string | Officer Firebase UID |
| `capturedByName` | string | Officer display name |
| `capturedAt` | timestamp | Server timestamp |
| `status` | string | `pending` \| `processed` \| `matched` |
| `deviceInfo` | string | e.g. `Samsung SM-G991B (Android 14)` |

---

## Project Structure

```
gatepass-android/
├── app/
│   ├── google-services.json       # Firebase config (replace placeholder)
│   └── src/main/java/com/dessra/gatepass/
│       ├── data/                  # Auth + PlateCapture + Approval repositories
│       ├── ui/
│       │   ├── login/             # Login screen
│       │   ├── capture/           # CameraX capture screen
│       │   └── approvals/         # Department officer workflow
│       └── util/                  # Plate OCR heuristics
├── build.gradle.kts
└── README.md
```

---

## Tests

### Unit tests

```powershell
cd gatepass-android
.\gradlew.bat testDebugUnitTest
```

Covers plate OCR, demo auth, capture status, and repository logic.

### Instrumentation tests

```powershell
.\gradlew.bat connectedDebugAndroidTest
```

Requires a connected device or emulator.

---

## Development & Testing

### Demo mode (debug builds only)

Debug builds set `USE_DEMO_MODE=true`. Sign in with:

| Email | Role | Password |
|-------|------|----------|
| `security@dessra.com` | Security Officer | `demo123` |
| `procurement@dessra.com` | Department Officer (Procurement) | `demo123` |
| `finance@dessra.com` | Department Officer (Finance) | `demo123` |

Release builds hide demo chips and require real Firebase credentials.

### Same-Wi-Fi test relay (E2E, debug only)

Phone and PC on the **same Wi-Fi**. Dev tooling lives in `gatepass-app/dev/`:

```powershell
cd gatepass-app
.\dev\run-e2e-wifi.ps1
```

Or manually:

1. `npm run test-relay` (port **3456**)
2. `npm run start:e2e`
3. `.\gradlew.bat installDebug -PTEST_RELAY_URL=http://<PC_LAN_IP>:3456`

E2E status banners appear only in **debug** builds when `TEST_RELAY_URL` is set.

---

## TODOs

- [ ] Replace `google-services.json` with real Firebase project credentials
- [ ] Create Firebase Auth users + Firestore `users/{uid}` profiles for each officer
- [ ] Wire approval/visitor data to Firestore (currently in-memory on web until completed)
- [ ] Test on physical devices with real number plates

# Dessra Smart Gate, Visitor & Vehicle Management System

A web-based Smart Gate Management System for **Dessra Ventures Limited** — visitor registration,
vehicle tracking, department approvals, AI plate recognition, gate-pass management, and analytics.

Built from the project BRD (v1.0, June 2026).

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | **Angular 20** (standalone components, signals, lazy routes) |
| Backend | **Firebase** — Auth, Firestore, Storage, Cloud Functions (AngularFire) |
| AI / OCR | **Tesseract.js** (in-browser plate recognition) |
| Reporting | **PDF** (`jspdf`) + **Excel** (`xlsx`) export |
| Hosting | **Firebase Hosting** |

---

## Production Setup

1. Copy `src/environments/environment.prod.example.ts` → `environment.prod.ts` and fill in Firebase credentials.
2. Set `useMockData: false` in `environment.prod.ts`.
3. Create Firebase Auth users and matching Firestore `users/{uid}` role profiles.
4. Deploy rules and hosting:

```bash
cd gatepass-app
npm install
firebase deploy --only firestore:rules,firestore:indexes,storage
npm run build
firebase deploy --only hosting
```

See **[PRODUCTION.md](../PRODUCTION.md)** at the repo root for the full checklist, Android release steps, and known limitations.

---

## Local Development

```bash
cd gatepass-app
npm install
npm start          # http://localhost:4200 (demo mode by default)
npm run build      # production build
```

Default `src/environments/environment.ts` uses `useMockData: true` so you can explore every module without Firebase.

---

## Authentication Architecture

### Production (Firebase)

1. **Firebase Authentication** — email/password sign-in via AngularFire.
2. **Firestore role profiles** — each user has a document at `users/{uid}`:

   ```json
   {
     "fullName": "James Mwangi",
     "email": "security@dessra.com",
     "role": "Security Officer",
     "department": "Gate",
     "active": true
   }
   ```

3. **`onAuthStateChanged` listener** — restores session on page reload; guards wait via `auth.waitUntilReady()`.
4. **Security rules** — `firestore.rules` restricts writes to `users` collection to IT Administrators.

### Demo mode

When `useMockData: true`, auth validates against seeded in-memory users. Demo UI (quick-pick chips, password hints) is shown on the login page.

---

## Role Permissions Matrix

Permissions are defined in `src/app/core/permissions.ts` and enforced by route guards + sidebar navigation.

| Feature | Security Officer | Dept Officer | Security Supervisor | IT Admin | Management |
|---------|:----------------:|:------------:|:-------------------:|:--------:|:----------:|
| Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ |
| Visitors (list/detail) | ✓ | — | ✓ | ✓ | — |
| Register Visitor | ✓ | — | ✓ | ✓ | — |
| Approve Visitors | — | ✓ | ✓ | ✓ | — |
| Vehicle Management | ✓ | — | ✓ | ✓ | — |
| Plate Recognition | ✓ | — | ✓ | ✓ | — |
| Live Plate Captures | ✓ | — | ✓ | ✓ | — |
| Gate Passes | ✓ | — | ✓ | ✓ | — |
| Employee Directory | — | — | ✓ | ✓ | — |
| Reports | — | ✓ | ✓ | ✓ | ✓ |
| User Management | — | — | — | ✓ | — |
| System Config | — | — | — | ✓ | — |

Unauthorized route access redirects to `/forbidden` (403).

---

## Project Structure

```
src/app/
├── core/
│   ├── permissions.ts      # RBAC matrix (single source of truth)
│   ├── navigation.ts       # Sidebar items gated by permission
│   ├── guards/             # authGuard, guestGuard, roleGuard
│   ├── models/             # TypeScript interfaces + enums
│   └── services/           # Auth, DataStore, Visitor, Vehicle, Toast, …
├── layout/main-layout/     # Sidebar + header with user/role display
├── shared/                 # StatusBadge, ToastContainer, Spinner
└── features/
    ├── auth/login/         # Branded login (demo quick-pick in dev only)
    ├── dashboard/          # Role-aware real-time tiles
    ├── visitors/           # Register, list, detail, badge print
    ├── approvals/          # Approve/reject workflow
    ├── vehicles/           # Vehicle management + plate OCR link
    ├── plate-recognition/  # Tesseract.js AI plate scan
    ├── live-plate-captures/  # Real-time Android field uploads
    ├── gate-passes/        # Visitor/Vehicle/Asset passes
    ├── employees/          # Employee directory
    ├── reports/            # PDF + Excel export
    ├── admin/
    │   ├── user-management/  # IT Admin: manage accounts
    │   └── system-config/    # IT Admin: global settings
    └── misc/forbidden/     # 403 unauthorized page
dev/
├── test-relay/             # Same-Wi-Fi E2E relay (dev only)
└── run-e2e-wifi.ps1        # Starts relay + web for phone testing
```

---

## Design System

Pink / Purple / White / Black palette via CSS variables in `src/styles.scss`:
- **Purple** — primary actions, focus rings
- **Pink** — accents, gradients
- **Black** — sidebar, high-contrast surfaces
- Toast notifications, loading spinners, skeleton loaders, accessible focus states

---

## Android Field App Integration

The companion **Android app** (`gatepass-android/`) lets Security Officers photograph vehicle plates in the field. Captures sync to Firestore and appear in real time on the web **Live Captures** page (`/live-captures`).

```
Android (CameraX + ML Kit)  →  Firebase Storage + Firestore  →  Web (onSnapshot listener)
```

See `gatepass-android/README.md` for build and Firebase setup.

---

## Development & Testing

### Demo login credentials

With `useMockData: true` (default local dev):

| Role | Email | Password |
|------|-------|----------|
| Security Officer | `security@dessra.com` | `demo123` |
| Department Officer | `dept@dessra.com` | `demo123` |
| Security Supervisor | `supervisor@dessra.com` | `demo123` |
| IT Administrator | `admin@dessra.com` | `demo123` |
| Management | `management@dessra.com` | `demo123` |

The login page offers one-click **Quick demo access** buttons (hidden in production builds).

### Same-Wi-Fi E2E testing (no Firebase)

Dev tooling under `dev/`:

```powershell
cd gatepass-app
.\dev\run-e2e-wifi.ps1
```

Or manually:

1. `npm run test-relay` (port 3456)
2. `npm run start:e2e` (web with `testMode: true`)
3. `cd ..\gatepass-android && .\gradlew.bat installDebug -PTEST_RELAY_URL=http://<PC_LAN_IP>:3456`

Phone and PC must be on the **same Wi-Fi**.

---

## Remaining TODOs

- Wire visitor/approval/vehicle/gate-pass services to Firestore when `useMockData: false`
- Create real Firebase Auth users + Firestore profiles for production
- Replace placeholder `google-services.json` in `gatepass-android/app/`
- Deploy Cloud Functions for approval notifications (stubs in `functions/`)

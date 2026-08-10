# Cloudinary setup — Dessra GatePass

Use **Cloudinary** for plate photos instead of Firebase Storage (free tier, no Blaze plan required).

## Architecture

```
Android camera  →  Cloudinary (image URL)
                →  Firestore plateCaptures (metadata + URL)
                →  Web Live Captures page (reads Firestore)
```

Firebase Storage is **not required**.

---

## Step 1 — Create a Cloudinary account

1. Sign up at [cloudinary.com](https://cloudinary.com/) (free tier is enough to start)
2. Open the [Dashboard](https://console.cloudinary.com/)
3. Note your **Cloud name** (e.g. `dxyz1234`)

---

## Step 2 — Create an unsigned upload preset

1. Cloudinary Console → **Settings** → **Upload**
2. **Add upload preset**
3. Name: `dessra_gatepass_unsigned` (or any name)
4. **Signing mode:** **Unsigned**
5. **Folder:** `dessra-gatepass/plates` (optional but recommended)
6. Save

Unsigned presets let the Android app upload without storing API secrets on the device. Restrict the preset to image formats and your folder in Cloudinary settings.

---

## Step 3 — Configure Android

Edit `gatepass-android/local.properties` (not committed to git):

```properties
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_UPLOAD_PRESET=dessra_gatepass_unsigned
CLOUDINARY_FOLDER=dessra-gatepass/plates
```

Rebuild and install:

```powershell
cd gatepass-android
.\gradlew.bat installRelease
```

On the capture screen (debug builds) you should see **“Cloudinary + Firestore sync”**.

---

## Step 4 — Configure web (optional)

Edit `gatepass-app/src/environments/environment.prod.ts`:

```typescript
cloudinary: {
  cloudName: 'your_cloud_name',
  uploadPreset: 'dessra_gatepass_unsigned',
  folder: 'dessra-gatepass/plates',
},
```

Used if the web app uploads images later. **Live Captures** only reads URLs from Firestore today.

---

## Step 5 — Deploy Firestore only (skip Firebase Storage)

```powershell
cd gatepass-app
firebase deploy --only firestore:rules,firestore:indexes
```

No `storage` deploy needed.

---

## Step 6 — Test

1. Sign in on Android (release build + Cloudinary configured)
2. Capture a plate photo
3. Open web → **Live Captures** — photo should appear with Cloudinary URL

---

## Free tier (typical)

Cloudinary free plan includes generous storage/bandwidth for a single gate site. Check current limits on their pricing page.

---

## Security tips

- Use **unsigned** preset with folder restriction
- Do **not** put API secret in the Android app
- Enable upload preset **allowed formats:** `jpg`, `png` only
- Set max file size in preset (e.g. 5 MB)

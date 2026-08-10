/**
 * Production environment template.
 *
 * 1. Copy this file to `environment.prod.ts` (same folder).
 * 2. Replace every YOUR_* placeholder with values from Firebase Console
 *    (Project Settings → General → Your apps → Web app config).
 * 3. Keep `useMockData: false` and `testMode: false` for production.
 * 4. Build with `npm run build` (uses environment.prod.ts via angular.json).
 */
export const environment = {
  production: true,
  useMockData: false,
  testMode: false,
  testRelayUrl: '',
  cloudinary: {
    cloudName: 'YOUR_CLOUD_NAME',
    uploadPreset: 'YOUR_UNSIGNED_UPLOAD_PRESET',
    folder: 'dessra-gatepass/plates',
  },
  firebase: {
    apiKey: 'YOUR_API_KEY',
    authDomain: 'gatepass-management-syst-a177d.firebaseapp.com',
    projectId: 'gatepass-management-syst-a177d',
    storageBucket: 'gatepass-management-syst-a177d.firebasestorage.app',
    messagingSenderId: 'YOUR_SENDER_ID',
    appId: 'YOUR_APP_ID',
    measurementId: 'YOUR_MEASUREMENT_ID',
  },
};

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
  firebase: {
    apiKey: 'YOUR_API_KEY',
    authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
    projectId: 'YOUR_PROJECT_ID',
    storageBucket: 'YOUR_PROJECT_ID.appspot.com',
    messagingSenderId: 'YOUR_SENDER_ID',
    appId: 'YOUR_APP_ID',
    measurementId: 'YOUR_MEASUREMENT_ID',
  },
};

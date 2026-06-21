/**
 * Development environment configuration.
 *
 * Replace the placeholder `firebase` values with your real Firebase project
 * credentials (Firebase Console -> Project Settings -> General -> Your apps).
 *
 * While `useMockData` is true the app runs fully offline against an in-memory
 * seeded data store, so you can explore every module without a Firebase
 * project. Set it to false once real credentials are in place to switch the
 * data services over to Firestore.
 */
export const environment = {
  production: false,
  useMockData: true,
  testMode: false,
  testRelayUrl: '',
  firebase: {
    apiKey: 'YOUR_API_KEY',
    authDomain: 'dessra-smart-gate.firebaseapp.com',
    projectId: 'dessra-smart-gate',
    storageBucket: 'dessra-smart-gate.appspot.com',
    messagingSenderId: 'YOUR_SENDER_ID',
    appId: 'YOUR_APP_ID',
    measurementId: 'YOUR_MEASUREMENT_ID',
  },
};

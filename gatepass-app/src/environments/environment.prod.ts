/**
 * Production environment configuration.
 * Provide real Firebase credentials before deploying to Firebase Hosting.
 */
export const environment = {
  production: true,
  useMockData: false,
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

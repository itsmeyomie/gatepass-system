/**
 * End-to-end test mode: web back-office syncs with the Android phone
 * through the LAN test relay (test-relay/server.mjs).
 */
export const environment = {
  production: false,
  useMockData: true,
  testMode: true,
  testRelayUrl: 'http://localhost:3456',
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

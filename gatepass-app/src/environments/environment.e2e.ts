/**
 * End-to-end test mode: web back-office syncs with the Android phone
 * through the LAN test relay (test-relay/server.mjs).
 */
export const environment = {
  production: false,
  useMockData: true,
  testMode: true,
  testRelayUrl: 'http://localhost:3456',
  cloudinary: {
    cloudName: '',
    uploadPreset: '',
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

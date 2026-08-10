/**
 * Production environment — Firebase project: gatepass-management-syst-a177d
 *
 * Paste apiKey, messagingSenderId, appId, measurementId from Firebase Console:
 * https://console.firebase.google.com/project/gatepass-management-syst-a177d/settings/general
 * → Your apps → Web app → Config
 */
export const environment = {
  production: true,
  useMockData: false,
  testMode: false,
  testRelayUrl: '',
  /** Optional: only these emails may become the first IT Administrator. Empty = first login when no users exist. */
  bootstrapAdminEmails: [] as string[],
  cloudinary: {
    cloudName: 'dltsncb4l',
    uploadPreset: 'dessra_gatepass_unsigned',
    folder: 'dessra-gatepass/plates',
  },
  firebase: {
    apiKey: 'AIzaSyBCj6dOsM1dsaLInWx_EUVvzKLCgU7sYBY',
    authDomain: 'gatepass-management-syst-a177d.firebaseapp.com',
    projectId: 'gatepass-management-syst-a177d',
    storageBucket: 'gatepass-management-syst-a177d.firebasestorage.app',
    messagingSenderId: '275335105623',
    appId: '1:275335105623:web:4981ab64b9415cca7c2712',
    measurementId: 'G-SZMYNX2X0T',
  },
};

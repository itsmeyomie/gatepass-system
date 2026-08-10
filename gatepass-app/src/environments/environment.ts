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
  useMockData: false,
  testMode: false,
  testRelayUrl: '',
  /** Optional: only these emails may become the first IT Administrator. Empty = first login when no users exist. */
  bootstrapAdminEmails: [] as string[],
  cloudinary: {
    cloudName: '',
    uploadPreset: '',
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

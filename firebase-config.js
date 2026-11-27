/* MasrGuide Admin — Firebase configuration
   These are PUBLIC client keys (same as the Al-Falaky ERP web app and the
   MasrGuide public site). They are NOT secrets: security is enforced by
   Firestore rules (mg_* collections: public read, admin-only write).
   NEVER put a password, API secret or private key in this file. */
window.MG_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAwjkKIi1IhOuKaMSFc9FdF5nT5adFuHG0',
  authDomain: 'al-falaky-erp.firebaseapp.com',
  projectId: 'al-falaky-erp',
  storageBucket: 'al-falaky-erp.firebasestorage.app',
  messagingSenderId: '36476864001',
  appId: '1:36476864001:web:9e105f9dd07acfa74ee200'
};
window.MG_OWNER_EMAIL = 'mo.elfalaky7@gmail.com';
window.MG_ADMIN_URL = 'https://mohamed8elfalaky.github.io/masrguide-admin/';
window.MG_PUBLIC_URL = 'https://mohamed8elfalaky.github.io/masrguide/';

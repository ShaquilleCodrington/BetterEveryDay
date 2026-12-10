// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// 2026-12-03: initializeAnalytics (was getAnalytics) so Firebase's page
// views can be turned off. See the note at the bottom.
import { initializeAnalytics } from "firebase/analytics";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { initializeUI } from "@firebase-oss/ui-core";
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
// 2026-12-09: the live site and the test site use separate Firebase
// projects (see below). Emulator runs use a "demo-" project id so nothing can
// reach a real project.
const env = import.meta.env;
const useEmulators = env.VITE_FIREBASE_EMULATORS === "1";

// 2026-12-09: the test site picks the staging project by its address, so no
// Cloudflare variables are needed. test.bettereveryday.study and every
// preview link (<branch or hash>.bettereveryday-95y.pages.dev) are staging.
// bettereveryday.study, the production pages.dev address and the phone app
// stay on the live project.
const host = typeof window === "undefined" ? "" : window.location.hostname;
const onTestSite =
  env.VITE_APP_ENV === "staging" ||
  host === "test.bettereveryday.study" ||
  host.endsWith(".bettereveryday-95y.pages.dev");

const liveConfig = {
  apiKey: "AIzaSyAgubkeI5kgKY9vqVEOofYrR-tbx228quI",
  authDomain: "bettereveryday-27b7f.firebaseapp.com",
  projectId: "bettereveryday-27b7f",
  storageBucket: "bettereveryday-27b7f.firebasestorage.app",
  messagingSenderId: "502800802176",
  appId: "1:502800802176:web:3bc4f8b0f2d9b95d592165",
  measurementId: "G-89WWCF9JHW",
};
const stagingConfig = {
  apiKey: "AIzaSyBCN4SgKq2-YK_Vi8SEEQjuGs-9Cf-EK1g",
  authDomain: "bettereveryday-staging.firebaseapp.com",
  projectId: "bettereveryday-staging",
  storageBucket: "bettereveryday-staging.firebasestorage.app",
  messagingSenderId: "48549313157",
  appId: "1:48549313157:web:22595e62f668cb8d40c7ec",
};
const firebaseConfig = {
  ...(onTestSite ? stagingConfig : liveConfig),
  ...(useEmulators ? { projectId: "demo-bettereveryday" } : {}),
};

// "production" on the live site. Test sites show a banner and send no
// analytics.
export const appEnv: string = onTestSite ? "staging" : env.VITE_APP_ENV || "production";

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
// 2026-12-03: Google Analytics now comes from the Google tag in index.html
// (G-1RNMPXMW2Z), with page views sent by
// Services/analytics/googleAnalytics.tsx. Firebase Analytics stays on in
// the background for its own property, but no longer sends page views,
// so the two never report the same screen twice.
export const analytics = appEnv === "production" && !useEmulators
  ? initializeAnalytics(app, { config: { send_page_view: false } })
  : null;
export const auth = getAuth(app);
export const firebaseUI = initializeUI({app,});
// 2026-08-23 — Initialize Firestore as the cloud persistence layer for Continuity.
// 2026-12-09: with a local cache, saves made offline are kept on the device
// (even through a reload) and sent when the connection is back, and the
// business opens from the cache before the network answers.
export const database = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// 2026-12-09: for testing only. With VITE_FIREBASE_EMULATORS=1 the app talks
// to the local Firebase emulators (auth on 9099, Firestore on 8080) instead
// of the real project, so sign-in, invites and the security rules can be
// tried with fake accounts. Never set in a real build.
if (useEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(database, "127.0.0.1", 8080);
}

// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// 2026-12-03: initializeAnalytics (was getAnalytics) so Firebase's page
// views can be turned off. See the note at the bottom.
import { initializeAnalytics } from "firebase/analytics";
import { getAuth } from "firebase/auth";
import { initializeUI } from "@firebase-oss/ui-core";
import { getFirestore } from "firebase/firestore";

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAgubkeI5kgKY9vqVEOofYrR-tbx228quI",
  authDomain: "bettereveryday-27b7f.firebaseapp.com",
  projectId: "bettereveryday-27b7f",
  storageBucket: "bettereveryday-27b7f.firebasestorage.app",
  messagingSenderId: "502800802176",
  appId: "1:502800802176:web:3bc4f8b0f2d9b95d592165",
  measurementId: "G-89WWCF9JHW"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
// 2026-12-03: Google Analytics now comes from the Google tag in index.html
// (G-1RNMPXMW2Z), with page views sent by
// Services/analytics/googleAnalytics.tsx. Firebase Analytics stays on in
// the background for its own property, but no longer sends page views,
// so the two never report the same screen twice.
export const analytics = initializeAnalytics(app, {
  config: { send_page_view: false },
});
export const auth = getAuth(app);
export const firebaseUI = initializeUI({app,});
// 2026-08-23 — Initialize Firestore as the cloud persistence layer for Continuity.
export const database = getFirestore(app);
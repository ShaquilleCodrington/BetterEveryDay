import {
    GoogleAuthProvider,
    isSignInWithEmailLink,
    sendSignInLinkToEmail,
    signInWithEmailLink,
    signInWithPopup,
    createUserWithEmailAndPassword,
    onAuthStateChanged,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    signOut,
    type User,
    type Unsubscribe,
} from "firebase/auth";


import { auth } from "./config";

/**
 * Listen for Firebase authentication state changes.
 *
 * Firebase calls the callback:
 * - once when the app starts and Firebase restores a session
 * - when a user signs in
 * - when a user signs out
 *
 * The application can use the returned User to obtain:
 *
 *     user.uid
 *
 * If no user is authenticated, Firebase passes null.
 */
export function subscribeToAuthState(
    callback: (user: User | null) => void
): Unsubscribe {
    return onAuthStateChanged(auth, callback);
}

export async function createAccount(
    email: string,
    password: string
): Promise<User> {
    const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
    );

    return credential.user;
}


// 2026-10-17: NEW. Email/password sign-in for the custom login form.
// Firebase UI used to do this for us.
export async function signIn(
    email: string,
    password: string
): Promise<User> {
    const credential = await signInWithEmailAndPassword(
        auth,
        email,
        password
    );

    return credential.user;
}

// 2026-10-17: NEW. Sends the password reset email for "Forgot password?".
export function resetPassword(email: string): Promise<void> {
    return sendPasswordResetEmail(auth, email);
}

// Provides the existing auth layer with an explicit logout action.
export function logout(): Promise<void> {
    return signOut(auth);
}


// 2026-12-09: "Continue with Google". With Firebase's default setting of one
// account per email address, signing in with Google on an email that already
// has a password account lands in that same account (same uid), so notes,
// tasks and businesses carry over. A popup works on the web and in Electron;
// the phone apps will need the native Google sign-in plugin for Capacitor.
export async function signInWithGoogle(): Promise<User> {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const credential = await signInWithPopup(auth, provider);
    return credential.user;
}

// ── Invite links (2026-12-09) ───────────────────────────────────────────
// Firebase sends the email itself: a one-time link that signs the person in
// with that address. Opening it brings them back to /join, where the app
// finds their invite and offers to join the business.
const LINK_EMAIL_KEY = "bettereveryday:linkEmail";

export async function sendInviteLink(email: string, businessId: string): Promise<void> {
    const url = `${window.location.origin}${window.location.pathname}#/join?b=${encodeURIComponent(businessId)}`;
    await sendSignInLinkToEmail(auth, email, { url, handleCodeInApp: true });
}

// When the page was opened from an invite link, finish signing in. The
// email is asked for when this device didn't send the link (the usual case
// for an invitee), which is how Firebase checks the link went to them.
export async function finishLinkSignIn(askEmail: () => string | null): Promise<User | null> {
    const href = window.location.href;
    if (!isSignInWithEmailLink(auth, href)) return null;
    const email = localStorage.getItem(LINK_EMAIL_KEY) || askEmail();
    if (!email) return null;
    const credential = await signInWithEmailLink(auth, email, href);
    localStorage.removeItem(LINK_EMAIL_KEY);
    return credential.user;
}

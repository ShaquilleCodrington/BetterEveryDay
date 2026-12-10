// ======================================================
// connector.tsx
// ------------------------------------------------------
// Bridges Firebase auth state (auth.ts) to the local
// profile store (profileStorage.ts).
//
// Two ways a user ends up "logged in" for the purposes of
// the rest of the app:
//
//   1. Firebase auth      -> profile.uid = user.uid
//   2. Guest login        -> profile.uid = null (explicit)
//
// Firebase's onAuthStateChanged also fires with `null` on
// first load if no session was ever restored, and again on
// sign-out. Both of those cases collapse to the same
// profile.uid = null as guest — that's intentional per the
// current design: nothing downstream distinguishes "guest"
// from "not signed in yet."
//
// Not handled here: task-state persistence. This file only
// keeps profile.uid in sync with auth state.
// ======================================================

import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { finishLinkSignIn, subscribeToAuthState, logout as firebaseLogout } from "./auth";
import { flushBusinessSave, stopWatchingBusiness, syncBusinessOnSignIn } from "../../Features/business/businessStorage";
import { getProfile, saveProfile } from "../../Data/profileStorage";
import { syncPersonOnSignIn } from "../../Data/personStorage";
import { startAutoSync, syncBeforeLeaving } from "../Snapshot/syncManager";
import { claimGuestData } from "../Snapshot/claimGuestData";
import { auth } from "./config";
/**
 * Call once near the root of the app (e.g. in App.tsx).
 * Subscribes to Firebase auth state for the lifetime of the
 * component and keeps profile.uid in sync automatically.
 */
export function useAuthConnector(): User | null {
    const [currentUser, setCurrentUser] =
        useState<User | null>(null);

    useEffect(() => {
        // 2026-12-09: opened from an invite email? Finish that sign-in first;
        // the auth listener below then picks the user up as usual.
        finishLinkSignIn(() => window.prompt("Confirm the email address the invite was sent to")).catch(
            (error) => console.error("[auth] invite link sign-in failed", error)
        );

        // 10/09/2026 — Removes the focus-loss sync for the signed-in user.
        let stopAutoSync: (() => void) | null = null;

        const unsubscribe =
            subscribeToAuthState(async (user) => {

                setCurrentUser(user);

                const nextUid =
                    user ? user.uid : null;

                await syncProfileUid(nextUid, user?.email ?? null);

                // 2026-12-09: bring down (or first upload) your business.
                if (user) void syncBusinessOnSignIn(user.uid);

                // 2026-12-09: your person card (name, username, email link),
                // so others can find you and your username follows you.
                if (user) void syncPerson(user.uid, user.email ?? "");
                else stopWatchingBusiness();

                // 10/09/2026 — Stop the previous user's auto sync
                // (sign-out or a different user).
                if (stopAutoSync) {
                    stopAutoSync();
                    stopAutoSync = null;
                }

                // 2026-08-26 — When Firebase confirms an authenticated
                // user, synchronize the local state with the shared
                // Continuity Snapshot.
                //
                // 10/09/2026 — startAutoSync does that login sync (pull and
                // compare) right away, then syncs again whenever the window
                // loses focus. Failures are logged and the next sync point
                // catches up.
                if (user) {
                    // 2026-12-09: work done as a guest becomes yours first,
                    // so this sync saves it to your account.
                    claimGuestData(user.uid);
                    stopAutoSync =
                        startAutoSync(user.uid);
                }
            });

        return () => {
            unsubscribe();

            if (stopAutoSync) {
                stopAutoSync();
            }
        };
    }, []);

    return currentUser;
}

/**
 * Explicit guest path. Wire this up to the "Continue as
 * guest" button on the login screen. Bypasses Firebase
 * entirely — just makes sure the local profile has
 * uid: null so the app proceeds the same way it would for
 * an unauthenticated session.
 */
export async function continueAsGuest(): Promise<void> {
    await syncProfileUid(null, null);
}

/**
 * Shared write path — only touches uid, preserves the rest
 * of the profile (name, titles, bio, photo), and skips the
 * write entirely if nothing changed.
 */
// 2026-12-09: the sign-in email is kept on the profile too, so business
// invites can be matched to the person.
async function syncPerson(uid: string, email: string): Promise<void> {
    try {
        const profile = await getProfile();
        const person = await syncPersonOnSignIn({ uid, email, name: profile.name, username: profile.username });
        if (person.username !== profile.username || person.name !== profile.name) {
            await saveProfile({ ...profile, username: person.username, name: person.name });
            window.dispatchEvent(new Event("profile-update"));
        }
    } catch (error) {
        console.error("[person] sync on sign-in failed", error);
    }
}

async function syncProfileUid(nextUid: string | null, email: string | null): Promise<void> {
    const profile = await getProfile();
    const nextEmail = email ?? (nextUid ? profile.email : "");

    if (profile.uid === nextUid && profile.email === nextEmail) {
        return;
    }

    await saveProfile({ ...profile, uid: nextUid, email: nextEmail });
}

// 2026-08-22: Application-facing logout operation.
// UI components call this connector instead of talking to Firebase directly.
//
// 2026-12-09: everything is synced before signing out (up to a few
// seconds), so the last changes reach the cloud while you still have
// permission to write them.
export async function logout(): Promise<void> {
    const user = auth.currentUser;
    if (user) {
        await Promise.all([syncBeforeLeaving(user.uid), flushBusinessSave()]);
    }
    stopWatchingBusiness();
    await firebaseLogout();
}

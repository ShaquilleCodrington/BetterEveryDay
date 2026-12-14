// ======================================================
// deleteAccount.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq, round 9): "Delete my account" (Settings > General).
// Both app stores require it for any app with sign-up (Apple 5.1.1(v),
// Google Play account deletion policy). What it removes, in this order:
//   1. Your synced data: users/{uid} (snapshot + daily history).
//   2. How people find you: people/{uid}, your @username, your email entry.
//   3. What you published: Community nodes/pages/links/mentions, feedback.
//   4. Businesses you own: deleted for their members (same as Delete this
//      business; nobody can recover it once the owner is gone).
//   5. Your sign-in itself, then everything BetterEveryDay kept on this device.
// Businesses you were only a member of keep their own records of you
// (their owner can remove you); your own notes were never in them.
// Firebase only deletes a sign-in that's recent, so we check that FIRST,
// before anything is removed.
// ======================================================

import { deleteUser, type User } from "firebase/auth";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { auth, database } from "./config";

const RECENT_MS = 5 * 60 * 1000;

export class NeedsFreshSignIn extends Error {
    constructor() {
        super("For your safety, sign out and sign back in, then press Delete my account again.");
    }
}

export function signedInRecently(user: User): boolean {
    const last = Date.parse(user.metadata.lastSignInTime ?? "");
    return Number.isFinite(last) && Date.now() - last < RECENT_MS;
}

async function deleteAllIn(path: string[]): Promise<void> {
    const [first, ...rest] = path;
    const snap = await getDocs(collection(database, first, ...rest));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

async function deleteWhereMine(name: string, uid: string): Promise<void> {
    const snap = await getDocs(query(collection(database, name), where("userId", "==", uid)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

// Each step keeps going if one part fails (nothing there, no access), so
// one missing piece never leaves the rest behind.
async function tryStep(label: string, step: () => Promise<unknown>): Promise<void> {
    try {
        await step();
    } catch (error) {
        console.warn(`[deleteAccount] ${label} skipped`, error);
    }
}

export async function deleteMyAccount(): Promise<void> {
    const user = auth.currentUser;
    if (!user) throw new Error("You're not signed in.");
    if (!signedInRecently(user)) throw new NeedsFreshSignIn();
    const uid = user.uid;

    // 1. Synced data.
    await tryStep("snapshot", () => deleteDoc(doc(database, "users", uid, "continuity", "current")));
    await tryStep("history", () => deleteAllIn(["users", uid, "syncHistory"]));

    // 2. Finding you.
    await tryStep("username", async () => {
        const person = await getDoc(doc(database, "people", uid));
        const handle = person.exists() ? (person.data().username as string | undefined) : undefined;
        if (handle) await deleteDoc(doc(database, "usernames", handle));
    });
    if (user.email) await tryStep("email", () => deleteDoc(doc(database, "emails", user.email!.toLowerCase())));
    await tryStep("person", () => deleteDoc(doc(database, "people", uid)));

    // 3. Published.
    for (const name of ["communityNodes", "communityPages", "communityNodePages", "communityLinks", "communityMentions", "feedbackComments", "feedbackLikes"]) {
        await tryStep(name, () => deleteWhereMine(name, uid));
    }

    // 4. Businesses you own: deleted for everyone, public pages down.
    await tryStep("businesses", async () => {
        const owned = await getDocs(query(collection(database, "businesses"), where("ownerUid", "==", uid)));
        const now = new Date().toISOString();
        await Promise.all(owned.docs.map(async (d) => {
            await setDoc(d.ref, { deletedAt: now, ownerUid: uid }, { merge: true });
            await tryStep("public page", () => setDoc(doc(database, "publicGroups", d.id), { open: false }, { merge: true }));
        }));
    });

    // 5. The sign-in, then this device.
    await deleteUser(user);
    try {
        Object.keys(localStorage).filter((k) => k.startsWith("bettereveryday")).forEach((k) => localStorage.removeItem(k));
        sessionStorage.clear();
    } catch {
        // Storage off: nothing kept anyway.
    }
}

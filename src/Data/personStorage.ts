// ======================================================
// personStorage.ts               (added 2026-12-09)
// ------------------------------------------------------
// The person: who someone is across BetterEveryDay.
//
// A person is one sign-in user ID, tied to one email and
// one username. Any of the three finds the same person,
// so people can invite and work with each other inside
// BetterEveryDay without swapping emails.
//
// What others can see is only the public card (name and
// username). Looking someone up needs their exact username
// or exact email: there is no list to browse, and the
// email itself is never shown back.
//
// Kept on this device under its own key, and in Firestore:
//   people/{uid}          the public card: uid, name, username
//   usernames/{handle}    handle -> uid (one person per handle)
//   emails/{email}        email -> uid  (one person per email)
// Rules: firestore.business.rules ("People").
// ======================================================

import { doc, getDoc, runTransaction, setDoc } from "firebase/firestore";
import { database } from "../Services/firebase/config";

export interface Person {
    uid: string | null;
    email: string;
    username: string;
    name: string;
}

// What anyone signed in can see about someone else.
export interface PersonCard {
    uid: string;
    name: string;
    username: string;
}

const KEY = "bettereveryday:person";
const EVENT = "bettereveryday:personChange";
const EMPTY: Person = { uid: null, email: "", username: "", name: "" };

export function getPerson(): Person {
    try {
        const raw = localStorage.getItem(KEY);
        return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<Person>) } : EMPTY;
    } catch {
        return EMPTY;
    }
}

export function savePerson(next: Partial<Person>): Person {
    const merged = { ...getPerson(), ...next };
    try {
        localStorage.setItem(KEY, JSON.stringify(merged));
    } catch {
        // Storage full or blocked: the cloud copy still holds it.
    }
    window.dispatchEvent(new Event(EVENT));
    return merged;
}

export function onPersonChange(listener: () => void): () => void {
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
}

// ── Usernames ───────────────────────────────────────────────────────────
// One shape only: 3 to 24 lowercase letters, numbers, dots or underscores.
// Firestore has no "unique" setting, so the handle is the document id and
// it's claimed in a transaction: if two people try at once, one wins.
export function cleanUsername(raw: string): string {
    return raw.trim().toLowerCase().replace(/^@/, "");
}

export function isValidUsername(handle: string): boolean {
    return /^[a-z0-9_.]{3,24}$/.test(handle);
}

export type Availability = "invalid" | "taken" | "available" | "yours";

// The live check under the username box while you type.
export async function checkUsername(raw: string, myUid: string | null): Promise<Availability> {
    const handle = cleanUsername(raw);
    if (!isValidUsername(handle)) return "invalid";
    const snap = await getDoc(doc(database, "usernames", handle));
    if (!snap.exists()) return "available";
    return snap.data().uid === myUid ? "yours" : "taken";
}

export async function claimUsername(handle: string, previous: string, uid: string, name: string): Promise<void> {
    await runTransaction(database, async (tx) => {
        const ref = doc(database, "usernames", handle);
        const existing = await tx.get(ref);
        if (existing.exists() && existing.data().uid !== uid) {
            throw new Error("That username is taken.");
        }
        tx.set(ref, { uid, name });
        if (previous && previous !== handle) tx.delete(doc(database, "usernames", previous));
        tx.set(doc(database, "people", uid), { uid, name, username: handle }, { merge: true });
    });
    savePerson({ uid, username: handle, name });
}

// ── The directory ───────────────────────────────────────────────────────
// Called on every sign-in: keeps your public card and your email link
// current, so others can find you by either.
export async function publishPerson(person: Person): Promise<void> {
    if (!person.uid) return;
    const writes: Promise<void>[] = [
        // Empty fields are left out so a fresh device can't blank them.
        setDoc(doc(database, "people", person.uid), {
            uid: person.uid,
            ...(person.name ? { name: person.name } : {}),
            ...(person.username ? { username: person.username } : {}),
        }, { merge: true }),
    ];
    if (person.email) {
        writes.push(setDoc(doc(database, "emails", person.email.toLowerCase()), { uid: person.uid }));
    }
    await Promise.all(writes);
}

async function cardFor(uid: string): Promise<PersonCard | null> {
    const snap = await getDoc(doc(database, "people", uid));
    if (!snap.exists()) return { uid, name: "", username: "" };
    const data = snap.data();
    return { uid, name: data.name ?? "", username: data.username ?? "" };
}

// "@maya.chen", "maya.chen" or "maya@example.com" -> their public card,
// or null when no one on BetterEveryDay matches.
export async function findPerson(text: string): Promise<PersonCard | null> {
    const value = text.trim();
    if (!value) return null;
    const isEmail = value.includes("@") && !value.startsWith("@");
    const ref = isEmail
        ? doc(database, "emails", value.toLowerCase())
        : doc(database, "usernames", cleanUsername(value));
    if (!isEmail && !isValidUsername(cleanUsername(value))) return null;
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return cardFor(snap.data().uid as string);
}

// On sign-in: bring your card down to a new device (so your username
// follows you), fill in anything this device knows that the cloud
// doesn't, and keep the email link current.
export async function syncPersonOnSignIn(local: Person): Promise<Person> {
    if (!local.uid) return local;
    const cloud = await cardFor(local.uid);
    const merged: Person = {
        uid: local.uid,
        email: local.email,
        name: local.name || cloud?.name || "",
        username: local.username || cloud?.username || "",
    };
    await publishPerson(merged);
    return savePerson(merged);
}

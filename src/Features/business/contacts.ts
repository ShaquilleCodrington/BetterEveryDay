// ======================================================
// contacts.ts
// ------------------------------------------------------
// 2026-12-19 (Shaq): your connections on the Chat page. Anyone: people
// from your teams, or someone you looked up by username or email. For
// each one you keep the ways to reach them, as label + value rows
// (Email, Phone, Instagram, anything), whatever they gave you.
//
// Saved in your own account (users/{uid}/contacts/{theirUid}), so they
// follow you to every device. Only you can read them (firestore.rules,
// match /users/{uid}). Signed out, nothing is kept.
// ======================================================

import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, type Unsubscribe } from "firebase/firestore";
import { database } from "../../Services/firebase/config";

export type ContactDetail = { label: string; value: string };

export interface Contact {
    uid: string;
    name: string;
    username: string;
    details: ContactDetail[];
}

const contactsCol = (myUid: string) => collection(database, "users", myUid, "contacts");

export function watchContacts(myUid: string, onContacts: (list: Contact[]) => void): Unsubscribe {
    return onSnapshot(contactsCol(myUid), (snap) => {
        onContacts(snap.docs
            .map((d) => ({
                uid: d.id,
                name: d.data().name ?? "",
                username: d.data().username ?? "",
                details: Array.isArray(d.data().details) ? d.data().details : [],
            }))
            .sort((a, b) => (a.name || a.username).localeCompare(b.name || b.username)));
    }, () => onContacts([]));
}

export function saveContact(myUid: string, contact: Contact): Promise<void> {
    return setDoc(doc(contactsCol(myUid), contact.uid), {
        name: contact.name.slice(0, 120),
        username: contact.username.slice(0, 40),
        details: contact.details.slice(0, 30).map((d) => ({ label: d.label.slice(0, 40), value: d.value.slice(0, 300) })),
        updatedAt: serverTimestamp(),
    });
}

export function removeContact(myUid: string, uid: string): Promise<void> {
    return deleteDoc(doc(contactsCol(myUid), uid));
}

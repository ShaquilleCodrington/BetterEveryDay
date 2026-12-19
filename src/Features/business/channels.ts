// ======================================================
// channels.ts
// ------------------------------------------------------
// 2026-12-19 (Shaq): channels on the Chat page. Anyone in a team can make
// one and pick who's in it: two trainees and their trainer, all the
// trainees and their boss, everyone, anything. Only the people in a
// channel see it or its messages.
//
// Stored at businesses/{id}/channels/{channelId}:
//   name       what it's called
//   members    the uids of everyone in it (the maker is always in it)
//   createdBy  who made it; only they rename it or change who's in it
// Messages are comments with on "channel", teamId "ch:<channelId>"
// (teamComments.ts). Rules: firestore.rules, match /channels.
// ======================================================

import {
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
    type Unsubscribe,
} from "firebase/firestore";
import { database } from "../../Services/firebase/config";

export interface Channel {
    id: string;
    name: string;
    members: string[];
    createdBy: string;
}

export const channelKey = (channelId: string) => `ch:${channelId}`;

const channelsCol = (businessId: string) => collection(database, "businesses", businessId, "channels");

// The channels you're in, live.
export function watchMyChannels(businessId: string, uid: string, onChannels: (list: Channel[]) => void): Unsubscribe {
    const q = query(channelsCol(businessId), where("members", "array-contains", uid));
    return onSnapshot(q, (snap) => {
        onChannels(snap.docs
            .map((d) => ({ id: d.id, name: d.data().name ?? "", members: d.data().members ?? [], createdBy: d.data().createdBy ?? "" }))
            .sort((a, b) => a.name.localeCompare(b.name)));
    }, () => onChannels([]));
}

export async function makeChannel(businessId: string, myUid: string, name: string, members: string[]): Promise<string> {
    const ref = doc(channelsCol(businessId));
    await setDoc(ref, {
        name: name.trim().slice(0, 80),
        members: [...new Set([myUid, ...members])],
        createdBy: myUid,
        createdAt: serverTimestamp(),
    });
    return ref.id;
}

export function changeChannel(businessId: string, channelId: string, change: { name?: string; members?: string[] }): Promise<void> {
    return updateDoc(doc(channelsCol(businessId), channelId), change);
}

export function deleteChannel(businessId: string, channelId: string): Promise<void> {
    return deleteDoc(doc(channelsCol(businessId), channelId));
}

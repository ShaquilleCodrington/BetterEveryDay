// ======================================================
// teamComments.ts
// ------------------------------------------------------
// 2026-12-13 (Shaq): comments, so people in a business or group can talk
// to each other. Built on the same shared storage as shared pages and
// tasks (sharedItems.ts), not a new system.
//
// Stored at businesses/{id}/comments/{commentId}, one list for the space:
//   on "team"    the team's comment space. teamId "" = everyone here,
//                otherwise one small team.
//   on "shared"  comments under a shared page or task (sharedId). They
//                take the item's teamId, so the same people see both.
//
// createdAt / editedAt come from the server's clock (serverTimestamp),
// so every comment has a true time, whoever's computer wrote it.
//
// Rules are not filters: every read asks for exactly one teamId, the
// way firestore.rules (match /comments) checks it.
// ======================================================

import {
    arrayRemove,
    arrayUnion,
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
    type Timestamp,
    type Unsubscribe,
} from "firebase/firestore";
import { auth, database } from "../../Services/firebase/config";

// 2026-12-19 (Shaq): "direct" = a chat between two people (Chat page);
// its teamId is dmKey(you, them), so the rules can tell who's in it.
// "channel" = a channel anyone made (channels.ts); teamId "ch:<id>".
export type CommentPlace =
    | { on: "team"; teamId: string }
    | { on: "shared"; teamId: string; sharedId: string }
    | { on: "direct"; teamId: string }
    | { on: "channel"; teamId: string };

export function dmKey(a: string, b: string): string {
    return `dm:${[a, b].sort().join(":")}`;
}

// 2026-12-19 (Shaq): every comment is a notebook block. Missing = a plain
// comment block (older comments). text always holds the plain words,
// for previews; block holds the rest (its type, formatted parts,
// checklist items).
export interface CommentBlockData {
    type: "comment" | "text" | "heading" | "list" | "checklist" | "divider";
    spans?: { start: number; end: number; format: Record<string, unknown> }[];
    items?: { id: string; text: string; checked: boolean }[];
    // 2026-12-22 (Shaq): a list whose first line is its title.
    titled?: boolean;
}

export interface TeamComment {
    id: string;
    on: "team" | "shared" | "direct" | "channel";
    sharedId: string;      // "" for the team space
    teamId: string;        // "" = everyone in the space
    parentId: string | null; // a reply points at the comment it answers
    authorUid: string;
    authorName: string;
    text: string;
    createdAt: Date | null; // null only for a moment, until the server stamps it
    editedAt: Date | null;
    block?: CommentBlockData;
    // 2026-12-22 (Shaq): who liked it (their uids).
    likes: string[];
}

export const COMMENT_MAX = 4000;

const commentsCol = (businessId: string) => collection(database, "businesses", businessId, "comments");

function toDate(value: unknown): Date | null {
    return value && typeof (value as Timestamp).toDate === "function" ? (value as Timestamp).toDate() : null;
}

function placeQuery(businessId: string, place: CommentPlace) {
    return place.on !== "shared"
        ? query(commentsCol(businessId), where("on", "==", place.on), where("teamId", "==", place.teamId))
        : query(commentsCol(businessId), where("sharedId", "==", place.sharedId), where("teamId", "==", place.teamId));
}

// Oldest first, like a conversation. Replies come right after the comment they answer.
export function threadOrder(list: TeamComment[]): TeamComment[] {
    const time = (c: TeamComment) => c.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const byTime = [...list].sort((a, b) => time(a) - time(b));
    const ids = new Set(byTime.map((c) => c.id));
    const top = byTime.filter((c) => !c.parentId || !ids.has(c.parentId));
    const out: TeamComment[] = [];
    for (const c of top) {
        out.push(c);
        out.push(...byTime.filter((r) => r.parentId === c.id));
    }
    return out;
}

export function watchComments(
    businessId: string,
    place: CommentPlace,
    onComments: (list: TeamComment[]) => void,
    onError?: (e: unknown) => void,
): Unsubscribe {
    if (!auth.currentUser) { onComments([]); return () => {}; }
    return onSnapshot(placeQuery(businessId, place), (snap) => {
        onComments(threadOrder(snap.docs.map((d) => {
            // "estimate" fills in the time of a comment the server hasn't stamped yet.
            const data = d.data({ serverTimestamps: "estimate" });
            return {
                id: d.id,
                on: data.on,
                sharedId: data.sharedId ?? "",
                teamId: data.teamId ?? "",
                parentId: data.parentId ?? null,
                authorUid: data.authorUid,
                authorName: data.authorName ?? "",
                text: data.text ?? "",
                createdAt: toDate(data.createdAt),
                editedAt: toDate(data.editedAt),
                ...(data.block ? { block: data.block as CommentBlockData } : {}),
                likes: Array.isArray(data.likes) ? data.likes : [],
            } as TeamComment;
        })));
    }, (e) => onError?.(e));
}

export async function postComment(businessId: string, place: CommentPlace, text: string, authorName: string, parentId: string | null = null, block?: CommentBlockData): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("Sign in to comment.");
    const words = text.trim().slice(0, COMMENT_MAX);
    if (!words) return;
    await setDoc(doc(commentsCol(businessId)), {
        on: place.on,
        sharedId: place.on === "shared" ? place.sharedId : "",
        teamId: place.teamId,
        parentId,
        authorUid: uid,
        authorName: authorName.slice(0, 120),
        text: words,
        createdAt: serverTimestamp(),
        editedAt: null,
        ...(block ? { block } : {}),
    });
}

export function editComment(businessId: string, id: string, text: string, block?: CommentBlockData): Promise<void> {
    return updateDoc(doc(commentsCol(businessId), id), {
        text: text.trim().slice(0, COMMENT_MAX),
        editedAt: serverTimestamp(),
        ...(block ? { block } : {}),
    });
}

// 2026-12-22 (Shaq): like a comment, or take your like back. Anyone who
// can see the comment can do it; only your own uid changes.
export function likeComment(businessId: string, id: string, like: boolean): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) return Promise.reject(new Error("Sign in to like this."));
    return updateDoc(doc(commentsCol(businessId), id), { likes: like ? arrayUnion(uid) : arrayRemove(uid) });
}

export function removeComment(businessId: string, id: string): Promise<void> {
    return deleteDoc(doc(commentsCol(businessId), id));
}

// When someone stops sharing a page or task, its comments go with it.
export async function removeCommentsOn(businessId: string, sharedId: string, teamId: string): Promise<void> {
    const snap = await getDocs(placeQuery(businessId, { on: "shared", sharedId, teamId }));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

// "Dec 13, 4:21 PM", in the reader's own time zone.
export function commentTime(d: Date | null): string {
    if (!d) return "just now";
    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

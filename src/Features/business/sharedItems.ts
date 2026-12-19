// ======================================================
// sharedItems.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq, Assignment 5 R&D): your own pages and tasks, shared
// into a business or group, for everyone in it or one small team.
//
// Stored at businesses/{id}/shared/{itemId}. The person who shares it
// owns it. "view" = the team sees it; "edit" = the team can also tick
// the task / change its status, or change the page's text.
//
// Rules are not filters: a member may only ask for items whose teamId
// is "" (everyone) or one of their own small teams, so every read here
// is shaped exactly like the rule (firestore.rules, match /shared).
// ======================================================

import { collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where, type Unsubscribe } from "firebase/firestore";
import { auth, database } from "../../Services/firebase/config";
import type { Task } from "../../Data/tasks";
import type { ChecklistItem } from "../../Components/Checklist";
import type { Block, Page } from "../notes/types";
import type { SharedBook, SharedReminder } from "./sharedBooks";

export type SharedAccess = "view" | "edit";
export type SharedKind = "task" | "page" | "reminder" | "notebook" | "folder";
export const SHARED_KIND_LABEL: Record<SharedKind, string> = { task: "Task", page: "Page", reminder: "Reminder", notebook: "Notebook", folder: "Folder" };

export type SharedTask = { status: string; dueDate: string; priority: string; notes: string; checklist: ChecklistItem[] };
// 2026-12-14 (Shaq): each block carries who made it (by) and, once someone
// else changes it, who that was (editedBy), shown under the block. Small
// first: names only; times and a full history can come later.
export type SharedPageBlock = { type: "text" | "heading" | "list" | "checklist" | "divider" | "task"; text: string; by?: string; editedBy?: string };
export type SharedPage = { blocks: SharedPageBlock[] };

export interface SharedItem {
    id: string;
    // 2026-12-16 (Shaq): also reminders, whole notebooks and folders.
    kind: SharedKind;
    sourceId: string;      // the task, page, reminder, notebook or folder id in the owner's own data
    ownerUid: string;
    ownerName: string;
    teamId: string;        // "" = everyone in the space
    access: SharedAccess;
    title: string;
    task: SharedTask | null;
    page: SharedPage | null;
    // 2026-12-16: a reminder's words and time; a notebook's or folder's pages.
    reminder?: SharedReminder | null;
    book?: SharedBook | null;
    updatedAt: string;
    updatedBy: string;
    // 2026-12-13 (Shaq): the name under each change, Git-style ownership.
    // Missing on items saved before this.
    updatedByName?: string;
}

const sharedCol = (businessId: string) => collection(database, "businesses", businessId, "shared");

export function taskSnapshot(t: Task): SharedTask {
    return { status: t.status, dueDate: t.dueDate, priority: t.priority, notes: t.notes, checklist: t.checklist };
}

// ownerName: who shared it (the maker of every block). before: the copy
// already shared, so a block nobody changed since keeps its editor's name.
export function pageSnapshot(page: Page, blocks: Block[], tasks: Task[], ownerName = "", before?: SharedPage | null): SharedPage {
    const byId = new Map(blocks.map((b) => [b.id, b]));
    const out: SharedPageBlock[] = [];
    for (const id of page.blockIds) {
        const b = byId.get(id);
        if (!b) continue;
        switch (b.type) {
            case "text": case "heading": case "list":
                if (b.content.trim()) out.push({ type: b.type, text: b.content });
                break;
            case "checklist":
                out.push({ type: "checklist", text: b.content.map((c) => `${c.checked ? "☑" : "☐"} ${c.text}`).join("\n") });
                break;
            case "divider":
                out.push({ type: "divider", text: "" });
                break;
            // 2026-12-19 (Shaq): a comment keeps who wrote it.
            case "comment":
                if (b.content.trim()) out.push({ type: "text", text: `${b.by?.name ?? "Someone"}: ${b.content}` });
                break;
            case "task": {
                const t = tasks.find((x) => x.id === b.content.taskId);
                if (t) out.push({ type: "task", text: `${t.title} · ${t.status}` });
                break;
            }
        }
    }
    // 2026-12-14: names under the blocks.
    return {
        blocks: out.map((b, i) => {
            const old = before?.blocks[i];
            const keep = old && old.type === b.type && old.text === b.text ? old : null;
            return { ...b, by: keep?.by || ownerName, ...(keep?.editedBy ? { editedBy: keep.editedBy } : {}) };
        }),
    };
}

// Your own small teams, from your own team record. A member whose tier
// can't see the team list still needs these to ask for team items.
export async function readMyTeamIds(businessId: string, uid: string): Promise<string[]> {
    const member = await getDoc(doc(database, "businesses", businessId, "members", uid));
    const employeeId = member.exists() ? (member.data().employeeId as string | null) : null;
    if (!employeeId) return [];
    const me = await getDoc(doc(database, "businesses", businessId, "employees", employeeId));
    return me.exists() ? ((me.data().teamIds as string[] | undefined) ?? []) : [];
}

export async function shareItem(businessId: string, item: Omit<SharedItem, "id" | "ownerUid" | "updatedAt" | "updatedBy" | "updatedByName">): Promise<string> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("Sign in to share.");
    const ref = doc(sharedCol(businessId));
    await setDoc(ref, { ...item, ownerUid: uid, updatedAt: new Date().toISOString(), updatedBy: uid, updatedByName: item.ownerName });
    return ref.id;
}

export function unshareItem(businessId: string, id: string): Promise<void> {
    return deleteDoc(doc(sharedCol(businessId), id));
}

// Content changes, by the owner or by someone with edit access.
export function updateSharedContent(businessId: string, id: string, patch: { task?: SharedTask; page?: SharedPage; title?: string; reminder?: SharedReminder; book?: SharedBook }, myName = ""): Promise<void> {
    const uid = auth.currentUser?.uid ?? "";
    return updateDoc(doc(sharedCol(businessId), id), { ...patch, updatedAt: new Date().toISOString(), updatedBy: uid, updatedByName: myName });
}

// One field at a time ("task.status", "task.checklist", "page.blocks"),
// so two people changing different parts at once don't undo each other.
export function updateSharedField(businessId: string, id: string, path: "task.status" | "task.checklist" | "page.blocks", value: unknown, myName = ""): Promise<void> {
    const uid = auth.currentUser?.uid ?? "";
    return updateDoc(doc(sharedCol(businessId), id), { [path]: value, updatedAt: new Date().toISOString(), updatedBy: uid, updatedByName: myName });
}

export function setSharedAccess(businessId: string, id: string, access: SharedAccess): Promise<void> {
    return updateDoc(doc(sharedCol(businessId), id), { access });
}

// Everything this person may see, live. The space's owner reads all;
// anyone else reads "" + their own teams, plus whatever they shared.
export function watchShared(
    businessId: string,
    opts: { isOwner: boolean; myTeamIds: string[] },
    onItems: (items: SharedItem[]) => void,
    onError?: (e: unknown) => void,
): Unsubscribe {
    const uid = auth.currentUser?.uid;
    if (!uid) { onItems([]); return () => {}; }
    const parts = new Map<string, SharedItem[]>();
    const emit = () => {
        const all = new Map<string, SharedItem>();
        for (const list of parts.values()) for (const it of list) all.set(it.id, it);
        onItems([...all.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    };
    const listen = (name: string, q: ReturnType<typeof query> | ReturnType<typeof sharedCol>) =>
        onSnapshot(q, (snap) => {
            parts.set(name, snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharedItem, "id">) })));
            emit();
        }, (e) => onError?.(e));
    if (opts.isOwner) return listen("all", sharedCol(businessId));
    // "in" takes up to 30 values: everyone + 29 teams is plenty.
    const audiences = ["", ...opts.myTeamIds].slice(0, 30);
    const a = listen("teams", query(sharedCol(businessId), where("teamId", "in", audiences)));
    const b = listen("mine", query(sharedCol(businessId), where("ownerUid", "==", uid)));
    return () => { a(); b(); };
}

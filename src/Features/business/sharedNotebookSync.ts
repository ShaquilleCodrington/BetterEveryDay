// ======================================================
// sharedNotebookSync.ts          (added 2026-12-21)
// ------------------------------------------------------
// 2026-12-21 (Shaq): a notebook shared in a team is ONE notebook in
// everyone's notebooks, kept current for everyone. It is matched up with
// the team's copy whenever you sync: the Sync button, leaving a page, or
// signing in. Before, "Take it into my notebook" made a new copy each
// time, frozen at that moment, and the owner's changes only went out when
// they opened the Team page.
//
// How two people's changes come together, page by page and block by block:
//   - a block changed on both sides: the newer change wins;
//   - a block or page added on one side since the last match-up is kept;
//   - a block or page that was there at the last match-up and is gone on
//     one side was deleted there, so it goes on the other side too.
// The team's copy keeps the real blocks (checklists, formatting, tasks),
// plus the plain text the Files page shows.
//
// Notebooks only for now; a shared folder still shares a copy.
// ======================================================

import { doc, getDoc } from "firebase/firestore";
import { auth, database } from "../../Services/firebase/config";
import type { Task } from "../../Data/tasks";
import { loadTasks } from "../../Data/taskStorage";
import type { Block, Notebook, Page } from "../notes/types";
import { loadBlocks, loadNotebooks, loadPages, saveBlocks, saveNotebooks, savePages } from "../notes/storage/notebookStorage";
import { createNotebook } from "../notes/utils/NotesFactory";
import { pageSnapshot, updateSharedContent, type SharedItem, type SharedPageBlock } from "./sharedItems";
import type { SharedBook } from "./sharedBooks";
import { runAfterSync } from "../../Services/Snapshot/syncManager";

// A block as the team's copy keeps it (the block without its page).
export type RawBlock = { id: string; type: string; updatedAt?: string; [key: string]: unknown };
export interface BookPage {
    title: string;
    blocks: SharedPageBlock[];
    key?: string;
    updatedAt?: string;
    raw?: RawBlock[];
}

export const SHARED_NOTEBOOKS_CHANGED = "bettereveryday:sharedNotebooksChanged";

const later = (a?: string, b?: string) => ((a ?? "") > (b ?? "") ? a ?? "" : b ?? "");
// Firestore takes no undefined values; a plain JSON copy has none.
const clean = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function blocksOf(page: Page, blocks: Block[]): Block[] {
    const byId = new Map(blocks.map((b) => [b.id, b]));
    return page.blockIds.flatMap((id) => byId.get(id) ?? []);
}

function pageTime(page: Page, blocks: Block[]): string {
    return blocks.reduce((t, b) => later(t, b.updatedAt), page.updatedAt ?? "");
}

function toRaw(block: Block): RawBlock {
    const { pageId: _pageId, ...rest } = block as Block & { pageId: string };
    void _pageId;
    return clean(rest) as RawBlock;
}

// An older shared copy has text only: make blocks from it.
function rawFromText(key: string, blocks: SharedPageBlock[], at: string): RawBlock[] {
    return blocks.map((b, i) => {
        const id = `${key}-b${i}`;
        if (b.type === "divider") return { id, type: "divider", content: null, createdAt: at, updatedAt: at };
        if (b.type === "checklist") {
            return {
                id, type: "checklist", createdAt: at, updatedAt: at,
                content: b.text.split("\n").filter(Boolean).map((line, n) => ({ id: `${id}-${n}`, text: line.replace(/^[☑☐]\s?/, ""), checked: line.startsWith("☑") })),
            };
        }
        return { id, type: b.type === "task" ? "text" : b.type, content: b.text, createdAt: at, updatedAt: at };
    });
}

interface Side { key: string; title: string; updatedAt: string; raw: RawBlock[]; textOnly?: boolean }

// Block by block, with the last match-up (syncedAt) as the common past.
function mergeBlocks(mine: Side, theirs: Side, syncedAt: string): RawBlock[] {
    const theirsById = new Map(theirs.raw.map((b) => [b.id, b]));
    const mineIds = new Set(mine.raw.map((b) => b.id));
    const out: RawBlock[] = [];
    for (const b of mine.raw) {
        const other = theirsById.get(b.id);
        if (other) out.push((other.updatedAt ?? "") > (b.updatedAt ?? "") ? other : b);
        // Not in theirs: new here since the last match-up, or deleted there.
        else if (!syncedAt || (b.updatedAt ?? "") > syncedAt) out.push(b);
    }
    // Theirs only: new there since the last match-up (else deleted here).
    theirs.raw.forEach((b, i) => {
        if (mineIds.has(b.id)) return;
        if (syncedAt && (b.updatedAt ?? "") <= syncedAt) return;
        const before = theirs.raw[i - 1];
        const at = before ? out.findIndex((x) => x.id === before.id) : -1;
        out.splice(at + 1, 0, b);
    });
    return out;
}

const sameRaw = (a: RawBlock[], b: RawBlock[]) => JSON.stringify(a) === JSON.stringify(b);

// Matches one linked notebook with the team's copy.
async function syncOne(notebook: Notebook, uid: string, tasks: Task[]): Promise<boolean> {
    const link = notebook.sharedLink!;
    const snap = await getDoc(doc(database, "businesses", link.businessId, "shared", link.itemId)).catch(() => null);
    if (!snap?.exists()) return false;
    const item = { id: snap.id, ...(snap.data() as Omit<SharedItem, "id">) } as SharedItem;
    if (item.kind !== "notebook" || !item.book) return false;
    const mayWrite = item.ownerUid === uid || item.access === "edit";
    const syncedAt = link.syncedAt ?? "";
    const now = new Date().toISOString();

    const allPages = loadPages();
    let allBlocks = loadBlocks();
    const local = notebook.pageIds.flatMap((id) => allPages.find((p) => p.id === id) ?? []);
    const cloudPages = (item.book.sections[0]?.pages ?? []) as BookPage[];

    // Their side, keyed. An older shared copy has no keys: the owner's
    // pages match it by title, anyone else's by its place.
    const theirs: Side[] = cloudPages.map((p, i) => {
        const titled = !p.key && item.ownerUid === uid ? local.find((l) => (l.title || "Untitled page") === p.title) : null;
        const key = p.key ?? (titled ? titled.sharedKey ?? titled.id : `${item.id}-p${i}`);
        const at = p.updatedAt ?? item.updatedAt;
        return { key, title: p.title, updatedAt: at, raw: p.raw ?? rawFromText(key, p.blocks, at), textOnly: !p.raw };
    });
    const mine: (Side & { page: Page })[] = local.map((page) => {
        const blocks = blocksOf(page, allBlocks);
        return { key: page.sharedKey ?? page.id, title: page.title || "Untitled page", updatedAt: pageTime(page, blocks), raw: blocks.map(toRaw), page };
    });

    const theirsByKey = new Map(theirs.map((s) => [s.key, s]));
    const mineByKey = new Map(mine.map((s) => [s.key, s]));
    const merged: Side[] = [];
    let push = false;
    const drop: Page[] = [];

    for (const m of mine) {
        const t = theirsByKey.get(m.key);
        const since = m.page.sharedSyncedAt ?? syncedAt;
        if (!t) {
            // Was in the team's copy at the last match-up and isn't now:
            // someone deleted it. Else it's new here.
            if (m.page.sharedSyncedAt && m.updatedAt <= m.page.sharedSyncedAt) { drop.push(m.page); continue; }
            merged.push(m); push = true; continue;
        }
        // A text-only copy of a page you have is the one you shared before
        // blocks were kept: yours is the real one.
        const raw = t.textOnly ? m.raw : mergeBlocks(m, t, since);
        const titleNewer = t.updatedAt > m.updatedAt ? t.title : m.title;
        const side = { key: m.key, title: titleNewer, updatedAt: later(m.updatedAt, t.updatedAt), raw };
        merged.push(side);
        if (!sameRaw(raw, t.raw) || side.title !== t.title || !cloudPages.some((p) => p.key === m.key && p.raw)) push = true;
    }
    theirs.forEach((t, i) => {
        if (mineByKey.has(t.key)) return;
        // Deleted here since the last match-up: leave it out.
        if (syncedAt && t.updatedAt <= syncedAt && notebook.sharedLink?.syncedAt) { push = true; return; }
        const before = theirs[i - 1];
        const at = before ? merged.findIndex((s) => s.key === before.key) : -1;
        merged.splice(at + 1, 0, t);
    });

    // The team's copy.
    if (mayWrite && (push || drop.length > 0)) {
        const fakeBlocks = (side: Side): Block[] => side.raw.map((b) => ({ ...b, pageId: side.key }) as unknown as Block);
        const book: SharedBook = {
            sections: [{
                title: notebook.title || item.title || "Untitled notebook",
                pages: merged.map((side) => {
                    const page = { id: side.key, blockIds: side.raw.map((b) => b.id) } as Page;
                    return clean({
                        title: side.title,
                        key: side.key,
                        updatedAt: side.updatedAt,
                        raw: side.raw,
                        blocks: pageSnapshot(page, fakeBlocks(side), tasks, item.ownerName).blocks,
                    });
                }),
            }],
        };
        const me = auth.currentUser?.displayName || auth.currentUser?.email?.split("@")[0] || "";
        await updateSharedContent(link.businessId, item.id, { title: notebook.title || item.title, book }, me);
    }

    // Your copy.
    let pages = loadPages();
    let changed = false;
    const order: string[] = [];
    for (const side of merged) {
        const existing = mineByKey.get(side.key)?.page;
        const blocks: Block[] = side.raw.map((b) => ({ ...b, pageId: existing?.id ?? "" }) as unknown as Block);
        if (existing) {
            const before = mineByKey.get(side.key);
            const differs = !before || !sameRaw(before.raw, side.raw) || before.title !== side.title;
            const ids = new Set(existing.blockIds);
            if (differs) {
                allBlocks = [...allBlocks.filter((b) => !ids.has(b.id)), ...blocks.map((b) => ({ ...b, pageId: existing.id }))];
                changed = true;
            }
            pages = pages.map((p) => (p.id === existing.id ? {
                ...p,
                title: side.title,
                blockIds: side.raw.map((b) => b.id),
                sharedKey: side.key,
                sharedSyncedAt: now,
                ...(differs ? { updatedAt: side.updatedAt } : {}),
            } : p));
            order.push(existing.id);
        } else {
            const id = crypto.randomUUID();
            pages = [...pages, {
                id, notebookId: notebook.id, createdAt: now, updatedAt: side.updatedAt, title: side.title,
                blockIds: side.raw.map((b) => b.id), userId: uid, visibility: "private",
                sharedKey: side.key, sharedSyncedAt: now,
            } as Page];
            allBlocks = [...allBlocks, ...blocks.map((b) => ({ ...b, pageId: id }))];
            order.push(id);
            changed = true;
        }
    }
    for (const gone of drop) {
        const ids = new Set(gone.blockIds);
        allBlocks = allBlocks.filter((b) => !ids.has(b.id));
        pages = pages.filter((p) => p.id !== gone.id);
        changed = true;
    }
    if (changed) saveBlocks(allBlocks);
    savePages(pages);
    saveNotebooks(loadNotebooks().map((n) => (n.id === notebook.id ? {
        ...n,
        pageIds: [...order, ...n.pageIds.filter((id) => !order.includes(id) && !drop.some((d) => d.id === id) && pages.some((p) => p.id === id))],
        sharedLink: { ...link, syncedAt: now },
        ...(changed ? { updatedAt: now } : {}),
    } : n)));
    return changed;
}

let running: Promise<void> | null = null;
let again = false;

// Every shared notebook on this device, matched up with its team's copy.
export function syncSharedNotebooks(uid: string): Promise<void> {
    // Asked again while one runs: run once more after it, so the newest
    // edits are never left out.
    if (running) { again = true; return running; }
    running = (async () => { do { again = false; await syncAll(uid); } while (again); })().finally(() => { running = null; });
    return running;
}

async function syncAll(uid: string): Promise<void> {
    const linked = loadNotebooks().filter((n) => n.sharedLink && n.userId === uid);
    if (!linked.length) return;
    const tasks = loadTasks();
    let changed = false;
    for (const notebook of linked) {
        try {
            if (await syncOne(notebook, uid, tasks)) changed = true;
        } catch (error) {
            console.error("[shared] a shared notebook didn't sync, will try again next time", error);
        }
    }
    if (changed) window.dispatchEvent(new Event(SHARED_NOTEBOOKS_CHANGED));
}
runAfterSync(syncSharedNotebooks);

// The owner's notebook, marked as the shared one (when sharing it, or for
// a notebook shared before this existed).
export function linkMyNotebook(notebookId: string, businessId: string, itemId: string): void {
    const notebooks = loadNotebooks();
    const n = notebooks.find((x) => x.id === notebookId);
    if (!n || (n.sharedLink?.itemId === itemId && n.sharedLink.businessId === businessId)) return;
    saveNotebooks(notebooks.map((x) => (x.id === notebookId ? { ...x, sharedLink: { businessId, itemId } } : x)));
}

// "Open in my notebooks": your one copy of a shared notebook. Made the
// first time (then filled in from the team's copy); the same one after.
export async function openSharedNotebook(item: SharedItem, businessId: string, uid: string): Promise<string | null> {
    let notebook = loadNotebooks().find((n) => n.sharedLink?.itemId === item.id && n.sharedLink.businessId === businessId);
    if (!notebook) {
        notebook = { ...createNotebook(item.title || "Shared notebook", uid), pageIds: [], sharedLink: { businessId, itemId: item.id } };
        saveNotebooks([...loadNotebooks(), notebook]);
    }
    await syncOne(notebook, uid, loadTasks()).catch((error) => console.error("[shared] couldn't open the shared notebook", error));
    const fresh = loadNotebooks().find((n) => n.id === notebook!.id);
    return fresh?.pageIds[0] ?? null;
}

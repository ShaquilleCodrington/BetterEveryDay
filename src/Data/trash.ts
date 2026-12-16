// 2026-12-16 (Shaq, round 17): the Trash.
// A deleted page keeps a full copy here (its words, blocks and where it
// lived) for 30 days, so it can be put back into its notebook from
// Settings > Deleted, even if it was made and deleted the same day.
// It stays on this device; the deletion itself still syncs as before.
import type { Block, Notebook, Page } from "../Features/notes/types";
import { loadBlocks, loadNotebooks, loadPages, saveBlocks, saveNotebooks, savePages } from "../Features/notes/storage/notebookStorage";
import { restoreItemsNow } from "../Services/Snapshot/syncManager";

export const TRASH_KEY = "bettereveryday:trash";
export const TRASH_DAYS = 30;

export interface TrashEntry {
    id: string; // the page's id
    kind: "page";
    title: string;
    notebookId: string;
    notebookTitle: string;
    deletedAt: string;
    page: Page;
    blocks: Block[];
    // Set when the whole notebook was deleted, so it can come back too.
    notebook?: Notebook;
}

export function loadTrash(): TrashEntry[] {
    try {
        const list = JSON.parse(localStorage.getItem(TRASH_KEY) ?? "[]") as TrashEntry[];
        const cutoff = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000;
        return list.filter((entry) => new Date(entry.deletedAt).getTime() > cutoff);
    } catch {
        return [];
    }
}

function saveTrash(list: TrashEntry[]): void {
    try {
        localStorage.setItem(TRASH_KEY, JSON.stringify(list));
    } catch {
        // Full storage: the page is still deleted, just not kept.
    }
}

// Call before the page and its blocks are removed.
export function putPageInTrash(page: Page, blocks: Block[], goneNotebook?: Notebook): void {
    const notebook = goneNotebook ?? loadNotebooks().find((item) => item.id === page.notebookId);
    const entry: TrashEntry = {
        id: page.id,
        kind: "page",
        title: page.title || "Untitled Page",
        notebookId: page.notebookId,
        notebookTitle: notebook?.title || "a notebook",
        deletedAt: new Date().toISOString(),
        page,
        blocks: blocks.filter((block) => block.pageId === page.id),
        ...(goneNotebook ? { notebook: goneNotebook } : {}),
    };
    saveTrash([entry, ...loadTrash().filter((item) => item.id !== page.id)]);
}

export function removeFromTrash(id: string): void {
    saveTrash(loadTrash().filter((entry) => entry.id !== id));
}

// Puts the page back into its notebook. A deleted notebook comes back with
// it; otherwise a page whose notebook is gone goes into your first notebook.
// Returns the notebook's name.
export async function putBackFromTrash(entry: TrashEntry, userId: string | null): Promise<string> {
    const notebooks = loadNotebooks();
    const bringNotebook = !notebooks.some((item) => item.id === entry.notebookId) && entry.notebook ? entry.notebook : null;
    const home = bringNotebook ?? notebooks.find((item) => item.id === entry.notebookId) ?? notebooks[0];
    if (!home) throw new Error("No notebook to put it in. Make a notebook first.");
    const now = new Date().toISOString();
    const page: Page = { ...entry.page, notebookId: home.id, updatedAt: now };

    if (userId) {
        // Through the sync, so the deletion is cleared on every device.
        await restoreItemsNow(userId, [
            ...(bringNotebook ? [{ collection: "notebooks" as const, id: bringNotebook.id, item: bringNotebook }] : []),
            { collection: "pages" as const, id: page.id, item: page },
            ...entry.blocks.map((block) => ({ collection: "blocks" as const, id: block.id, item: block })),
        ]);
    } else {
        if (bringNotebook) saveNotebooks([...notebooks, bringNotebook]);
        const pages = loadPages();
        if (!pages.some((item) => item.id === page.id)) savePages([...pages, page]);
        const blocks = loadBlocks();
        const have = new Set(blocks.map((block) => block.id));
        saveBlocks([...blocks, ...entry.blocks.filter((block) => !have.has(block.id))]);
    }
    removeFromTrash(entry.id);
    return home.title || "your notebook";
}

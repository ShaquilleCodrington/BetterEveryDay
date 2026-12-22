// ======================================================
// recentPages.ts                 (added 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): the page you were last on in each notebook, on this
// device, so opening a notebook again (or the browser) takes you back to
// it instead of the first page.
// ======================================================

const KEY = "bettereveryday:notebookLastPage";

function read(): Record<string, string> {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, string>; } catch { return {}; }
}

// When each notebook was last opened (the browser's "Last Opened" sort
// and "Recently opened" list read it).
export const NOTEBOOK_OPENED_KEY = "bettereveryday:notebookOpened";

export function readOpenedTimes(): Record<string, string> {
    try { return JSON.parse(localStorage.getItem(NOTEBOOK_OPENED_KEY) || "{}") as Record<string, string>; } catch { return {}; }
}

export function stampOpened(notebookId: string): void {
    try { localStorage.setItem(NOTEBOOK_OPENED_KEY, JSON.stringify({ ...readOpenedTimes(), [notebookId]: new Date().toISOString() })); } catch { /* storage full or off */ }
}

// Opening a page counts as opening its notebook.
export function rememberPage(notebookId: string, pageId: string): void {
    stampOpened(notebookId);
    const all = read();
    if (all[notebookId] === pageId) return;
    try { localStorage.setItem(KEY, JSON.stringify({ ...all, [notebookId]: pageId })); } catch { /* storage full or off */ }
}

export function lastPageIn(notebookId: string): string | null {
    return read()[notebookId] ?? null;
}

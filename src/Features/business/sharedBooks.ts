// ======================================================
// sharedBooks.ts                (added 2026-12-16)
// ------------------------------------------------------
// 2026-12-16 (Shaq): the Shared panel can share and create
// more than single pages and tasks: whole notebooks, whole
// folders and reminders. It can also make the real thing in
// your own space first (so it opens in the full editor, on
// your calendar, in your notebooks), and copy what someone
// shared into your own notebooks ("Take it into my notebook").
//
// A shared notebook or folder is a copy of its pages at the
// time it was shared, like a shared page; "Update from mine"
// sends a fresh copy.
// ======================================================

import type { Task } from "../../Data/tasks";
import type { ChecklistItem } from "../../Components/Checklist";
import type { Block, Notebook, NotebookFolder, Page } from "../notes/types";
import {
    loadBlocks, loadNotebookFolders, loadNotebooks, loadPages,
    saveBlocks, saveNotebookFolders, saveNotebooks, savePages,
} from "../notes/storage/notebookStorage";
import { createNotebook, createPage } from "../notes/utils/NotesFactory";
import { newReminder, upsertReminder, type Reminder } from "../../Data/reminders";
import { defaultReminderSchedule } from "../schedule/schedule";
import { pageSnapshot, type SharedPage, type SharedPageBlock } from "./sharedItems";

// What's shared for a notebook (one section) or a folder (one per notebook).
export type SharedBook = { sections: { title: string; pages: { title: string; blocks: SharedPageBlock[] }[] }[] };
export type SharedReminder = { text: string; day: string; time: string; repeat: string };

// ── Snapshots ────────────────────────────────────────────────────────────

function pagesOf(notebook: Notebook, pages: Page[]): Page[] {
    const byId = new Map(pages.map((p) => [p.id, p]));
    const ordered = notebook.pageIds.flatMap((id) => byId.get(id) ?? []);
    const rest = pages.filter((p) => p.notebookId === notebook.id && !notebook.pageIds.includes(p.id));
    return [...ordered, ...rest];
}

export function notebookSnapshot(notebook: Notebook, tasks: Task[], ownerName: string): SharedBook {
    const pages = loadPages();
    const blocks = loadBlocks();
    return {
        sections: [{
            title: notebook.title || "Untitled notebook",
            pages: pagesOf(notebook, pages).map((p) => ({ title: p.title || "Untitled page", blocks: pageSnapshot(p, blocks, tasks, ownerName).blocks })),
        }],
    };
}

export function folderSnapshot(folder: NotebookFolder, tasks: Task[], ownerName: string): SharedBook {
    const notebooks = loadNotebooks().filter((n) => n.folderId === folder.id);
    return { sections: notebooks.flatMap((n) => notebookSnapshot(n, tasks, ownerName).sections) };
}

export function reminderSnapshot(reminder: Reminder): SharedReminder {
    return { text: reminder.title, day: reminder.day, time: reminder.schedule.allDay ? "" : reminder.schedule.start, repeat: reminder.schedule.repeat };
}

// ── Making the real thing in your own space ──────────────────────────────

// A new notebook (in a folder, if given) with one empty page.
export function makeNotebook(title: string, userId: string | null, folderId?: string): { notebook: Notebook; page: Page } {
    const notebook = createNotebook(title || "Untitled notebook", userId);
    if (folderId) notebook.folderId = folderId;
    const { page, blocks } = createPage(notebook.id, userId, "Untitled page");
    notebook.pageIds = [page.id];
    saveNotebooks([...loadNotebooks(), notebook]);
    savePages([...loadPages(), page]);
    saveBlocks([...loadBlocks(), ...(blocks as Block[])]);
    return { notebook, page };
}

// A new page in the notebook named after the space ("Shared in Job Seekers").
// 2026-12-19 (Shaq): `inWhat` names the notebook: "Shared in" (default) or
// "Public in" for pages made on the Public page.
export function makePageIn(spaceName: string, title: string, userId: string | null, inWhat = "Shared in"): Page {
    const name = `${inWhat} ${spaceName || "my team"}`;
    let notebook = loadNotebooks().find((n) => n.title === name);
    if (!notebook) {
        notebook = createNotebook(name, userId);
        saveNotebooks([...loadNotebooks(), notebook]);
    }
    const { page, blocks } = createPage(notebook.id, userId, title || "Untitled page");
    savePages([...loadPages(), page]);
    saveBlocks([...loadBlocks(), ...(blocks as Block[])]);
    saveNotebooks(loadNotebooks().map((n) => (n.id === notebook!.id ? { ...n, pageIds: [...n.pageIds, page.id], updatedAt: new Date().toISOString() } : n)));
    return page;
}

export function makeFolder(title: string, userId: string | null): { folder: NotebookFolder; notebook: Notebook; page: Page } {
    const now = new Date().toISOString();
    const folder: NotebookFolder = { id: crypto.randomUUID(), title: title || "Untitled folder", userId, createdAt: now, updatedAt: now };
    saveNotebookFolders([...loadNotebookFolders(), folder]);
    const { notebook, page } = makeNotebook("Notes", userId, folder.id);
    return { folder, notebook, page };
}

export function makeReminder(text: string, day: string, time: string, userId: string | null): Reminder {
    const schedule = { ...defaultReminderSchedule(time || "09:00"), google: false };
    return upsertReminder(newReminder(text || "Reminder", day, schedule, userId));
}

// ── Copying what someone shared into your own notebooks ──────────────────

function toBlocks(pageId: string, shared: SharedPageBlock[]): Block[] {
    const now = new Date().toISOString();
    const base = () => ({ id: crypto.randomUUID(), pageId, createdAt: now, updatedAt: now });
    return shared.map((b): Block => {
        if (b.type === "divider") return { ...base(), type: "divider", content: null } as Block;
        if (b.type === "heading" || b.type === "list") return { ...base(), type: b.type, content: b.text } as Block;
        if (b.type === "checklist") {
            const items: ChecklistItem[] = b.text.split("\n").filter(Boolean).map((line) => ({
                id: crypto.randomUUID(), checked: line.startsWith("☑"), text: line.replace(/^[☑☐]\s?/, ""),
            }));
            return { ...base(), type: "checklist", content: items } as Block;
        }
        return { ...base(), type: "text", content: b.text } as Block;
    });
}

// Makes one notebook holding the pages; returns the first page's id.
export function copyIntoMyNotebook(title: string, pages: { title: string; blocks: SharedPageBlock[] }[], userId: string | null): string | null {
    const notebook = createNotebook(title || "Shared with me", userId);
    const newPages: Page[] = [];
    const newBlocks: Block[] = [];
    for (const shared of pages) {
        const { page } = createPage(notebook.id, userId, shared.title);
        const blocks = toBlocks(page.id, shared.blocks);
        page.blockIds = blocks.map((b) => b.id);
        newPages.push(page);
        newBlocks.push(...blocks);
    }
    notebook.pageIds = newPages.map((p) => p.id);
    saveNotebooks([...loadNotebooks(), notebook]);
    savePages([...loadPages(), ...newPages]);
    saveBlocks([...loadBlocks(), ...newBlocks]);
    return newPages[0]?.id ?? null;
}

export function sharedPageAsList(title: string, page: SharedPage): { title: string; blocks: SharedPageBlock[] }[] {
    return [{ title, blocks: page.blocks }];
}

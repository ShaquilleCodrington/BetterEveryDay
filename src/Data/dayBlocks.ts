// ======================================================
// dayBlocks.ts
// ------------------------------------------------------
// 2026-12-14 (Shaq): blocks you put on an hour of a calendar day (the
// hour view, Features/Calendar/DayHours.tsx). Every hour starts empty;
// click it to add some words or a checklist there. A block belongs to one
// day and one hour (-1 = "All day").
//
// Stored on this device under DAY_BLOCKS_STORAGE_KEY and synced with the
// personal snapshot, the same way reminders are.
// ======================================================

import { useSyncExternalStore } from "react";
import type { ChecklistItem } from "../Components/Checklist";

export type DayBlock = {
    id: string;
    userId: string | null;
    createdAt: string;
    updatedAt: string;

    day: string;            // "YYYY-MM-DD"
    hour: number;           // 0-23, or -1 for All day
    type: "text" | "checklist";
    text: string;           // the words (text blocks)
    items: ChecklistItem[]; // the checklist (checklist blocks)
};

const STORAGE_KEY = "bettereveryday:dayBlocks";
export const DAY_BLOCKS_STORAGE_KEY = STORAGE_KEY;
export const DAY_BLOCKS_CHANGED_EVENT = "bettereveryday:dayBlocks-changed";

export function loadDayBlocks(): DayBlock[] {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as DayBlock[];
    } catch {
        return [];
    }
}

export function saveDayBlocks(blocks: DayBlock[]): void {
    const text = JSON.stringify(blocks);
    if (localStorage.getItem(STORAGE_KEY) === text) return;
    localStorage.setItem(STORAGE_KEY, text);
    window.dispatchEvent(new Event(DAY_BLOCKS_CHANGED_EVENT));
}

export function newDayBlock(day: string, hour: number, type: DayBlock["type"], userId: string | null): DayBlock {
    const now = new Date().toISOString();
    return {
        id: crypto.randomUUID(),
        userId,
        createdAt: now,
        updatedAt: now,
        day,
        hour,
        type,
        text: "",
        // 2026-12-16 (Shaq): a new checklist starts with its title line.
        items: type === "checklist" ? [{ id: crypto.randomUUID(), text: "", checked: false, heading: true }, { id: crypto.randomUUID(), text: "", checked: false }] : [],
    };
}

// Adds or replaces one block in the saved list, stamping updatedAt.
export function upsertDayBlock(block: DayBlock): void {
    const stamped = { ...block, updatedAt: new Date().toISOString() };
    const list = loadDayBlocks();
    const at = list.findIndex((item) => item.id === block.id);
    if (at === -1) list.push(stamped); else list[at] = stamped;
    saveDayBlocks(list);
}

export function deleteDayBlock(blockId: string): void {
    saveDayBlocks(loadDayBlocks().filter((item) => item.id !== blockId));
}

// ── The saved list, as a React value (same as useReminders) ───────────
let cachedText: string | null = null;
let cachedList: DayBlock[] = [];

function current(): DayBlock[] {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text !== cachedText) {
        cachedText = text;
        cachedList = loadDayBlocks();
    }
    return cachedList;
}

function subscribe(onChange: () => void): () => void {
    const onStorage = (event: StorageEvent) => event.key === STORAGE_KEY && onChange();
    window.addEventListener("storage", onStorage);
    window.addEventListener(DAY_BLOCKS_CHANGED_EVENT, onChange);
    return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(DAY_BLOCKS_CHANGED_EVENT, onChange);
    };
}

export function useDayBlocks(): DayBlock[] {
    return useSyncExternalStore(subscribe, current, current);
}

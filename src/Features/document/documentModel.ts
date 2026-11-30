// ======================================================
// documentModel.ts              (added 2026-11-30)
// ------------------------------------------------------
// Turns pages and their blocks into a document: a list
// of items, each with its text and resolved style.
//
// This is the one place that decides how every block
// type looks outside the editor. The document preview,
// the hover preview and the PDF export all read from it,
// so what you preview is what you export.
//
// Each block type has a default style (BLOCK_DEFAULTS).
// A block's own format (set with right-click) is laid
// over that default, one field at a time.
//
//   heading     18pt bold
//   text        11pt (text typed into a new block is
//               saved as "empty" and is treated the same)
//   empty       blank line when it has no text
//   list        11pt, one bullet per line
//   checklist   11pt, a box per item (blank rows left out)
//   divider     a horizontal line
//   task        the task's title, due date, status,
//               checklist and notes
//
// [[Name]] is written as just Name.
// ======================================================

import type { Task } from "../../Data/tasks";
import type { Block, BlockFormat, Page } from "../notes/types";
import { DEFAULT_FONT_ID } from "./documentFonts";

export interface DocStyle {
    font: string;      // a DOCUMENT_FONTS id
    size: number;      // points
    bold: boolean;
    italic: boolean;
    underline: boolean;
}

export type DocItem =
    | { kind: "heading" | "paragraph"; blockId: string; text: string; style: DocStyle }
    | { kind: "list"; blockId: string; items: string[]; style: DocStyle }
    | { kind: "checklist"; blockId: string; items: { text: string; checked: boolean }[]; style: DocStyle }
    | { kind: "space"; blockId: string }
    | { kind: "divider"; blockId: string }
    | { kind: "task"; blockId: string; task: Task };

export interface DocPage {
    pageId: string;
    title: string;
    items: DocItem[];
}

// A page with its blocks in order and the tasks they show.
// Same shape as PageBundle, which is what Community stores.
export interface PageSource {
    page: Page;
    blocks: Block[];
    tasks: Task[];
}

const base: DocStyle = {
    font: DEFAULT_FONT_ID, size: 11, bold: false, italic: false, underline: false,
};

export const BLOCK_DEFAULTS = {
    heading: { ...base, size: 18, bold: true },
    text: base,
    list: base,
    checklist: base,
} as const;

export const TITLE_STYLE: DocStyle = { ...base, size: 24, bold: true };

// The block's default with its own format laid over it.
export function resolveStyle(defaults: DocStyle, format?: BlockFormat): DocStyle {
    return {
        font: format?.font ?? defaults.font,
        size: format?.size ?? defaults.size,
        bold: format?.bold ?? defaults.bold,
        italic: format?.italic ?? defaults.italic,
        underline: format?.underline ?? defaults.underline,
    };
}

// [[Name]] -> Name
export const plainText = (text: string) =>
    text.replace(/\[\[([^[\]\n]+)\]\]/g, (_, name: string) => name.trim());

function toItem(block: Block, tasks: Task[]): DocItem | null {
    const text = (value: unknown) => plainText(String(value ?? ""));

    switch (block.type) {
        case "heading":
            return { kind: "heading", blockId: block.id, text: text(block.content),
                style: resolveStyle(BLOCK_DEFAULTS.heading, block.format) };

        case "empty":
        case "text":
            return block.content
                ? { kind: "paragraph", blockId: block.id, text: text(block.content),
                    style: resolveStyle(BLOCK_DEFAULTS.text, block.format) }
                : { kind: "space", blockId: block.id };

        case "list":
            return { kind: "list", blockId: block.id,
                items: String(block.content ?? "").split("\n")
                    .filter(line => line.trim() !== "").map(text),
                style: resolveStyle(BLOCK_DEFAULTS.list, block.format) };

        case "checklist":
            return { kind: "checklist", blockId: block.id,
                items: (block.content ?? [])
                    .filter(item => item.text.trim() !== "")
                    .map(item => ({ text: text(item.text), checked: item.checked })),
                style: resolveStyle(BLOCK_DEFAULTS.checklist, block.format) };

        case "divider":
            return { kind: "divider", blockId: block.id };

        case "task": {
            const task = tasks.find(item => item.id === block.content.taskId);

            // Blank checklist rows are left out, as in checklist blocks.
            return task
                ? { kind: "task", blockId: block.id, task: {
                    ...task,
                    checklist: task.checklist.filter(item => item.text.trim() !== ""),
                } }
                : null;
        }

        default:
            return null;
    }
}

export function buildDocPage({ page, blocks, tasks }: PageSource): DocPage {
    return {
        pageId: page.id,
        title: page.title.trim() || "Untitled Page",
        items: blocks.flatMap(block => toItem(block, tasks) ?? []),
    };
}

// One page from the editor's state: its blocks in page order and
// the tasks its task blocks point at.
export function sourceFromState(page: Page, blocks: Block[], tasks: Task[]): PageSource {
    const byId = new Map(blocks
        .filter(block => block.pageId === page.id)
        .map(block => [block.id, block] as const));
    const ordered = page.blockIds.flatMap(id => byId.get(id) ?? []);
    const taskIds = new Set(ordered.flatMap(block =>
        block.type === "task" ? [block.content.taskId] : []));

    return {
        page,
        blocks: ordered,
        tasks: tasks.filter(task => taskIds.has(task.id)),
    };
}

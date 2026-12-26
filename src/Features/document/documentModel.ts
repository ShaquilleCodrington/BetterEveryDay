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
//
// 2026-12-03: text, empty and heading blocks can have
// formatted parts (spans). Those items carry `runs`: the
// text in pieces, each with its own style, so the preview,
// hover preview and PDF show the formatted parts too.
// ======================================================

// 2026-12-04: list lines with their formatted parts.
import { splitLinesWithSpans } from "../notes/editor/richTextModel";
import type { Task } from "../../Data/tasks";
import type { Block, BlockFormat, FormatSpan, Page } from "../notes/types";
import { DEFAULT_FONT_ID } from "./documentFonts";

export interface DocStyle {
    font: string;      // a DOCUMENT_FONTS id
    size: number;      // points
    bold: boolean;
    italic: boolean;
    underline: boolean;
}

// 2026-12-03: a piece of a block's text with its own style.
export interface DocRun {
    text: string;
    style: DocStyle;
}

export type DocItem =
    // 2026-12-03: runs is set only when the block has formatted parts.
    | { kind: "heading" | "paragraph"; blockId: string; text: string; style: DocStyle; runs?: DocRun[] }
    // 2026-12-04: list lines and checklist items carry runs too when
    // they have formatted parts.
    | { kind: "list"; blockId: string; items: { text: string; runs?: DocRun[] }[]; style: DocStyle }
    | { kind: "checklist"; blockId: string; items: { text: string; checked: boolean; runs?: DocRun[] }[]; style: DocStyle }
    | { kind: "space"; blockId: string }
    | { kind: "divider"; blockId: string }
    // 2026-12-04: checklistRuns: each checklist row's formatted parts
    // (undefined for a row without any), in the same order.
    | { kind: "task"; blockId: string; task: Task; checklistRuns?: (DocRun[] | undefined)[] };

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

// 2026-12-03: a block's text cut into pieces at its spans, each piece
// with the span's format (none for unformatted text). Positions past
// the end of the text are ignored. Used by the editor's formatted view
// (FormattedText in FormatMenu.tsx) and by textRuns below.
export function textSegments(
    text: string,
    spans: FormatSpan[] = [],
): { text: string; format?: BlockFormat }[] {
    const segments: { text: string; format?: BlockFormat }[] = [];
    let at = 0;

    for (const span of [...spans].sort((a, b) => a.start - b.start)) {
        const start = Math.max(at, Math.min(span.start, text.length));
        const end = Math.min(span.end, text.length);

        if (start > at) segments.push({ text: text.slice(at, start) });
        if (end > start) segments.push({ text: text.slice(start, end), format: span.format });

        at = Math.max(at, end);
    }

    if (at < text.length) segments.push({ text: text.slice(at) });

    return segments;
}

// 2026-12-03: the runs for a block with formatted parts, with [[Name]]
// written as Name (the same as plainText). The brackets and the spaces
// trimmed off the name are removed character by character, so every
// remaining character keeps its own format.
function textRuns(text: string, spans: FormatSpan[], style: DocStyle): DocRun[] {
    const keep = new Array<boolean>(text.length).fill(true);

    for (const match of text.matchAll(/\[\[([^[\]\n]+)\]\]/g)) {
        const at = match.index ?? 0;
        const name = match[1];
        const lead = name.length - name.trimStart().length;
        const trail = name.length - name.trimEnd().length;
        const nameEnd = at + 2 + name.length;

        for (let i = at; i < at + 2 + lead; i++) keep[i] = false;
        for (let i = nameEnd - trail; i < nameEnd + 2; i++) keep[i] = false;
    }

    let offset = 0;

    return textSegments(text, spans).flatMap(segment => {
        const kept = [...segment.text]
            .filter((_, index) => keep[offset + index]).join("");
        offset += segment.text.length;

        return kept
            ? [{ text: kept, style: resolveStyle(style, segment.format) }]
            : [];
    });
}

// 2026-12-03: runs only when the block has formatted parts, so
// unformatted blocks are exactly as before.
function withRuns(block: Block, text: string, style: DocStyle) {
    return block.spans?.length
        ? { style, runs: textRuns(text, block.spans, style) }
        : { style };
}


// 2026-12-25 (Shaq): list lines with the empty ones at the start and end
// dropped. Empty lines in between stay, as gaps with no dot.
function trimEmptyEnds<T extends { text: string }>(lines: T[]): T[]
{
    let a = 0, b = lines.length;
    while (a < b && lines[a].text.trim() === "") a++;
    while (b > a && lines[b - 1].text.trim() === "") b--;
    return lines.slice(a, b);
}

function toItem(block: Block, tasks: Task[]): DocItem | null {
    const text = (value: unknown) => plainText(String(value ?? ""));

    switch (block.type) {
        // 2026-12-03: withRuns adds the formatted parts, if any.
        case "heading":
            return { kind: "heading", blockId: block.id, text: text(block.content),
                ...withRuns(block, String(block.content ?? ""),
                    resolveStyle(BLOCK_DEFAULTS.heading, block.format)) };

        // 2026-12-19 (Shaq): a comment prints with who wrote it.
        case "comment": {
            const words = `${block.by?.name ?? "Someone"}: ${plainText(String(block.content ?? ""))}`;
            return block.content ? { kind: "paragraph", blockId: block.id, text: words, style: resolveStyle(BLOCK_DEFAULTS.text, block.format) } : null;
        }

        case "empty":
        case "text":
            return block.content
                ? { kind: "paragraph", blockId: block.id, text: text(block.content),
                    ...withRuns(block, String(block.content),
                        resolveStyle(BLOCK_DEFAULTS.text, block.format)) }
                : { kind: "space", blockId: block.id };

        // 2026-12-04: each line / item with its formatted parts, if any.
        case "list": {
            const style = resolveStyle(BLOCK_DEFAULTS.list, block.format);
            return { kind: "list", blockId: block.id,
                // 2026-12-25 (Shaq): an empty line between lines is kept as a
                // gap (drawn with no dot); empty lines at the ends are dropped.
                items: trimEmptyEnds(splitLinesWithSpans(String(block.content ?? ""), block.spans))
                    .map(line => ({
                        text: text(line.text),
                        ...(line.spans?.length ? { runs: textRuns(line.text, line.spans, style) } : {}),
                    })),
                style };
        }

        case "checklist": {
            const style = resolveStyle(BLOCK_DEFAULTS.checklist, block.format);
            return { kind: "checklist", blockId: block.id,
                items: (block.content ?? [])
                    .filter(item => item.text.trim() !== "")
                    .map(item => ({
                        text: text(item.text),
                        checked: item.checked,
                        ...(item.spans?.length ? { runs: textRuns(item.text, item.spans, style) } : {}),
                    })),
                style };
        }

        case "divider":
            return { kind: "divider", blockId: block.id };

        case "task": {
            const task = tasks.find(item => item.id === block.content.taskId);

            // Blank checklist rows are left out, as in checklist blocks.
            if (!task) return null;

            const checklist = task.checklist.filter(item => item.text.trim() !== "");
            // 2026-12-04: the rows' formatted parts (task cards' rich items).
            const style = resolveStyle(BLOCK_DEFAULTS.checklist, undefined);
            const checklistRuns = checklist.map(item =>
                item.spans?.length ? textRuns(item.text, item.spans, style) : undefined);

            return { kind: "task", blockId: block.id,
                task: { ...task, checklist },
                ...(checklistRuns.some(Boolean) ? { checklistRuns } : {}) };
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

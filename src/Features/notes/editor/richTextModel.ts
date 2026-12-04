// ======================================================
// richTextModel.ts             (added 2026-12-04)
// ------------------------------------------------------
// Converts between how a block is saved (its text plus its
// formatted parts, FormatSpan) and the rich-text editor's
// document (RichText.tsx). Saved notes keep exactly the
// same format, so nothing else reads anything new, and old
// notes open as they are.
//
// Each piece of text carries one "format" mark holding
// that part's format (font, size, bold, italic, underline),
// the same fields a FormatSpan has. A line break in the
// text is a hard break in one paragraph, or, for lists
// ("lines"), the start of the next paragraph (one per
// list line, each with its bullet).
// ======================================================

import type { JSONContent } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { BlockFormat, FormatSpan } from "../types";

export const FORMAT_MARK = "format";

// Only the fields that are set (the mark's attributes are all
// optional; null means not set).
export function cleanFormat(attrs: Record<string, unknown> | undefined): BlockFormat {
    const format: BlockFormat = {};
    if (!attrs) return format;

    if (typeof attrs.font === "string") format.font = attrs.font;
    if (typeof attrs.size === "number") format.size = attrs.size;
    if (typeof attrs.bold === "boolean") format.bold = attrs.bold;
    if (typeof attrs.italic === "boolean") format.italic = attrs.italic;
    if (typeof attrs.underline === "boolean") format.underline = attrs.underline;

    return format;
}

// Saved text + spans -> the editor's document. With `lines`, each line
// of the text is its own paragraph (lists).
export function toDocument(
    text: string,
    spans: FormatSpan[] | undefined,
    lines = false,
): JSONContent {
    const paragraphs: JSONContent[][] = [[]];
    const sorted = [...(spans ?? [])].sort((a, b) => a.start - b.start);

    // Cut the text where formatted parts start and end.
    const points = [...new Set([
        0, text.length,
        ...sorted.flatMap((span) => [span.start, span.end]),
    ])]
        .filter((point) => point >= 0 && point <= text.length)
        .sort((a, b) => a - b);

    for (let i = 0; i < points.length - 1; i++) {
        const piece = text.slice(points[i], points[i + 1]);
        const span = sorted.find((item) => item.start <= points[i] && points[i] < item.end);
        const marks = span && Object.keys(span.format).length > 0
            ? [{ type: FORMAT_MARK, attrs: { ...span.format } }]
            : undefined;

        piece.split("\n").forEach((line, index) => {
            if (index > 0) {
                if (lines) paragraphs.push([]);
                else paragraphs[paragraphs.length - 1].push({ type: "hardBreak" });
            }
            if (line) {
                paragraphs[paragraphs.length - 1].push({ type: "text", text: line, ...(marks ? { marks } : {}) });
            }
        });
    }

    return {
        type: "doc",
        content: paragraphs.map((content) => ({
            type: "paragraph",
            ...(content.length > 0 ? { content } : {}),
        })),
    };
}

const sameFormat = (a: BlockFormat, b: BlockFormat) =>
    JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

// The editor's document -> text + spans, in the saved format. Spans
// next to each other with the same format are joined; none -> undefined.
export function fromDocument(doc: ProseMirrorNode): { text: string; spans: FormatSpan[] | undefined } {
    let text = "";
    const spans: FormatSpan[] = [];

    doc.forEach((paragraph, _offset, index) => {
        if (index > 0) text += "\n";

        paragraph.forEach((node) => {
            if (node.type.name === "hardBreak") {
                text += "\n";
                return;
            }

            if (!node.isText || !node.text) return;

            const mark = node.marks.find((item) => item.type.name === FORMAT_MARK);
            const format = cleanFormat(mark?.attrs);
            const start = text.length;
            text += node.text;

            if (Object.keys(format).length === 0) return;

            const last = spans[spans.length - 1];
            if (last && last.end === start && sameFormat(last.format, format)) last.end = text.length;
            else spans.push({ start, end: text.length, format });
        });
    });

    return { text, spans: spans.length > 0 ? spans : undefined };
}

export function sameSpans(a: FormatSpan[] | undefined, b: FormatSpan[] | undefined): boolean {
    return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}

// A position in the text -> a position in the document. Characters and
// hard breaks take one position each; between paragraphs there are two
// (one paragraph's end, the next one's start) for the one "\n".
export function textToPosition(doc: ProseMirrorNode, offset: number): number {
    let counted = 0;
    let result = -1;

    doc.forEach((paragraph, paragraphOffset, index) => {
        if (result >= 0) return;
        if (index > 0) counted += 1;

        let position = paragraphOffset + 1;

        paragraph.forEach((node) => {
            if (result >= 0) return;
            const length = node.isText ? node.text?.length ?? 0 : 1;

            if (offset <= counted + length) {
                result = position + (offset - counted);
                return;
            }

            counted += length;
            position += node.nodeSize;
        });

        if (result < 0 && offset <= counted) result = position;
    });

    return result >= 0 ? result : doc.content.size - 1;
}

// A position in the document -> a position in the text.
export function positionToText(doc: ProseMirrorNode, position: number): number {
    return doc.textBetween(0, Math.max(0, Math.min(position, doc.content.size)), "\n", "\n").length;
}

// ── Spans by range (2026-12-04) ──────────────────────────────────────────
// For changing a block's type (list lines <-> checklist items <-> text)
// and for the preview / PDF of list lines.

// The spans inside [start, end), moved so the range starts at 0.
export function spansInRange(
    spans: FormatSpan[] | undefined,
    start: number,
    end: number,
): FormatSpan[] | undefined {
    const result = (spans ?? [])
        .map((span) => ({
            start: Math.max(span.start, start) - start,
            end: Math.min(span.end, end) - start,
            format: { ...span.format },
        }))
        .filter((span) => span.end > span.start);

    return result.length > 0 ? result : undefined;
}

// Pieces of text with their own spans, joined with "\n" into one text
// with one set of spans (checklist items -> text or list).
export function joinWithSpans(
    pieces: { text: string; spans?: FormatSpan[] }[],
): { text: string; spans: FormatSpan[] | undefined } {
    let text = "";
    const spans: FormatSpan[] = [];

    pieces.forEach((piece, index) => {
        if (index > 0) text += "\n";
        const offset = text.length;
        text += piece.text;
        for (const span of piece.spans ?? []) {
            spans.push({ start: span.start + offset, end: span.end + offset, format: { ...span.format } });
        }
    });

    return { text, spans: spans.length > 0 ? spans : undefined };
}

// One text with its spans, cut into lines, each with its own spans
// (text or list -> checklist items, list lines in the preview / PDF).
export function splitLinesWithSpans(
    text: string,
    spans: FormatSpan[] | undefined,
): { text: string; spans?: FormatSpan[] }[] {
    let start = 0;

    return text.split("\n").map((line) => {
        const piece = { text: line, spans: spansInRange(spans, start, start + line.length) };
        start += line.length + 1;
        return piece;
    });
}

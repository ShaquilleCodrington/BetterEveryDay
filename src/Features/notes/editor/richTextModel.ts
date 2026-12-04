// ======================================================
// richTextModel.ts             (added 2026-12-04, trial)
// ------------------------------------------------------
// Converts between how a block is saved (its text plus its
// formatted parts, FormatSpan) and the rich-text editor's
// document (RichText.tsx). Saved notes keep exactly the
// same format, so nothing else reads anything new, and old
// notes open as they are.
//
// The editor's document is one paragraph. Each piece of
// text carries one "format" mark holding that part's
// format (font, size, bold, italic, underline), the same
// fields a FormatSpan has. A line break in the text is a
// hard break in the paragraph. So a position in the text
// is the same position in the paragraph (plus 1, for the
// paragraph's start).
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

// Saved text + spans -> the editor's document.
export function toDocument(text: string, spans: FormatSpan[] | undefined): JSONContent {
    const content: JSONContent[] = [];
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
            if (index > 0) content.push({ type: "hardBreak" });
            if (line) content.push({ type: "text", text: line, ...(marks ? { marks } : {}) });
        });
    }

    return {
        type: "doc",
        content: [{ type: "paragraph", ...(content.length > 0 ? { content } : {}) }],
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

// A position in the text <-> a position in the one-paragraph document.
export const textToPosition = (offset: number) => offset + 1;
export const positionToText = (position: number) => Math.max(0, position - 1);

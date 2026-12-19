// ======================================================
// blockFormat.ts                (added 2026-11-30)
// ------------------------------------------------------
// Rules for right-click block formatting, shared by the
// format menu (FormatMenu.tsx) and the editor (BlockList).
//
// 2026-12-03: also the rules for formatting part of a
// block (spans): highlight text, right-click, and only
// that part changes. With nothing highlighted the whole
// block changes, as before.
// ======================================================

import type { CSSProperties, RefObject } from "react";
// 2026-12-03: for useFormattedView.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { BlockFormat, BlockType, FormatSpan } from "../types";
import { BLOCK_DEFAULTS, type DocStyle } from "../../document/documentModel";
import { findFont } from "../../document/documentFonts";

// Block types that can be formatted. Text typed into a new
// block is saved as "empty", so it formats like text.
export const FORMATTABLE: BlockType[] = ["text", "empty", "heading", "list", "checklist", "comment"];

export function defaultsFor(type: BlockType): DocStyle {
    return type === "heading" ? BLOCK_DEFAULTS.heading
        : type === "list" ? BLOCK_DEFAULTS.list
        : type === "checklist" ? BLOCK_DEFAULTS.checklist
        : BLOCK_DEFAULTS.text;
}

// The format with one field changed. A field equal to the default
// is left out, and an empty format becomes undefined.
export function withField<K extends keyof DocStyle>(
    format: BlockFormat | undefined,
    defaults: DocStyle,
    key: K,
    value: DocStyle[K] | undefined,
): BlockFormat | undefined {
    const next: BlockFormat = { ...format };

    if (value === undefined || value === defaults[key]) delete next[key];
    else (next as Record<string, unknown>)[key] = value;

    return Object.keys(next).length > 0 ? next : undefined;
}

// 2026-12-03: block types whose text can be formatted in parts. Their
// content is one piece of text. Lists and checklists format as a
// whole block only.
// 2026-12-04: lists too (their lines are one piece of text), and
// checklists, whose items each keep their own parts (item.spans).
export const SPAN_TYPES: BlockType[] = ["text", "empty", "heading", "list", "checklist", "comment"];

type FormatKey = keyof BlockFormat;

const sameFormat = (a: BlockFormat, b: BlockFormat) =>
    JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

// Spans in order, with neighbours that look the same joined and
// empty ones dropped. undefined when nothing is left, so a block
// without formatted parts has no spans field at all.
function tidy(spans: FormatSpan[]): FormatSpan[] | undefined {
    const result: FormatSpan[] = [];

    for (const span of [...spans].sort((a, b) => a.start - b.start)) {
        if (span.end <= span.start || Object.keys(span.format).length === 0) continue;

        const last = result[result.length - 1];

        if (last && last.end === span.start && sameFormat(last.format, span.format)) {
            last.end = span.end;
        } else {
            result.push({ ...span, format: { ...span.format } });
        }
    }

    return result.length > 0 ? result : undefined;
}

// The highlighted text's own format: the format of its first
// character. The menu shows this over the block's format.
export function formatAt(spans: FormatSpan[] | undefined, index: number): BlockFormat | undefined {
    return spans?.find(span => span.start <= index && index < span.end)?.format;
}

// Rebuilds the spans with `change` applied to every piece of text
// between start and end. Spans are cut at start and end, so text
// outside the highlight keeps its format.
function changeRange(
    spans: FormatSpan[] | undefined,
    start: number,
    end: number,
    change: (format: BlockFormat) => BlockFormat,
): FormatSpan[] | undefined {
    const current = spans ?? [];
    const points = [...new Set([
        start, end, ...current.flatMap(span => [span.start, span.end]),
    ])].sort((a, b) => a - b);

    const pieces: FormatSpan[] = [];

    for (let i = 0; i < points.length - 1; i++) {
        const [from, to] = [points[i], points[i + 1]];
        const format = { ...formatAt(current, from) };
        const inside = from >= start && to <= end;

        pieces.push({ start: from, end: to, format: inside ? change(format) : format });
    }

    return tidy(pieces);
}

// One field set (or removed, with undefined) on the highlighted text.
// A value equal to the block's own is removed, so the text just
// follows the block again.
export function setSpanField<K extends FormatKey>(
    spans: FormatSpan[] | undefined,
    start: number,
    end: number,
    key: K,
    value: BlockFormat[K] | undefined,
): FormatSpan[] | undefined {
    return changeRange(spans, start, end, format => {
        const next = { ...format };
        if (value === undefined) delete next[key];
        else next[key] = value;
        return next;
    });
}

// Reset on highlighted text: it goes back to the block's format.
export function clearSpans(
    spans: FormatSpan[] | undefined,
    start: number,
    end: number,
): FormatSpan[] | undefined {
    return changeRange(spans, start, end, () => ({}));
}

// A whole-block change also applies to every formatted part, the way
// formatting a whole paragraph does in Word: the changed fields are
// taken off the spans so the whole block shows the new value.
export function dropSpanFields(
    spans: FormatSpan[] | undefined,
    keys: FormatKey[],
): FormatSpan[] | undefined {
    if (!spans || keys.length === 0) return spans;

    return tidy(spans.map(span => {
        const format = { ...span.format };
        for (const key of keys) delete format[key];
        return { ...span, format };
    }));
}

// Moves the spans to follow an edit of the text. The edited part is
// found by comparing the old and new text from both ends. Text typed
// at the end of a formatted part continues it (as in Word); text typed
// right before one does not. Deleted text takes its format with it.
export function shiftSpans(
    spans: FormatSpan[] | undefined,
    oldText: string,
    newText: string,
): FormatSpan[] | undefined {
    if (!spans || oldText === newText) return spans;

    const most = Math.min(oldText.length, newText.length);
    let prefix = 0;
    while (prefix < most && oldText[prefix] === newText[prefix]) prefix++;

    let suffix = 0;
    while (
        suffix < most - prefix &&
        oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
    ) suffix++;

    const oldEnd = oldText.length - suffix;
    const newEnd = newText.length - suffix;
    const delta = newText.length - oldText.length;

    // Before the edit: unchanged. After it: moved by the change in
    // length. Inside deleted text: to the end of the new text. Typing
    // at a span's end counts as "after", so the span grows with it.
    const move = (at: number) =>
        at < prefix ? at : at >= oldEnd ? at + delta : newEnd;

    return tidy(spans.map(span => ({
        ...span,
        start: move(span.start),
        end: move(span.end),
    })));
}

// 2026-12-03: for a text, empty or heading block: whether to show its
// formatted view (FormattedText) or its text box. The formatted view
// shows while you aren't typing in a block that has formatted parts;
// a block without them always shows its text box, exactly as before.
// Clicking the view (startTyping) brings the text box back with the
// cursor where you clicked; leaving the text box shows the view again.
export function useFormattedView(
    spans: FormatSpan[] | undefined,
    text: string,
    textBox: RefObject<HTMLTextAreaElement | null>,
    // The block's `focused` prop: the editor moving the cursor here.
    focused: boolean | undefined,
    // The block's own auto-resize.
    resize: () => void,
) {
    const [typing, setTyping] = useState(false);
    const caret = useRef<number | null>(null);

    // The editor moving the cursor here means typing here.
    useEffect(() => {
        if (focused) setTyping(true);
    }, [focused]);

    // Once the text box is back: size it, and put the cursor in it.
    useLayoutEffect(() => {
        const box = textBox.current;
        if (!typing || !box) return;

        resize();

        if (document.activeElement !== box) {
            const at = caret.current ?? text.length;
            box.focus();
            box.setSelectionRange(at, at);
        }

        caret.current = null;
    }, [typing]);

    return {
        showFormatted: !typing && !!spans?.length && text !== "",
        startTyping: (at: number) => {
            caret.current = at;
            setTyping(true);
        },
        // Spread onto the text box.
        textBoxProps: {
            onFocus: () => setTyping(true),
            onBlur: () => setTyping(false),
        },
    };
}

// The block's format as attributes the editor's CSS reads
// (Css/notebook-journey.css, "Formatted blocks in the editor"). Only fields that are set are written.
export function formatAttributes(format?: BlockFormat) {
    if (!format) return {};

    return {
        ...(format.font ? { "data-format-font": "" } : {}),
        ...(format.size ? { "data-format-size": "" } : {}),
        ...(format.bold !== undefined ? { "data-format-bold": String(format.bold) } : {}),
        ...(format.italic !== undefined ? { "data-format-italic": String(format.italic) } : {}),
        ...(format.underline !== undefined ? { "data-format-underline": String(format.underline) } : {}),
        style: {
            ...(format.font ? { "--format-font": findFont(format.font).css } : {}),
            ...(format.size ? { "--format-size": `${format.size}pt` } : {}),
        } as CSSProperties,
    };
}

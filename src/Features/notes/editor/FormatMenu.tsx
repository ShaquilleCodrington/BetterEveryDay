// ======================================================
// FormatMenu.tsx                (added 2026-11-30)
// ------------------------------------------------------
// The right-click formatting menu for a block: font,
// size, bold, italic and underline. Changes apply right
// away to the whole block.
//
// A block starts with no format. A field is stored only
// while it differs from that block type's default (see
// BLOCK_DEFAULTS in documentModel.ts), so "Default" and
// Reset remove it again.
//
// Shift + right-click still opens the browser's own menu
// (spelling, copy and paste).
//
// 2026-11-30: a compact bubble like Word's mini toolbar.
// Right-click anywhere on a block opens it there; a click
// elsewhere closes it, and right-clicking another block
// moves it to that block.
//
// 2026-12-03: highlight part of a block's text first, and
// the menu changes only that part (`selection`). With
// nothing highlighted it changes the whole block, as
// before. FormattedText (below) draws a block's text with
// its formatted parts, for text, empty and heading blocks.
// ======================================================

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bold, Italic, Underline } from "lucide-react";
import { createPortal } from "react-dom";

// 2026-12-03: React's keyboard event, named so it doesn't hide the
// browser's KeyboardEvent used by the menu's Escape handler.
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from "react";
import type { BlockFormat, BlockType, FormatSpan } from "../types";
// 2026-12-03: textSegments cuts text at its formatted parts.
import { resolveStyle, textSegments, type DocStyle } from "../../document/documentModel";
import { DOCUMENT_FONTS, FONT_SIZES, findFont } from "../../document/documentFonts";
import { defaultsFor, withField } from "../utils/blockFormat";
// 2026-11-30: this menu's styles, and how formatted blocks look in the editor.

export default function FormatMenu({ x, y, blockType, format, onChange, onClose, selection }: {
    x: number;
    y: number;
    blockType: BlockType;
    format?: BlockFormat;
    onChange: (format: BlockFormat | undefined) => void;
    onClose: () => void;
    // 2026-12-03: set when text was highlighted. The menu then shows
    // and changes only that text. format = the highlighted text's own
    // format (over the block's). undefined value = follow the block.
    selection?: {
        format?: BlockFormat;
        onField: <K extends keyof DocStyle>(key: K, value: DocStyle[K] | undefined) => void;
        onReset: () => void;
    };
}) {
    const menu = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState({ left: x, top: y });

    const defaults = defaultsFor(blockType);
    // 2026-12-03: the block's look, then the highlighted text's on top.
    const blockStyle = resolveStyle(defaults, format);
    const style = selection ? resolveStyle(blockStyle, selection.format) : blockStyle;

    // Kept inside the window.
    useLayoutEffect(() => {
        const rect = menu.current?.getBoundingClientRect();
        if (!rect) return;

        setPosition({
            left: Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)),
            top: Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)),
        });
    }, [x, y]);

    // Closes on Escape, a click outside, or the window changing.
    useEffect(() => {
        const outside = (event: PointerEvent) => {
            if (!menu.current?.contains(event.target as Node)) onClose();
        };
        const key = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };

        document.addEventListener("pointerdown", outside, true);
        document.addEventListener("keydown", key);
        window.addEventListener("resize", onClose);

        return () => {
            document.removeEventListener("pointerdown", outside, true);
            document.removeEventListener("keydown", key);
            window.removeEventListener("resize", onClose);
        };
    }, [onClose]);

    // 2026-12-03: with highlighted text, a value that matches the block
    // is stored as "follow the block" (undefined).
    const set = <K extends keyof DocStyle>(key: K, value: DocStyle[K] | undefined) =>
        selection
            ? selection.onField(key, value === blockStyle[key] ? undefined : value)
            : onChange(withField(format, defaults, key, value));

    const toggles = [
        { key: "bold", label: "Bold", Icon: Bold },
        { key: "italic", label: "Italic", Icon: Italic },
        { key: "underline", label: "Underline", Icon: Underline },
    ] as const;

    // 2026-11-30: a compact bubble like Word's mini toolbar. The
    // lists show the block's current font and size; picking its
    // default removes that field again (withField).
    const currentFont = findFont(style.font);

    // 2026-12-22 (Shaq): drawn over the whole window, so text further down
    // the page can never cover it.
    return createPortal((
        <div
            ref={menu}
            className="format-menu"
            // A click here is a block click, not the empty canvas.
            data-block
            role="dialog"
            aria-label={selection ? "Format highlighted text" : "Format block"}
            style={{ left: position.left, top: position.top }}
            onContextMenu={event => event.preventDefault()}
        >
            <div className="format-menu-row">
                <select
                    className="format-menu-font"
                    aria-label="Font"
                    title="Font"
                    value={currentFont.id}
                    style={{ fontFamily: currentFont.css }}
                    onChange={event => set("font", event.target.value)}
                >
                    {DOCUMENT_FONTS.map(font => (
                        <option key={font.id} value={font.id} style={{ fontFamily: font.css }}>
                            {font.label}
                        </option>
                    ))}
                </select>

                <select
                    className="format-menu-size"
                    aria-label="Font size"
                    title="Font size (pt)"
                    value={style.size}
                    onChange={event => set("size", Number(event.target.value))}
                >
                    {FONT_SIZES.map(size => (
                        <option key={size} value={size}>{size}</option>
                    ))}
                </select>
            </div>

            <div className="format-menu-row" role="group" aria-label="Style">
                {toggles.map(({ key, label, Icon }) => (
                    <button
                        key={key}
                        type="button"
                        className={`format-menu-toggle${style[key] ? " format-menu-toggle--on" : ""}`}
                        aria-label={label}
                        title={label}
                        aria-pressed={style[key]}
                        onClick={() => set(key, !style[key])}
                    >
                        <Icon size={15} aria-hidden="true" />
                    </button>
                ))}

                {/* 2026-12-03: with highlighted text, Reset returns it to
                    the block's format. */}
                <button
                    type="button"
                    className="format-menu-reset"
                    title={selection
                        ? "Back to the block's formatting"
                        : "Back to this block's default formatting"}
                    disabled={selection ? !selection.format : !format}
                    onClick={() => (selection ? selection.onReset() : onChange(undefined))}
                >
                    Reset
                </button>
            </div>

            {/* 2026-12-03: says what the menu is changing. */}
            <p className="format-menu-hint">
                {selection ? "Highlighted text" : "Whole block"} · Shift + right-click: browser menu
            </p>
        </div>
    ), document.body);
}

/* ---------- 2026-12-03: formatted parts of a block's text ---------- */

// The CSS for a formatted part. Only the fields it sets are written;
// everything else comes from the block (Css/notebook-journey.css).
export function spanStyle(format: BlockFormat): CSSProperties {
    return {
        ...(format.font ? { fontFamily: findFont(format.font).css } : {}),
        ...(format.size ? { fontSize: `${format.size}pt` } : {}),
        ...(format.bold !== undefined ? { fontWeight: format.bold ? 700 : 400 } : {}),
        ...(format.italic !== undefined ? { fontStyle: format.italic ? "italic" : "normal" } : {}),
        ...(format.underline !== undefined
            ? { textDecoration: format.underline ? "underline" : "none" } : {}),
    };
}

// Where a point in the formatted view falls in the block's text.
function offsetIn(view: HTMLElement, node: Node, offset: number): number {
    const range = document.createRange();
    range.selectNodeContents(view);
    range.setEnd(node, offset);
    return range.toString().length;
}

// The highlighted part of a formatted view, as positions in the
// block's text, or null when nothing in it is highlighted.
export function highlightedRange(view: Element | null): { start: number; end: number } | null {
    const selection = window.getSelection();

    if (!(view instanceof HTMLElement) || !selection ||
        selection.isCollapsed || selection.rangeCount === 0) return null;

    const range = selection.getRangeAt(0);

    if (!view.contains(range.startContainer) || !view.contains(range.endContainer)) return null;

    const start = offsetIn(view, range.startContainer, range.startOffset);
    const end = offsetIn(view, range.endContainer, range.endOffset);

    return end > start ? { start, end } : null;
}

// A block's text drawn with its formatted parts. Shown in place of the
// block's text box while you aren't typing in it, because a text box
// can only show one format. It has the text box's class, so it looks
// and sizes the same.
//
// Click to type: the text box comes back with the cursor where you
// clicked. Highlighting text here doesn't start typing, so you can
// highlight and right-click to format more.
export function FormattedText({ text, spans, className, onEdit }: {
    text: string;
    spans: FormatSpan[];
    // The text box's class (e.g. "block-input").
    className: string;
    // Called with the cursor position to type at.
    onEdit: (caret: number) => void;
}) {
    function edit(view: HTMLElement) {
        const selection = window.getSelection();

        // Highlighting to format: stay in this view.
        if (selection && !selection.isCollapsed) return;

        const caret = selection?.anchorNode && view.contains(selection.anchorNode)
            ? offsetIn(view, selection.anchorNode, selection.anchorOffset)
            : text.length;

        onEdit(caret);
    }

    function key(event: ReactKeyboardEvent<HTMLDivElement>) {
        if (event.key === "Enter") {
            event.preventDefault();
            onEdit(text.length);
        }
    }

    return (
        <div
            className={`${className} formatted-text`}
            role="textbox"
            aria-multiline="true"
            tabIndex={0}
            onClick={event => edit(event.currentTarget)}
            onKeyDown={key}
        >
            {textSegments(text, spans).map((segment, index) =>
                segment.format
                    ? <span key={index} style={spanStyle(segment.format)}>{segment.text}</span>
                    : segment.text)}
        </div>
    );
}

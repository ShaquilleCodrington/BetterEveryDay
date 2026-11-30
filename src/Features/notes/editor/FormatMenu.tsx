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
// ======================================================

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bold, Italic, Underline } from "lucide-react";

import type { BlockFormat, BlockType } from "../types";
import { resolveStyle, type DocStyle } from "../../document/documentModel";
import { DOCUMENT_FONTS, FONT_SIZES, findFont } from "../../document/documentFonts";
import { defaultsFor, withField } from "../utils/blockFormat";
// 2026-11-30: this menu's styles, and how formatted blocks look in the editor.
import "../../../Css/FormatMenu.css";

export default function FormatMenu({ x, y, blockType, format, onChange, onClose }: {
    x: number;
    y: number;
    blockType: BlockType;
    format?: BlockFormat;
    onChange: (format: BlockFormat | undefined) => void;
    onClose: () => void;
}) {
    const menu = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState({ left: x, top: y });

    const defaults = defaultsFor(blockType);
    const style = resolveStyle(defaults, format);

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

    const set = <K extends keyof DocStyle>(key: K, value: DocStyle[K] | undefined) =>
        onChange(withField(format, defaults, key, value));

    const toggles = [
        { key: "bold", label: "Bold", Icon: Bold },
        { key: "italic", label: "Italic", Icon: Italic },
        { key: "underline", label: "Underline", Icon: Underline },
    ] as const;

    // 2026-11-30: a compact bubble like Word's mini toolbar. The
    // lists show the block's current font and size; picking its
    // default removes that field again (withField).
    const currentFont = findFont(style.font);

    return (
        <div
            ref={menu}
            className="format-menu"
            // A click here is a block click, not the empty canvas.
            data-block
            role="dialog"
            aria-label="Format block"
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

                <button
                    type="button"
                    className="format-menu-reset"
                    title="Back to this block's default formatting"
                    disabled={!format}
                    onClick={() => onChange(undefined)}
                >
                    Reset
                </button>
            </div>

            <p className="format-menu-hint">Shift + right-click: browser menu</p>
        </div>
    );
}

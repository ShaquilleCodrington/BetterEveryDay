// ======================================================
// blockFormat.ts                (added 2026-11-30)
// ------------------------------------------------------
// Rules for right-click block formatting, shared by the
// format menu (FormatMenu.tsx) and the editor (BlockList).
// ======================================================

import type { CSSProperties } from "react";

import type { BlockFormat, BlockType } from "../types";
import { BLOCK_DEFAULTS, type DocStyle } from "../../document/documentModel";
import { findFont } from "../../document/documentFonts";

// Block types that can be formatted. Text typed into a new
// block is saved as "empty", so it formats like text.
export const FORMATTABLE: BlockType[] = ["text", "empty", "heading", "list", "checklist"];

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

// The block's format as attributes the editor's CSS reads
// (Css/FormatMenu.css, "Formatted blocks in the editor"). Only fields that are set are written.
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

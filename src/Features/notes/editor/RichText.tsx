// ======================================================
// RichText.tsx                 (added 2026-12-04)
// ------------------------------------------------------
// The rich-text editor (TipTap) used by every writing
// block: text, empty, heading, list and checklist items.
// Formatting shows while you type, and formatting a
// highlighted part works on what you see.
//
// It is only a view of the block's saved text and spans
// (richTextModel.ts):
// - typing sends the new text up (onChange), as the text
//   box did; the editor's spans follow the same rules the
//   app already uses for typing (shiftSpans);
// - formatting (the right-click menu, Ctrl/Cmd + B, I, U)
//   changes the block's spans, and the editor redraws
//   from them, keeping your cursor where it was.
//
// Keys kept from the text box: Enter is a new line (a new
// list line in lists; checklists split the item), Shift +
// Enter makes a new block, Backspace in an empty block
// deletes it, and "/" opens the block menu.
// ======================================================

import { useEffect, useRef } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Extension, Mark, mergeAttributes } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import HardBreak from "@tiptap/extension-hard-break";
import { UndoRedo } from "@tiptap/extensions";
import { TextSelection } from "@tiptap/pm/state";
import { Fragment, Slice } from "@tiptap/pm/model";

import type { BlockFormat, FormatSpan } from "../types";
import { findFont } from "../../document/documentFonts";
import { formatAt, setSpanField } from "../utils/blockFormat";
import {
    FORMAT_MARK, cleanFormat, fromDocument, positionToText, sameSpans,
    textToPosition, toDocument,
} from "./richTextModel";
import "../../../Css/RichText.css";

// The editor of each rich-text box, so the right-click menu can read
// what's highlighted (BlockList's highlightOf).
const editors = new WeakMap<Element, Editor>();

// The highlighted text in a block's editor, as positions in its text.
// A checklist has an editor per item; the one with the highlight is
// used, and its item is returned too.
export function getRichTextSelection(
    blockElement: Element,
): { start: number; end: number; itemId?: string } | undefined {
    // Only the editor you're in counts: another item can still hold an
    // old highlight after you've moved on. With none focused, the first
    // one with a highlight.
    const all = [...blockElement.querySelectorAll(".rich-text")]
        .map((element) => ({ element, editor: editors.get(element) }))
        .filter((entry): entry is { element: Element; editor: Editor } => !!entry.editor);
    const focused = all.filter((entry) => entry.editor.isFocused);
    const withSelection = (focused.length > 0 ? focused : all)
        .filter((entry) => entry.editor.state.selection.to > entry.editor.state.selection.from);

    for (const { element, editor } of withSelection) {
        const { from, to } = editor.state.selection;

        const itemId = element.getAttribute("data-item-id") ?? undefined;
        return {
            start: positionToText(editor.state.doc, from),
            end: positionToText(editor.state.doc, to),
            ...(itemId ? { itemId } : {}),
        };
    }

    return undefined;
}

// A formatted part: the same fields as a FormatSpan's format.
const FormatMark = Mark.create({
    name: FORMAT_MARK,

    addAttributes() {
        const attribute = (name: string) => ({
            default: null,
            parseHTML: (element: HTMLElement) => {
                const value = element.getAttribute(`data-${name}`);
                if (value === null) return null;
                if (name === "size") return Number(value);
                if (name === "font") return value;
                return value === "true";
            },
            renderHTML: () => ({}),
        });

        return {
            font: attribute("font"),
            size: attribute("size"),
            bold: attribute("bold"),
            italic: attribute("italic"),
            underline: attribute("underline"),
        };
    },

    parseHTML() {
        return [{ tag: "span[data-format]" }];
    },

    // Drawn the same way as the formatted view (FormatMenu's spanStyle).
    renderHTML({ mark, HTMLAttributes }) {
        const format = cleanFormat(mark.attrs);
        const style = [
            format.font ? `font-family: ${findFont(format.font).css}` : "",
            format.size ? `font-size: ${format.size}pt` : "",
            format.bold !== undefined ? `font-weight: ${format.bold ? 700 : 400}` : "",
            format.italic !== undefined ? `font-style: ${format.italic ? "italic" : "normal"}` : "",
            format.underline !== undefined ? `text-decoration: ${format.underline ? "underline" : "none"}` : "",
        ].filter(Boolean).join("; ");

        return ["span", mergeAttributes(HTMLAttributes, { "data-format": "", style }), 0];
    },
});

interface RichTextProps {
    text: string;
    spans: FormatSpan[] | undefined;
    // The whole block's format, for Ctrl/Cmd + B, I, U.
    blockFormat?: BlockFormat;
    placeholder: string;
    focused?: boolean;
    // Each line its own paragraph (lists, drawn with bullets).
    lines?: boolean;
    // Added to the editor's classes (e.g. headings).
    className?: string;
    // A checklist item's id (for the right-click menu).
    itemId?: string;
    onChange: (text: string) => void;
    onFormatSpans?: (spans: FormatSpan[] | undefined) => void;
    onShiftEnter?: () => void;
    onBackspaceEmpty?: () => void;
    // Replaces Enter (checklists: split the item at the cursor).
    onEnter?: (start: number, end: number) => void;
    // 2026-12-04: asked first on Enter; true means it was used (the
    // block menu picked the typed command).
    onEnterFirst?: () => boolean;
    // The editor, for moving the cursor into it from outside.
    onEditor?: (editor: Editor | null) => void;
}

export default function RichText({
    text, spans, blockFormat, placeholder, focused, lines = false, className, itemId,
    onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty, onEnter, onEnterFirst, onEditor,
}: RichTextProps) {
    // The latest props, for the editor's handlers (made once).
    const latest = useRef({ text, spans, blockFormat, onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty, onEnter, onEnterFirst });
    latest.current = { text, spans, blockFormat, onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty, onEnter, onEnterFirst };

    // Ctrl/Cmd + B, I, U on the highlighted part: flips that field,
    // through the same span rules as the right-click menu.
    function toggle(editor: Editor, key: "bold" | "italic" | "underline") {
        const { from, to } = editor.state.selection;
        const current = latest.current;
        if (to <= from || !current.onFormatSpans) return true;

        const start = positionToText(editor.state.doc, from);
        const end = positionToText(editor.state.doc, to);
        const now = formatAt(current.spans, start)?.[key] ?? current.blockFormat?.[key] ?? false;

        current.onFormatSpans(setSpanField(current.spans, start, end, key, !now));
        return true;
    }

    const Keys = Extension.create({
        name: "blockKeys",

        addKeyboardShortcuts() {
            return {
                Enter: ({ editor }) => {
                    if (latest.current.onEnterFirst?.()) return true;

                    const handler = latest.current.onEnter;
                    if (handler) {
                        const { from, to } = editor.state.selection;
                        handler(positionToText(editor.state.doc, from), positionToText(editor.state.doc, to));
                        return true;
                    }
                    return lines ? editor.commands.splitBlock() : editor.commands.setHardBreak();
                },
                "Shift-Enter": () => {
                    latest.current.onShiftEnter?.();
                    return true;
                },
                Backspace: ({ editor }) => {
                    if (fromDocument(editor.state.doc).text === "") {
                        latest.current.onBackspaceEmpty?.();
                        return true;
                    }
                    return false;
                },
                "Mod-b": ({ editor }) => toggle(editor, "bold"),
                "Mod-i": ({ editor }) => toggle(editor, "italic"),
                "Mod-u": ({ editor }) => toggle(editor, "underline"),
            };
        },
    });

    // One paragraph, or (lists) one per line.
    const Doc = Document.extend({ content: lines ? "paragraph+" : "paragraph" });

    const editor = useEditor({
        extensions: [Doc, Paragraph, Text, HardBreak, UndoRedo, FormatMark, Keys],
        content: toDocument(text, spans, lines),
        editorProps: {
            attributes: {
                class: `block-input rich-text-input${lines ? " rich-text-input--lines" : ""}${className ? ` ${className}` : ""}`,
                "data-placeholder": placeholder,
            },
            // Pasted text comes in as plain text (lines become line
            // breaks, or list lines), so the block keeps its shape.
            handlePaste: (view, event) => {
                const pasted = event.clipboardData?.getData("text/plain");
                if (pasted === undefined) return false;

                const { state } = view;
                const rows = pasted.replace(/\r\n?/g, "\n").split("\n");
                const content = lines
                    ? rows.map((row) => state.schema.nodes.paragraph.create(null, row ? state.schema.text(row) : null))
                    : [state.schema.nodes.paragraph.create(null, rows.flatMap((row, index) => [
                        ...(index > 0 ? [state.schema.nodes.hardBreak.create()] : []),
                        ...(row ? [state.schema.text(row)] : []),
                    ]))];

                // Open at both ends, so the first and last rows join the
                // paragraph the cursor is in.
                view.dispatch(state.tr.replaceSelection(new Slice(Fragment.from(content), 1, 1)).scrollIntoView());
                return true;
            },
        },
        onUpdate: ({ editor, transaction }) => {
            if (transaction.getMeta("fromProps")) return;

            const result = fromDocument(editor.state.doc);
            const current = latest.current;

            if (result.text !== current.text) current.onChange(result.text);
            // Undo/redo of formatting: the text is the same, the parts aren't.
            else if (!sameSpans(result.spans, current.spans)) current.onFormatSpans?.(result.spans);
        },
    });

    // The editor for the right-click menu, and for whoever asked for it.
    useEffect(() => {
        if (!editor) return;
        const element = editor.view.dom.closest(".rich-text") ?? editor.view.dom;
        editors.set(element, editor);
        onEditor?.(editor);
        return () => onEditor?.(null);
    }, [editor]);

    // Saved text or spans changed from outside (formatting, or the app's
    // own span rules after typing): redraw from them if they differ from
    // what's shown, keeping the cursor.
    useEffect(() => {
        if (!editor) return;

        const shown = fromDocument(editor.state.doc);
        if (shown.text === text && sameSpans(shown.spans, spans)) return;

        const doc = editor.state.doc;
        const from = Math.min(text.length, positionToText(doc, editor.state.selection.from));
        const to = Math.min(text.length, positionToText(doc, editor.state.selection.to));
        const next = editor.schema.nodeFromJSON(toDocument(text, spans, lines));

        // 2026-12-04: a formatting change (same text, new parts) is its own
        // undo step, so Ctrl/Cmd + Z undoes it and Ctrl/Cmd + Shift + Z
        // redoes it. It was left out of the undo history, so undo after
        // formatting skipped back over the typing and emptied the block.
        // Other changes from outside (new text) stay out of it.
        const tr = editor.state.tr
            .replaceWith(0, doc.content.size, next.content)
            .setMeta("fromProps", true)
            .setMeta("addToHistory", shown.text === text);

        tr.setSelection(TextSelection.create(tr.doc, textToPosition(tr.doc, from), textToPosition(tr.doc, to)));
        editor.view.dispatch(tr);
    }, [editor, text, spans]);

    // The editor moving the cursor here.
    useEffect(() => {
        if (focused && editor && !editor.isFocused) editor.commands.focus("end");
    }, [focused, editor]);

    return (
        <div
            className={`rich-text${text === "" ? " rich-text--empty" : ""}`}
            data-placeholder={placeholder}
            {...(itemId ? { "data-item-id": itemId } : {})}
        >
            <EditorContent editor={editor} />
        </div>
    );
}

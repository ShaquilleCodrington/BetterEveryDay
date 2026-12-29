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
// 2026-12-09 (Shaq): shortcuts tightened up.
// - Ctrl/Cmd + Z undoes, Ctrl/Cmd + Y, Ctrl/Cmd + Shift + Z or
//   Ctrl + Shift + C redo, and formatting (bold, size, ...) now
//   undoes too; before, only typing did.
// - Ctrl/Cmd + V pastes with bold, italic and underline kept (2026-12-10:
//   not the source's font or size, so it matches the page);
//   Ctrl/Cmd + Shift + V pastes plain text.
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
import { redo } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { Fragment, Slice } from "@tiptap/pm/model";

import type { BlockFormat, FormatSpan } from "../types";
import { findFont } from "../../document/documentFonts";
import { formatAt, setSpanField, shiftSpans } from "../utils/blockFormat";
import {
    FORMAT_MARK, cleanFormat, fromDocument, parsePastedHtml, positionToText, sameSpans,
    textToPosition, toDocument,
} from "./richTextModel";

// The editor of each rich-text box, so the right-click menu can read
// what's highlighted (BlockList's highlightOf).
const editors = new WeakMap<Element, Editor>();

// 2026-12-29 (Shaq): puts the cursor at the very end of a block's last
// rich-text box (the last checklist item, for a checklist) and returns
// its editor, for the spare line under every block (BlockList).
export function focusLastRichText(blockElement: Element): Editor | undefined {
    // Registered under its .rich-text wrapper, or its own element when
    // it has none (checklist items).
    const found = [...blockElement.querySelectorAll(".rich-text, .rich-text-input")]
        .map((element) => editors.get(element))
        .filter((editor): editor is Editor => !!editor);
    const editor = found[found.length - 1];
    if (!editor || editor.isDestroyed) return undefined;
    editor.commands.focus("end");
    return editor;
}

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

        // 2026-12-09: the fields as data-* too, so copying from one block
        // and pasting into another keeps them exactly.
        const data: Record<string, string> = {};
        for (const [key, value] of Object.entries(format)) data[`data-${key}`] = String(value);

        return ["span", mergeAttributes(HTMLAttributes, { "data-format": "", ...data, style }), 0];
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
    // The editor, for moving the cursor into it from outside.
    onEditor?: (editor: Editor | null) => void;
}

export default function RichText({
    text, spans, blockFormat, placeholder, focused, lines = false, className, itemId,
    onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty, onEnter, onEditor,
}: RichTextProps) {
    // The latest props, for the editor's handlers (made once).
    // Set for a moment by Ctrl/Cmd + Shift + V.
    const pastePlain = useRef(false);
    // After a paste with formatting: the pasted parts, saved once the
    // pasted text has been (saving both at once would race).
    const pastedSpans = useRef(false);
    const latest = useRef({ text, spans, blockFormat, onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty, onEnter });
    latest.current = { text, spans, blockFormat, onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty, onEnter };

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
                // 2026-12-09: redo. Ctrl + Y and Ctrl/Cmd + Shift + Z come
                // with UndoRedo; Ctrl + Shift + C is Shaq's.
                "Ctrl-Shift-c": ({ editor }) => {
                    redo(editor.state, editor.view.dispatch);
                    return true;
                },
                // Shift + paste: plain text (see handlePaste).
                "Mod-Shift-v": () => {
                    pastePlain.current = true;
                    window.setTimeout(() => { pastePlain.current = false; }, 500);
                    return false;
                },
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
            // Pasted text keeps the block's shape: lines become line
            // breaks, or list lines. 2026-12-09: bold, italic, underline,
            // size and font come along (Ctrl/Cmd + Shift + V: plain).
            handlePaste: (view, event) => {
                const pasted = event.clipboardData?.getData("text/plain");
                const html = event.clipboardData?.getData("text/html");
                if (pasted === undefined && !html) return false;

                const plain = pastePlain.current || !html;
                pastePlain.current = false;

                const { state } = view;
                const schema = state.schema;
                const rows = plain
                    ? (pasted ?? "").replace(/\r\n?/g, "\n").split("\n").map((row) => row ? [{ text: row, format: {} }] : [])
                    : parsePastedHtml(html!);
                // 2026-12-10 (Shaq): Ctrl/Cmd + V keeps bold, italic and
                // underline but not the source's font or size, so pasted
                // text matches the page.
                const pieces = (row: typeof rows[number]) => row.map((piece) => {
                    const format = cleanFormat({ ...piece.format, font: undefined, size: undefined });
                    return Object.keys(format).length > 0
                        ? schema.text(piece.text, [schema.marks[FORMAT_MARK].create(format)])
                        : schema.text(piece.text);
                });
                const content = lines
                    ? rows.map((row) => schema.nodes.paragraph.create(null, row.length ? pieces(row) : null))
                    : [schema.nodes.paragraph.create(null, rows.flatMap((row, index) => [
                        ...(index > 0 ? [schema.nodes.hardBreak.create()] : []),
                        ...pieces(row),
                    ]))];

                // Open at both ends, so the first and last rows join the
                // paragraph the cursor is in.
                if (!plain) pastedSpans.current = true;
                view.dispatch(state.tr.replaceSelection(new Slice(Fragment.from(content), 1, 1)).scrollIntoView());
                return true;
            },
        },
        onUpdate: ({ editor, transaction }) => {
            if (transaction.getMeta("fromProps")) return;

            const result = fromDocument(editor.state.doc);
            const current = latest.current;

            if (result.text !== current.text) {
                // 2026-12-12: an undo or redo can change the text and its
                // formatting in one step (typing, then Ctrl/Cmd + B right
                // away, is one undo step). The text is saved first; then
                // the formatting the editor shows is saved too (the same
                // two-step save as a paste), so redo doesn't lose it.
                if (!sameSpans(result.spans, shiftSpans(current.spans, current.text, result.text))) {
                    pastedSpans.current = true;
                }
                current.onChange(result.text);
            }
            // Undo/redo of formatting: the text is the same, the parts aren't.
            else if (!sameSpans(result.spans, current.spans)) current.onFormatSpans?.(result.spans);
        },
    });

    // The editor for the right-click menu, and for whoever asked for it.
    // 2026-12-08: waits for the editor to be on the page. Its element
    // doesn't exist before then, and reading it threw, which blanked the
    // whole app (e.g. going from Calendar to Task List).
    useEffect(() => {
        if (!editor) return;
        const register = () => {
            if (editor.isDestroyed) return;
            const element = editor.view.dom.closest(".rich-text") ?? editor.view.dom;
            editors.set(element, editor);
            onEditor?.(editor);
        };
        if (editor.isInitialized) register();
        else editor.on("create", register);
        return () => {
            editor.off("create", register);
            onEditor?.(null);
        };
    }, [editor]);

    // Saved text or spans changed from outside (formatting, or the app's
    // own span rules after typing): redraw from them if they differ from
    // what's shown, keeping the cursor.
    useEffect(() => {
        if (!editor) return;

        const shown = fromDocument(editor.state.doc);

        // The pasted text is saved; now save its formatting, instead of
        // redrawing it away.
        if (pastedSpans.current && shown.text === text) {
            pastedSpans.current = false;
            if (!sameSpans(shown.spans, spans)) latest.current.onFormatSpans?.(shown.spans);
            return;
        }

        if (shown.text === text && sameSpans(shown.spans, spans)) return;

        const doc = editor.state.doc;
        const from = Math.min(text.length, positionToText(doc, editor.state.selection.from));
        const to = Math.min(text.length, positionToText(doc, editor.state.selection.to));
        const next = editor.schema.nodeFromJSON(toDocument(text, spans, lines));

        // 2026-12-09: a change to formatting only (same text) goes into
        // the undo history, so Ctrl/Cmd + Z takes it back.
        const formattingOnly = shown.text === text;
        const tr = editor.state.tr
            .replaceWith(0, doc.content.size, next.content)
            .setMeta("fromProps", true)
            .setMeta("addToHistory", formattingOnly);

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

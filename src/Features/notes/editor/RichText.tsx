// ======================================================
// RichText.tsx                 (added 2026-12-04, trial)
// ------------------------------------------------------
// The rich-text editor (TipTap), tried in the Text block
// first. Formatting shows while you type, and formatting a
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
// Keys kept from the text box: Enter is a new line,
// Shift + Enter makes a new block, Backspace in an empty
// block deletes it, and "/" opens the block menu.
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

export function getRichTextSelection(blockElement: Element): { start: number; end: number } | undefined {
    const element = blockElement.querySelector(".rich-text");
    const editor = element && editors.get(element);
    if (!editor) return undefined;

    const { from, to } = editor.state.selection;
    return to > from ? { start: positionToText(from), end: positionToText(to) } : undefined;
}

// One paragraph only, so text positions match the editor's.
const OneParagraph = Document.extend({ content: "paragraph" });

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
    onChange: (text: string) => void;
    onFormatSpans?: (spans: FormatSpan[] | undefined) => void;
    onShiftEnter?: () => void;
    onBackspaceEmpty?: () => void;
}

export default function RichText({
    text, spans, blockFormat, placeholder, focused,
    onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty,
}: RichTextProps) {
    // The latest props, for the editor's handlers (made once).
    const latest = useRef({ text, spans, blockFormat, onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty });
    latest.current = { text, spans, blockFormat, onChange, onFormatSpans, onShiftEnter, onBackspaceEmpty };

    // Ctrl/Cmd + B, I, U on the highlighted part: flips that field,
    // through the same span rules as the right-click menu.
    function toggle(editor: Editor, key: "bold" | "italic" | "underline") {
        const { from, to } = editor.state.selection;
        const current = latest.current;
        if (to <= from || !current.onFormatSpans) return true;

        const start = positionToText(from);
        const end = positionToText(to);
        const now = formatAt(current.spans, start)?.[key] ?? current.blockFormat?.[key] ?? false;

        current.onFormatSpans(setSpanField(current.spans, start, end, key, !now));
        return true;
    }

    const Keys = Extension.create({
        name: "blockKeys",

        addKeyboardShortcuts() {
            return {
                Enter: ({ editor }) => editor.commands.setHardBreak(),
                "Shift-Enter": () => {
                    latest.current.onShiftEnter?.();
                    return true;
                },
                Backspace: ({ editor }) => {
                    if (editor.state.doc.textContent === "" && fromDocument(editor.state.doc).text === "") {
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

    const editor = useEditor({
        extensions: [OneParagraph, Paragraph, Text, HardBreak, UndoRedo, FormatMark, Keys],
        content: toDocument(text, spans),
        editorProps: {
            attributes: { class: "block-input rich-text-input", "data-placeholder": placeholder },
            // Pasted text comes in as plain text (lines become line
            // breaks), so the block keeps one piece of text.
            handlePaste: (view, event) => {
                const pasted = event.clipboardData?.getData("text/plain");
                if (pasted === undefined) return false;

                const { state } = view;
                const nodes = pasted.replace(/\r\n?/g, "\n").split("\n").flatMap((line, index) => [
                    ...(index > 0 ? [state.schema.nodes.hardBreak.create()] : []),
                    ...(line ? [state.schema.text(line)] : []),
                ]);

                view.dispatch(state.tr.replaceSelectionWith(
                    state.schema.nodes.paragraph.create(null, nodes), false,
                ).scrollIntoView());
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

    // The editor for the right-click menu.
    useEffect(() => {
        if (!editor) return;
        const element = editor.view.dom;
        editors.set(element.closest(".rich-text") ?? element, editor);
    }, [editor]);

    // Saved text or spans changed from outside (formatting, or the app's
    // own span rules after typing): redraw from them if they differ from
    // what's shown, keeping the cursor.
    useEffect(() => {
        if (!editor) return;

        const shown = fromDocument(editor.state.doc);
        if (shown.text === text && sameSpans(shown.spans, spans)) return;

        const { from, to } = editor.state.selection;
        const next = editor.schema.nodeFromJSON(toDocument(text, spans));
        const size = text.length;

        const tr = editor.state.tr
            .replaceWith(0, editor.state.doc.content.size, next.content)
            .setMeta("fromProps", true)
            .setMeta("addToHistory", false);

        const clamp = (position: number) =>
            textToPosition(Math.min(size, positionToText(position)));

        tr.setSelection(TextSelection.create(tr.doc, clamp(from), clamp(to)));

        editor.view.dispatch(tr);
    }, [editor, text, spans]);

    // The editor moving the cursor here.
    useEffect(() => {
        if (focused && editor && !editor.isFocused) editor.commands.focus("end");
    }, [focused, editor]);

    return (
        <div className={`rich-text${text === "" ? " rich-text--empty" : ""}`} data-placeholder={placeholder}>
            <EditorContent editor={editor} />
        </div>
    );
}

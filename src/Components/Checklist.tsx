import { useEffect, useRef, useState, type ReactNode } from "react";
// 2026-12-04: task cards open the right-click format menu themselves.
import { createPortal } from "react-dom";
import FormatMenu from "../Features/notes/editor/FormatMenu";
import { clearSpans, formatAt, setSpanField } from "../Features/notes/utils/blockFormat";
import { positionToText } from "../Features/notes/editor/richTextModel";
// 2026-12-04: checklist blocks use the rich-text editor for each item.
import type { Editor } from "@tiptap/react";
import type { BlockFormat, FormatSpan } from "../Features/notes/types";
import RichText from "../Features/notes/editor/RichText";
import { shiftSpans } from "../Features/notes/utils/blockFormat";
import { spansInRange } from "../Features/notes/editor/richTextModel";


export interface ChecklistItem
{
    id: string;
    text: string;
    checked: boolean;
    // 2026-12-04: formatted parts of this item's text (checklist
    // blocks). Missing = none; task card checklists never have any.
    spans?: FormatSpan[];
    // 2026-12-16 (Shaq): the first line can be the checklist's title:
    // bold, a bit bigger, no tick box, and a progress bar beside it.
    heading?: boolean;
}

// 2026-12-16 (Shaq): how much of a checklist is ticked, title line left out.
export function checklistProgress(items: ChecklistItem[]): { done: number; total: number } {
    const counted = items.filter((item) => !item.heading && item.text.trim() !== "");
    return { done: counted.filter((item) => item.checked).length, total: counted.length };
}


interface CheckListProps
{
    items: ChecklistItem[];
    onItemsChange: (  items: ChecklistItem[]  ) => void;

    // Called on Shift+Enter. The component has no idea what "exit"
    // means to its host — Notes/Journey will use this to create a
    // new block underneath; Task Card will simply ignore it.
    onExit?: () => void;

    focused?: boolean;

    // 2026-12-04: each item in the rich-text editor (checklist blocks).
    // Task cards keep the plain text boxes.
    rich?: boolean;
    // The block's own format, for Ctrl/Cmd + B, I, U (rich only).
    blockFormat?: BlockFormat;
    // 2026-12-04: right-click opens the format menu for the item here
    // (task cards). Checklist blocks leave it to the page's menu.
    ownFormatMenu?: boolean;
    // 2026-12-16 (Shaq): the BetterEveryDay guide in Help. The real
    // checklist, tickable, with the words shown (links work) instead of
    // typed into.
    renderText?: (item: ChecklistItem) => ReactNode;
    // 2026-12-16 (Shaq): a NEW checklist starts with a title line above
    // the first item: grey "Title" until typed in, bold, no tick box, and
    // the progress bar on its right (checklist blocks). Task cards leave
    // this off; their progress sits at the top of the card.
    titleLine?: boolean;
}


export default function CheckList(
{
    items = [],
    onItemsChange,
    onExit,
    focused,
    rich = false,
    blockFormat,
    ownFormatMenu = false,
    renderText,
    titleLine = false,

}: CheckListProps)
{
    // 2026-12-04: the open format menu (ownFormatMenu): which item, where,
    // and which part of its text (the whole item when nothing is
    // highlighted).
    const [formatMenu, setFormatMenu] = useState<{
        itemId: string; x: number; y: number; start: number; end: number;
    } | null>(null);

    function openFormatMenu(
        event: React.MouseEvent,
        item: ChecklistItem
    )
    {
        // Shift + right-click: the browser's menu, as in blocks.
        if (event.shiftKey)
        {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        const editor = editorRefs.current[item.id];
        const selection = editor?.state.selection;
        const highlighted =
            editor && selection && selection.to > selection.from
                ? {
                    start: positionToText(editor.state.doc, selection.from),
                    end: positionToText(editor.state.doc, selection.to),
                }
                : { start: 0, end: item.text.length };

        if (highlighted.end <= highlighted.start)
        {
            return;
        }

        setFormatMenu({ itemId: item.id, x: event.clientX, y: event.clientY, ...highlighted });
    }

    // 2026-12-04: each item's editor (rich), for moving the cursor.
    const editorRefs =
        useRef<Record<string, Editor | null>>({});

    // 2026-12-04: an item to put the cursor in as soon as its editor
    // exists (a new item after Enter), so the first key typed lands in it.
    const pendingFocus =
        useRef<{ itemId: string; atStart: boolean } | null>(null);

    const inputRefs =
        useRef<Record<string, HTMLTextAreaElement | null>>({});

    // ==================================================
    // Never Empty
    // ==================================================
    // A checklist with zero items has nothing to type into.
    // Rather than making every host remember to seed one, this
    // component guarantees there's always at least one row.

    useEffect(() =>
    {
        if (items.length > 0)
        {
            return;
        }

        const seedItem: ChecklistItem =
        {
            id: crypto.randomUUID(),
            text: "",
            checked: false,
        };

        onItemsChange(titleLine
            ? [{ id: crypto.randomUUID(), text: "", checked: false, heading: true }, seedItem]
            : [seedItem]);

    }, [items]);

    // ==================================================
    // Focus
    // ==================================================

    useEffect(() =>
    {
        if (!focused)
        {
            return;
        }

        const firstItem =
            items[0];

        if (!firstItem)
        {
            return;
        }

        // 2026-12-23 (Shaq): a new checklist gets its first lines a moment
        // after it opens, so this waits for them (and runs again when they
        // arrive); you can type the title straight away.
        const timer = window.setTimeout(() =>
        {
            if (rich)
            {
                editorRefs.current[firstItem.id]?.commands.focus("start");
                return;
            }

            inputRefs.current[firstItem.id]?.focus();
        }, 0);

        return () => window.clearTimeout(timer);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [focused, items[0]?.id]);

    // ==================================================
    // Auto Resize
    // ==================================================

    function autoResize(
        itemId: string
    )
    {
        const inputElement =
            inputRefs.current[itemId];

        if (!inputElement)
        {
            return;
        }

        inputElement.style.height = "0px";

        inputElement.style.height =
            `${inputElement.scrollHeight}px`;
    }

    // 2026-11-30: atStart puts the cursor at the beginning (used
    // after Enter splits an item); otherwise it goes to the end.
    function focusItem(
        itemId: string,
        atStart = false
    )
    {
        // 2026-12-04
        if (rich)
        {
            const editor = editorRefs.current[itemId];

            if (editor)
            {
                editor.commands.focus(atStart ? "start" : "end");
            }
            else
            {
                pendingFocus.current = { itemId, atStart };
            }

            return;
        }

        const inputElement =
            inputRefs.current[itemId];

        if (!inputElement)
        {
            return;
        }

        inputElement.focus();

        const position =
            atStart ? 0 : inputElement.value.length;

        inputElement.setSelectionRange(
            position,
            position
        );
    }

    // ==================================================
    // Toggle Checked
    // ==================================================

    function handleToggleChecked(
        itemId: string
    )
    {
        const updatedItems =
            items.map((item) =>
            {
                if (item.id !== itemId)
                {
                    return item;
                }

                return {
                    ...item,
                    checked: !item.checked,
                };
            });

        onItemsChange(updatedItems);
    }

    // ==================================================
    // Text Change
    // ==================================================

    function handleTextChange(
        itemId: string,
        newText: string
    )
    {
        const updatedItems =
            items.map((item) =>
            {
                if (item.id !== itemId)
                {
                    return item;
                }

                // 2026-12-04: its formatted parts follow the edit.
                return {
                    ...item,
                    text: newText,
                    ...(item.spans
                        ? { spans: shiftSpans(item.spans, item.text, newText) }
                        : {}),
                };
            });

        onItemsChange(updatedItems);

        requestAnimationFrame(() => 
                    { autoResize(itemId);}
    )}

    // ==================================================
    // Create New Item
    // ==================================================

    // 2026-11-30: Enter splits the item at the cursor, like a
    // word processor. Text before the cursor stays; text after it
    // (and any selected text is dropped) moves into the new item.
    function handleCreateItemAfter(
        itemId: string,
        splitStart: number,
        splitEnd: number
    )
    {
        const currentIndex =
            items.findIndex(
                (item) => item.id === itemId
            );

        const current = items[currentIndex];

        // 2026-12-04: formatted parts are split with the text.
        const afterSpans =
            spansInRange(current.spans, splitEnd, current.text.length);
        const beforeSpans =
            spansInRange(current.spans, 0, splitStart);

        const newItem: ChecklistItem =
        {
            id: crypto.randomUUID(),
            text: current.text.slice(splitEnd),
            checked: false,
            ...(afterSpans ? { spans: afterSpans } : {}),
        };

        const updatedItems =
            [...items];

        updatedItems[currentIndex] = {
            ...current,
            text: current.text.slice(0, splitStart),
            spans: beforeSpans,
        };

        updatedItems.splice(
            currentIndex + 1,
            0,
            newItem
        );

        onItemsChange(updatedItems);

        // 2026-12-04: rich items take the cursor when their editor is made.
        if (rich)
        {
            pendingFocus.current = { itemId: newItem.id, atStart: true };
            return;
        }

        // Focus needs to happen after the new textarea has
        // actually mounted, so it's deferred a tick.
        requestAnimationFrame(() =>
        {
            focusItem(newItem.id, true);
            autoResize(itemId);
            autoResize(newItem.id);
        });
    }

    // ==================================================
    // Delete Item
    // ==================================================

    function handleDeleteItem(
        itemId: string
    )
    {
        if (items.length <= 1)
        {
            return;
        }

        const currentIndex =
            items.findIndex(
                (item) => item.id === itemId
            );

        const previousItem =
            items[currentIndex - 1] ?? null;

        const updatedItems =
            items.filter(
                (item) => item.id !== itemId
            );

        onItemsChange(updatedItems);

        if (previousItem)
        {
            requestAnimationFrame(() =>
            {
                focusItem(previousItem.id);
            });
        }
    }

    // ==================================================
    // Formatted parts (2026-12-04, rich)
    // ==================================================

    function handleItemSpans(
        itemId: string,
        spans: FormatSpan[] | undefined
    )
    {
        onItemsChange(
            items.map((item) =>
                item.id === itemId
                    ? { ...item, spans }
                    : item
            )
        );
    }

    // ==================================================
    // Keyboard
    // ==================================================

    function handleKeyDown(
        event: React.KeyboardEvent<HTMLTextAreaElement>,
        item: ChecklistItem
    )
    {
        if (event.key === "Enter" && event.shiftKey)
        {
            event.preventDefault();

            onExit?.();

            return;
        }

        if (event.key === "Enter")
        {
            event.preventDefault();

            // 2026-11-30: split where the cursor is.
            handleCreateItemAfter(
                item.id,
                event.currentTarget.selectionStart,
                event.currentTarget.selectionEnd
            );

            return;
        }

        if (event.key === "Backspace" && item.text === "")
        {
            event.preventDefault();

            handleDeleteItem(item.id);
        }
    }
    

    const isTitle = (item: ChecklistItem, _index: number) => !!item.heading;
    const progress = checklistProgress(items);
    const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

    // ==================================================
    // Render
    // ==================================================

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                gap: "4px",
            }}
        >
            {items.map((item, index) =>
            (
                <div
                    key={item.id}
                    className={`checklist-row${isTitle(item, index) ? " checklist-row--title" : ""}`}
                    style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 8,
                    }}
                >
                    {!isTitle(item, index) && <button
                        onClick={() =>
                            handleToggleChecked(item.id)
                        }
                        style={{
                            width: "18px",
                            height: "18px",
                            marginTop: "4px",
                            padding: 0,
                            borderRadius: "4px",
                            // 2026-12-16: was white, which vanished in light mode.
                            border: "1px solid var(--border-input)",
                            background:
                                item.checked
                                    ? "rgba(120, 220, 150, 0.85)"
                                    : "transparent",
                            cursor: "pointer",
                            flexShrink: 0,
                        }}
                    />}

                    {/* 2026-12-04: checklist blocks: the rich-text editor.
                        Enter splits the item at the cursor, Shift + Enter
                        leaves the checklist, Backspace in an empty item
                        removes it (as the text box did). */}
                    {renderText ? (
                        <span style={{ flex: 1, minWidth: 0, lineHeight: 1.5, marginTop: "1px", textDecoration: item.checked && !isTitle(item, index) ? "line-through" : "none", opacity: item.checked && !isTitle(item, index) ? 0.6 : 1 }}>
                            {renderText(item)}
                        </span>
                    ) : rich ? (
                        <div
                            className={item.checked && !isTitle(item, index) ? "rich-text--checked" : undefined}
                            style={{ flex: 1, minWidth: 0 }}
                            onContextMenu={ownFormatMenu
                                ? (event) => openFormatMenu(event, item)
                                : undefined}
                        >
                            <RichText
                                text={item.text}
                                spans={item.spans}
                                blockFormat={blockFormat}
                                placeholder={item.heading ? "Title" : "Type here..."}
                                itemId={item.id}
                                onChange={(text) => handleTextChange(item.id, text)}
                                onFormatSpans={(spans) => handleItemSpans(item.id, spans)}
                                onEnter={(start, end) => handleCreateItemAfter(item.id, start, end)}
                                onShiftEnter={() => onExit?.()}
                                onBackspaceEmpty={() => handleDeleteItem(item.id)}
                                onEditor={(editor) => {
                                    editorRefs.current[item.id] = editor;

                                    const pending = pendingFocus.current;
                                    if (editor && pending?.itemId === item.id) {
                                        pendingFocus.current = null;
                                        editor.commands.focus(pending.atStart ? "start" : "end");
                                    }
                                }}
                            />
                        </div>
                    ) : (
                    <textarea
                            ref={(element) =>
                            {
                                inputRefs.current[item.id] = element;
                            }}
                            value={item.text}
                            onChange={(event) =>
                                handleTextChange(
                                    item.id,
                                    event.target.value
                                )
                            }
                            onKeyDown={(event) =>
                                handleKeyDown(event, item)
                            }
                            placeholder={item.heading ? "Title" : "Type here..."}
                            rows={1}
                            style={{
                                width: "100%",
                                minHeight: "24px",
                                overflow: "hidden",
                                resize: "none",
                                border: "none",
                                outline: "none",
                                fontSize: "1rem",
                                lineHeight: "1.5",
                                background: "transparent",
                                color: "inherit",
                                fontFamily: "inherit",
                                textDecoration:
                                    item.checked && !isTitle(item, index)
                                        ? "line-through"
                                        : "none",
                                opacity:
                                    item.checked && !isTitle(item, index)
                                        ? 0.6
                                        : 1,
                            }}
                        />
                    )}

                    {/* 2026-12-16 (Shaq): the title's progress bar. */}
                    {isTitle(item, index) && (
                        <span className="checklist-progress" title={`${progress.done} of ${progress.total} done`}>
                            <span className="checklist-progress__bar"><span style={{ width: `${percent}%` }} /></span>
                            <span className="checklist-progress__count">{progress.done}/{progress.total}</span>
                        </span>
                    )}
                </div>
            ))}

            {/* 2026-12-04: the format menu for an item (task cards). */}
            {formatMenu && (() => {
                const item = items.find((entry) => entry.id === formatMenu.itemId);
                if (!item) return null;

                const { start, end } = formatMenu;

                return createPortal(
                    <FormatMenu
                        x={formatMenu.x}
                        y={formatMenu.y}
                        blockType="checklist"
                        format={blockFormat}
                        onChange={() => undefined}
                        selection={{
                            format: formatAt(item.spans, start),
                            onField: (key, value) => handleItemSpans(item.id,
                                setSpanField(item.spans, start, end, key, value)),
                            onReset: () => handleItemSpans(item.id,
                                clearSpans(item.spans, start, end)),
                        }}
                        onClose={() => setFormatMenu(null)}
                    />,
                    document.body,
                );
            })()}
        </div>
    );
}
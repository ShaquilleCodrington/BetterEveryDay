// ======================================================
// ResizeDivider.tsx
// ------------------------------------------------------
// 2026-11-30: a draggable divider for resizing a panel
// that sits to its left (the main Sidebar, the Notebooks
// panel, the Journeys panel).
//
// Works the same way as the Research divider: pointer
// capture while dragging, arrow keys when focused, and
// the size is saved when the drag ends.
//
// The size itself is kept by useStoredSize
// (Data/useStoredSize.ts).
// ======================================================

import { useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
// 2026-11-30: styles live with the other CSS files.
import "../Css/ResizeDivider.css";

interface ResizeDividerProps
{
    // The panel being resized. Its left edge is the anchor.
    targetRef: RefObject<HTMLElement | null>;

    // null = not resized yet; arrow keys then start
    // from the panel's current width.
    size: number | null;
    onResize: (size: number) => void;
    onResizeEnd: () => void;

    label: string;
}

const KEYBOARD_STEP = 16; // px

export default function ResizeDivider(
{
    targetRef,
    size,
    onResize,
    onResizeEnd,
    label,
}: ResizeDividerProps)
{
    const [dragging, setDragging] = useState(false);

    function sizeAt(clientX: number): number | null
    {
        const target = targetRef.current;

        if (!target) return null;

        return clientX - target.getBoundingClientRect().left;
    }

    function handlePointerDown(event: PointerEvent<HTMLDivElement>)
    {
        if (event.button !== 0) return;

        event.preventDefault(); // no text selection while dragging
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);

        // Page-wide while dragging: col-resize cursor, no text
        // selection, and iframes can't steal the pointer.
        document.body.classList.add("resize-dragging");
    }

    function handlePointerMove(event: PointerEvent<HTMLDivElement>)
    {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;

        const next = sizeAt(event.clientX);

        if (next !== null) onResize(next);
    }

    // Fires on pointer up, cancel, and any other loss of capture.
    function handleLostPointerCapture()
    {
        setDragging(false);
        document.body.classList.remove("resize-dragging");
        onResizeEnd();
    }

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>)
    {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

        event.preventDefault();

        const step = KEYBOARD_STEP;
        const current = size ?? sizeAt(
            targetRef.current?.getBoundingClientRect().right ?? 0
        );

        if (current === null) return;

        onResize(current + (event.key === "ArrowLeft" ? -step : step));
        onResizeEnd();
    }

    return (
        <div
            className={`resize-divider${dragging ? " resize-divider--dragging" : ""}`}
            role="separator"
            aria-orientation="vertical"
            aria-label={label}
            aria-valuenow={size === null ? undefined : Math.round(size)}
            tabIndex={0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onLostPointerCapture={handleLostPointerCapture}
            onKeyDown={handleKeyDown}
        />
    );
}

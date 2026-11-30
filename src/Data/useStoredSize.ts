// ======================================================
// useStoredSize.ts
// ------------------------------------------------------
// 2026-11-30: a panel width (px) for ResizeDivider, kept
// in state and in localStorage, clamped between a min
// and max. Until the user drags (or arrow-keys) a
// divider, `size` is null and the panel keeps its
// existing CSS size.
// ======================================================

import { useRef, useState } from "react";

function clamp(value: number, min: number, max: number): number
{
    return Math.min(max, Math.max(min, value));
}

// A width in px that is remembered between visits.
// null = never resized, so the existing layout applies.
export function useStoredSize(
    storageKey: string,
    min: number,
    max: number
)
{
    const [size, setSizeState] = useState<number | null>(() =>
    {
        try
        {
            const stored = Number(localStorage.getItem(storageKey));

            return stored ? clamp(stored, min, max) : null;
        }
        catch
        {
            return null;
        }
    });

    // The latest size, so saving at the end of a drag
    // doesn't read a stale value.
    const sizeRef = useRef(size);

    function setSize(next: number)
    {
        const clamped = clamp(next, min, max);

        sizeRef.current = clamped;
        setSizeState(clamped);
    }

    function saveSize()
    {
        if (sizeRef.current === null) return;

        try
        {
            localStorage.setItem(storageKey, String(sizeRef.current));
        }
        catch
        {
            // Storage unavailable: the size still applies for this visit.
        }
    }

    return { size, setSize, saveSize };
}

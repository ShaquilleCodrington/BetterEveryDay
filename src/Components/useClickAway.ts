// ======================================================
// useClickAway.ts
// ------------------------------------------------------
// 2026-12-20 (Shaq): every dropdown closes when you click or tap
// anywhere else (or press Escape). Give it the dropdown's wrapper (the
// button and the menu together) and what to do to close it.
// ======================================================

import { useEffect, type RefObject } from "react";

export function useClickAway(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void): void {
    useEffect(() => {
        if (!open) return;
        const outside = (event: PointerEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) close();
        };
        const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
        document.addEventListener("pointerdown", outside, true);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", outside, true);
            document.removeEventListener("keydown", escape);
        };
    }, [ref, open, close]);
}

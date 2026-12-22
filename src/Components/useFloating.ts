// ======================================================
// useFloating.ts                 (added 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): menus and pop-ups must open fully in view, never
// under the sidebar, a panel's edge or off the screen. A menu that uses
// this is drawn on top of the whole window (a portal on <body>) and
// placed next to its button: below it, or above when there's more room
// there, lined up with the button and pushed back inside the window.
// ======================================================

import { useLayoutEffect, useState } from "react";
import type { CSSProperties, RefObject } from "react";

const GAP = 6;
const EDGE = 8;

export function useFloating(
    anchorRef: RefObject<HTMLElement | null>,
    menuRef: RefObject<HTMLElement | null>,
    open: boolean,
    align: "start" | "end" = "end",
): CSSProperties {
    const [style, setStyle] = useState<CSSProperties>({ position: "fixed", top: 0, left: 0 });

    useLayoutEffect(() => {
        if (!open) return;
        function place() {
            const anchor = anchorRef.current?.getBoundingClientRect();
            const menu = menuRef.current;
            if (!anchor || !menu) return;
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const width = Math.min(menu.scrollWidth, vw - EDGE * 2);
            const height = menu.scrollHeight;
            const below = vh - anchor.bottom - GAP - EDGE;
            const above = anchor.top - GAP - EDGE;
            const goUp = height > below && above > below;
            const room = goUp ? above : below;
            let left = align === "end" ? anchor.right - width : anchor.left;
            left = Math.max(EDGE, Math.min(left, vw - EDGE - width));
            const top = goUp ? Math.max(EDGE, anchor.top - GAP - Math.min(height, room)) : anchor.bottom + GAP;
            setStyle({ position: "fixed", top, left, right: "auto", bottom: "auto", maxHeight: Math.max(120, room), maxWidth: vw - EDGE * 2, overflowY: "auto", zIndex: 5000 });
        }
        place();
        window.addEventListener("resize", place);
        window.addEventListener("scroll", place, true);
        return () => {
            window.removeEventListener("resize", place);
            window.removeEventListener("scroll", place, true);
        };
    }, [open, anchorRef, menuRef, align]);

    return style;
}

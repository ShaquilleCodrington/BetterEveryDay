// ======================================================
// panelState.ts
// ------------------------------------------------------
// 2026-12-20 (Shaq): the Back to the top button's shortcuts say what they
// will do right now: "Close sidebar" while the sidebar is showing and
// "Open sidebar" while it's hidden; the same for a notebook's or journey's
// page browser. The layout and those pages report here when theirs opens
// or closes, and the button reads it.
// ======================================================

import { useEffect, useState } from "react";

export const PANEL_STATE_EVENT = "bettereveryday:panelState";
export const CLOSE_SIDEBAR_EVENT = "bettereveryday:closeSidebar";
export const CLOSE_PAGE_BROWSER_EVENT = "bettereveryday:closePageBrowser";

export interface PanelState {
    sidebar: boolean;
    // null when this page has no page browser.
    browser: boolean | null;
}

const state: PanelState = { sidebar: true, browser: null };

export function reportPanel(part: keyof PanelState, open: boolean | null) {
    if (state[part] === open) return;
    (state as unknown as Record<string, boolean | null>)[part] = open;
    window.dispatchEvent(new Event(PANEL_STATE_EVENT));
}

export function usePanelState(): PanelState {
    const [now, setNow] = useState<PanelState>(() => ({ ...state }));
    useEffect(() => {
        const sync = () => setNow({ ...state });
        sync();
        window.addEventListener(PANEL_STATE_EVENT, sync);
        return () => window.removeEventListener(PANEL_STATE_EVENT, sync);
    }, []);
    return now;
}

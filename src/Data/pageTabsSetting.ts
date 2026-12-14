// ======================================================
// pageTabsSetting.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq, round 9): the page tabs can be switched off for good.
// The X on the tabs asks once: hide them on every page (turn back on in
// Settings > Appearance > Page tabs), or just on this page. "Don't ask
// again" remembers the answer, so the X does that straight away next time.
// One small store shared by FocusTabs and the Appearance page.
// ======================================================

import { useSyncExternalStore } from "react";

const OFF_KEY = "bettereveryday:pageTabsOff";        // "true" = hidden on every page
const ANSWER_KEY = "bettereveryday:pageTabsXAnswer"; // "" | "everywhere" | "thisPage"
const EVENT = "bettereveryday:pageTabsChange";

export type XAnswer = "" | "everywhere" | "thisPage";

function read(key: string): string {
    try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
}
function write(key: string, value: string) {
    try { localStorage.setItem(key, value); } catch { /* storage off: this visit only */ }
    window.dispatchEvent(new Event(EVENT));
}
function subscribe(listener: () => void) {
    window.addEventListener(EVENT, listener);
    window.addEventListener("storage", listener);
    return () => {
        window.removeEventListener(EVENT, listener);
        window.removeEventListener("storage", listener);
    };
}

export function usePageTabsOff(): boolean {
    return useSyncExternalStore(subscribe, () => read(OFF_KEY) === "true", () => false);
}
export function setPageTabsOff(off: boolean): void {
    write(OFF_KEY, String(off));
}

// The remembered answer to the X's question ("" = ask).
export function savedXAnswer(): XAnswer {
    const v = read(ANSWER_KEY);
    return v === "everywhere" || v === "thisPage" ? v : "";
}
export function saveXAnswer(answer: XAnswer): void {
    write(ANSWER_KEY, answer);
}

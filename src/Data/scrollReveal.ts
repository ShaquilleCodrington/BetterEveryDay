// ======================================================
// scrollReveal.ts
// ------------------------------------------------------
// 2026-12-14 (Shaq): when the toolbar and the page tabs come back.
// Scrolling up a little (to reread a line) must not bring them back; only
// a steady scroll up for about 2 seconds does, so you can work without
// them popping in. Reaching the top of the page always brings them back.
// One rule shared by Toolbar.tsx and FocusTabs.tsx.
// ======================================================

// How long you keep scrolling up before they come back.
export const SCROLL_UP_HOLD_MS = 2000;
// A pause longer than this ends the scroll up (you stopped to read).
const PAUSE_MS = 450;

// Feed it every scroll step (positive = down, negative = up). It returns
// true once the scroll up has lasted SCROLL_UP_HOLD_MS without a pause or
// a step down.
// 2026-12-16 (Shaq, round 18): holdMs lets the page tabs ask for longer
// on phones, where they should be very hard to bring up.
export function makeScrollUpTimer(holdMs = SCROLL_UP_HOLD_MS) {
    let startedAt = 0;
    let lastUpAt = 0;
    return {
        step(delta: number, now = performance.now()): boolean {
            if (delta >= 0) { startedAt = 0; return false; }
            if (!startedAt || now - lastUpAt > PAUSE_MS) startedAt = now;
            lastUpAt = now;
            return now - startedAt >= holdMs;
        },
        reset() { startedAt = 0; lastUpAt = 0; },
    };
}

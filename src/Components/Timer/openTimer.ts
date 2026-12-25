// ======================================================
// openTimer.ts                 (added 2026-12-04)
// ------------------------------------------------------
// Opens the countdown timer.
//
// 2026-12-24 (Shaq): the Timer button now shows the
// floating timer on your page (FloatingTimer.tsx); press
// it again to tuck the timer away. It keeps counting
// either way.
//
// The timer can still open on its own (the /timer page),
// now as the next tab over in the same browser window,
// not a separate pop-up window. Both show the same
// countdown (timerClock.ts).
// ======================================================

// The timer page's address in this app (works on the web and in the
// Electron dev server; HashRouter, so it is a #/timer route).
export function getTimerUrl()
{
    return window.location.href.split("#")[0] + "#/timer";
}

// The floating timer listens for this (detail: "toggle" | "show" | "hide").
export const FLOATING_TIMER_EVENT = "bettereveryday:floating-timer";

export function openTimer()
{
    window.dispatchEvent(new CustomEvent(FLOATING_TIMER_EVENT, { detail: "toggle" }));
}

export function openTimerTab()
{
    if (window.electron?.openTimer)
    {
        window.electron.openTimer();
        return;
    }

    // No window size given, so the browser opens a normal tab next to
    // this one (not a pop-up window). The name means pressing it again
    // goes back to the same timer tab instead of opening another.
    window.open(getTimerUrl(), "bettereveryday-timer");
}

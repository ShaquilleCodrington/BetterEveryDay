// ======================================================
// openTimer.ts                 (added 2026-12-04)
// ------------------------------------------------------
// Opens the countdown timer (the /timer page).
//
// In the desktop app, Electron opens its floating timer
// window, as before. On the web and on phones there is no
// Electron, so the timer opens in its own browser window
// (a new tab on phones). The timer itself is unchanged.
// ======================================================

// The timer page's address in this app (works on the web and in the
// Electron dev server; HashRouter, so it is a #/timer route).
export function getTimerUrl()
{
    return window.location.href.split("#")[0] + "#/timer";
}

export function openTimer()
{
    if (window.electron?.openTimer)
    {
        window.electron.openTimer();
        return;
    }

    // Same size as the desktop timer window. Browsers that don't do
    // pop-up windows (phones) open it in a new tab instead.
    window.open(
        getTimerUrl(),
        "bettereveryday-timer",
        "popup,width=300,height=330"
    );
}

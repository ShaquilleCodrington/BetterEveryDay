// ======================================================
// trueTime.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq): reminders go off by the real time, not by whatever
// the computer's clock says (a clock that is a few minutes off would ring
// early or late).
//
// How: the site is served by Cloudflare, and every Cloudflare site
// answers /cdn-cgi/trace with the server's time ("ts=1765550000.123").
// Cloudflare keeps its servers on atomic-clock time (NTP). We ask once,
// time the round trip, and keep the difference from this computer's clock
// (the "offset"). trueNow() = this computer's time + that offset.
//
// Off Cloudflare (localhost) the page's own Date header is used instead
// (whole seconds). If neither answers, the offset stays 0 and the
// computer's clock is used, so nothing ever breaks.
// ======================================================

let offsetMs = 0;
let checkedAt = 0;
let checking: Promise<void> | null = null;

const RECHECK_MS = 30 * 60 * 1000; // computer clocks drift; ask again every 30 min

async function serverTime(): Promise<number | null> {
    try {
        const res = await fetch("/cdn-cgi/trace", { cache: "no-store" });
        const ts = res.ok ? /(?:^|\n)ts=([\d.]+)/.exec(await res.text())?.[1] : undefined;
        if (ts) return Math.round(Number(ts) * 1000);
    } catch {
        // Not on Cloudflare (or offline): try the Date header below.
    }

    try {
        const res = await fetch(window.location.pathname, { method: "HEAD", cache: "no-store" });
        const date = res.headers.get("Date");
        if (date) return Date.parse(date);
    } catch {
        // Offline: keep the computer's clock.
    }

    return null;
}

// Measures the offset. Safe to call often; it only asks the server when
// the last answer is older than RECHECK_MS.
export function syncTrueTime(): Promise<void> {
    if (checking) return checking;
    if (checkedAt && Date.now() - checkedAt < RECHECK_MS) return Promise.resolve();

    checking = (async () => {
        const sent = Date.now();
        const server = await serverTime();
        const received = Date.now();

        if (server !== null) {
            // The server read its clock about halfway through the round trip.
            offsetMs = server - (sent + received) / 2;
        }

        checkedAt = received;
        checking = null;
    })();

    return checking;
}

// The real time in ms, corrected by the offset.
export function trueNow(): number {
    return Date.now() + offsetMs;
}

// How far this computer's clock is off, in ms (shown in Settings).
export function clockOffsetMs(): number {
    return offsetMs;
}

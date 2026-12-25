// ======================================================
// timerClock.ts                (added 2026-12-24 (Shaq))
// ------------------------------------------------------
// ONE countdown for the whole app. The timer tab and the
// floating timer on your page read and change the same
// clock, so they always show the same time.
//
// It keeps the time it ends at (endsAt), not a number that
// goes down by one each second. Browsers slow down timers
// in tabs you aren't looking at (down to once a minute),
// which made the old countdown lose time. Working it out
// from the clock means it is always right, even after the
// tab sleeps or the page reloads.
//
// Saved in localStorage, so it carries over a reload and
// every open tab of the app follows it (storage event).
// ======================================================
import { useEffect, useState } from "react";

export type TimerClock = {
    duration: number;          // seconds picked for this run
    remaining: number;         // seconds left while paused
    endsAt: number | null;     // ms time it ends at while running
    started: boolean;          // started at least once for this duration
    finishedAt: number | null; // endsAt of the run that already finished (rings once)
};

const KEY = "bettereveryday:timerClock";
const EVENT = "bettereveryday:timer-clock";
const DEFAULT_SECONDS = 60 * 60;

const fresh = (): TimerClock => ({
    duration: DEFAULT_SECONDS, remaining: DEFAULT_SECONDS, endsAt: null, started: false, finishedAt: null,
});

export function readClock(): TimerClock
{
    try
    {
        const saved = JSON.parse(localStorage.getItem(KEY) || "null");
        if (saved && typeof saved.duration === "number") return { ...fresh(), ...saved };
    }
    catch { /* broken value: start over */ }
    return fresh();
}

function writeClock(next: TimerClock)
{
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EVENT));
}

// Seconds left right now.
export function secondsLeft(c: TimerClock, now = Date.now()): number
{
    if (c.endsAt === null) return c.remaining;
    return Math.max(0, Math.ceil((c.endsAt - now) / 1000));
}

export const isRunning = (c: TimerClock) => c.endsAt !== null;

export function setDuration(seconds: number)
{
    writeClock({ ...readClock(), duration: seconds, remaining: seconds, endsAt: null, started: false });
}

export function startClock()
{
    const c = readClock();
    const left = secondsLeft(c);
    if (left <= 0 || isRunning(c)) return;
    writeClock({ ...c, endsAt: Date.now() + left * 1000, started: true, finishedAt: null });
}

export function pauseClock()
{
    const c = readClock();
    if (!isRunning(c)) return;
    writeClock({ ...c, remaining: secondsLeft(c), endsAt: null });
}

export function resetClock()
{
    const c = readClock();
    writeClock({ ...c, remaining: c.duration, endsAt: null, started: false });
}

// Called by whoever notices the time is up. Only the first caller
// for a run gets true, so the sound and notice happen once even with
// the timer tab and the page both open.
export function claimFinish(): boolean
{
    const c = readClock();
    if (!isRunning(c) || secondsLeft(c) > 0) return false;
    if (c.finishedAt === c.endsAt) return false;
    writeClock({ ...c, remaining: 0, endsAt: null, finishedAt: c.endsAt });
    return true;
}

// The clock, kept up to date. Ticks four times a second while running
// so the numbers change right on the second.
export function useTimerClock(): { clock: TimerClock; left: number; running: boolean }
{
    const [clock, setClock] = useState(readClock);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const reload = () => { setClock(readClock()); setNow(Date.now()); };
        const onStorage = (e: StorageEvent) => { if (e.key === KEY) reload(); };
        window.addEventListener(EVENT, reload);
        window.addEventListener("storage", onStorage);
        // Back from a sleeping tab: show the right time at once.
        document.addEventListener("visibilitychange", reload);
        return () => {
            window.removeEventListener(EVENT, reload);
            window.removeEventListener("storage", onStorage);
            document.removeEventListener("visibilitychange", reload);
        };
    }, []);

    const running = isRunning(clock);
    useEffect(() => {
        if (!running) return;
        const id = window.setInterval(() => setNow(Date.now()), 250);
        return () => window.clearInterval(id);
    }, [running]);

    return { clock, left: secondsLeft(clock, now), running };
}

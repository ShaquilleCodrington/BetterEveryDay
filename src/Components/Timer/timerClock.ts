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
//
// 2026-12-29 (Shaq): it is also the stopwatch. In stopwatch
// mode it counts up from 0:00. A time set on it is when it
// rings ("ring at 25:00"); with no time set it counts until
// you stop it. Inside it is the same clock: a stopwatch with
// a time set is a countdown shown the other way round.
// When it rings it keeps ringing (ringing: true) until you
// press Stop, on the alarm card or on the timer.
// ======================================================
import { useEffect, useState } from "react";

export type TimerClock = {
    duration: number;          // seconds picked for this run
    remaining: number;         // seconds left while paused
    endsAt: number | null;     // ms time it ends at while running
    started: boolean;          // started at least once for this duration
    finishedAt: number | null; // endsAt of the run that already finished (rings once)
    // 2026-12-29 (Shaq)
    mode: "timer" | "stopwatch";
    timerDuration: number;     // the timer's time, kept while you use the stopwatch
    ringing: boolean;          // the alarm is going off (until Stop)
    ringTab: string | null;    // which open tab plays the sound
};

// The most a clock can show (99:59:59). An open stopwatch (no ring
// time) counts up to this.
export const MAX_SECONDS = 99 * 3600 + 59 * 60 + 59;

// This tab's own name, so only one open tab plays the alarm sound.
export const TAB_ID = Math.random().toString(36).slice(2);

const KEY = "bettereveryday:timerClock";
const EVENT = "bettereveryday:timer-clock";
const DEFAULT_SECONDS = 60 * 60;

const fresh = (): TimerClock => ({
    duration: DEFAULT_SECONDS, remaining: DEFAULT_SECONDS, endsAt: null, started: false, finishedAt: null,
    mode: "timer", timerDuration: DEFAULT_SECONDS, ringing: false, ringTab: null,
});

// How long this run lasts: the time set, or the most for an open stopwatch.
export function limitOf(c: TimerClock): number
{
    return c.mode === "stopwatch" && c.duration === 0 ? MAX_SECONDS : c.duration;
}

// The number to show. The timer shows the time left. The stopwatch
// shows the time gone by once started, and its ring time before that.
export function shownSeconds(c: TimerClock, left: number): number
{
    if (c.mode !== "stopwatch") return left;
    if (!c.started) return c.duration;
    return limitOf(c) - left;
}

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
    const c = readClock();
    const next = { ...c, duration: seconds, endsAt: null, started: false };
    next.remaining = limitOf(next);
    if (c.mode === "timer") next.timerDuration = seconds;
    writeClock(next);
}

// 2026-12-29 (Shaq): switch between the timer and the stopwatch. Each
// starts fresh; the timer comes back with the time it had.
export function setMode(mode: "timer" | "stopwatch")
{
    const c = readClock();
    if (c.mode === mode) return;
    const duration = mode === "timer" ? c.timerDuration : 0;
    const next: TimerClock = { ...c, mode, duration, endsAt: null, started: false, ringing: false, ringTab: null };
    next.remaining = limitOf(next);
    writeClock(next);
}

// Stop the alarm (from the alarm card or the timer).
export function stopAlarm()
{
    const c = readClock();
    if (c.ringing) writeClock({ ...c, ringing: false, ringTab: null });
}

// Snooze: ring again in 5 minutes.
export function snoozeAlarm(seconds = 5 * 60)
{
    const c = readClock();
    writeClock({ ...c, ringing: false, ringTab: null, endsAt: Date.now() + seconds * 1000, remaining: seconds,
        started: true, finishedAt: null, ...(c.mode === "stopwatch" ? { mode: "timer" as const, duration: seconds } : {}) });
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
    writeClock({ ...c, remaining: limitOf(c), endsAt: null, started: false, ringing: false, ringTab: null });
}

// Called by whoever notices the time is up. Only the first caller
// for a run gets true, so the sound and notice happen once even with
// the timer tab and the page both open.
export function claimFinish(): boolean
{
    const c = readClock();
    if (!isRunning(c) || secondsLeft(c) > 0) return false;
    if (c.finishedAt === c.endsAt) return false;
    // 2026-12-29 (Shaq): rings until Stop; this tab plays the sound.
    writeClock({ ...c, remaining: 0, endsAt: null, finishedAt: c.endsAt, ringing: true, ringTab: TAB_ID });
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

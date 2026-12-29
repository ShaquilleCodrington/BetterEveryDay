// ======================================================
// timerFinish.ts               (added 2026-12-24 (Shaq))
// ------------------------------------------------------
// What happens when the countdown reaches zero: the sound
// and the "Timer finished" notice. Moved out of TimerPage
// so the timer tab and the floating timer share it.
//
// 2026-12-29 (Shaq): it now rings like an alarm. The sound
// repeats until you press Stop (on the alarm card or on the
// timer), and the tab's title flashes while it rings, so you
// notice it from another tab. The end time is watched with
// wakeAt (Data/wakeAt.ts), so it rings on time even in a tab
// you aren't looking at.
// ======================================================
import { useEffect, useRef } from "react";
import { formatTime } from "./FormatTime";
import { claimFinish, readClock, useTimerClock, TAB_ID, limitOf, stopAlarm } from "./timerClock";
import { wakeAt } from "../../Data/wakeAt";
import { showLinkedNotification } from "../../Data/linkedNotification";
import { playNotificationSound } from "../../Data/notificationSound";
import { getNotificationBehaviorSettings } from "../../Data/notificationSettings";

// Fires the "timer finished" notification. Goes through the Electron
// bridge when it's available, otherwise the browser Notification API.
// What the alarm says: "Timer finished" or "Stopwatch reached 25:00".
export function alarmWords(): { title: string; body: string }
{
    const c = readClock();
    if (c.mode === "stopwatch")
        return { title: "Stopwatch", body: `It reached ${formatTime(limitOf(c))}.` };
    return { title: "Timer finished", body: c.duration > 0 ? `Your ${formatTime(c.duration)} timer is up.` : "Time's up." };
}

function notifyTimerFinished()
{
    const { title, body } = alarmWords();

    if (window.electron?.notifyTimerComplete)
    {
        window.electron.notifyTimerComplete({ title, body });
        return;
    }

    if (typeof Notification === "undefined") return;

    // 2026-12-29 (Shaq): closing the computer's notification stops the
    // alarm here too (and Stop here closes the notification).
    const show = () => {
        closeTimerNote?.();
        closeTimerNote = showLinkedNotification(title, { body, tag: "bettereveryday-timer", requireInteraction: true }, () => {
            closeTimerNote = null;
            if (readClock().ringing) stopAlarm();
        });
    };
    if (Notification.permission === "granted") show();
    else if (Notification.permission !== "denied")
        Notification.requestPermission().then((permission) => { if (permission === "granted") show(); });
}
let closeTimerNote: (() => void) | null = null;

// Watches the shared clock and rings once when it runs out. onFlash
// is told when the short "just finished" glow should show.
const RING_EVERY_MS = 4000;

export function useTimerFinish(onFlash?: (on: boolean) => void)
{
    const { left, running, clock } = useTimerClock();
    const flashRef = useRef(onFlash);
    useEffect(() => { flashRef.current = onFlash; });

    const finish = () => {
        const c = readClock();
        if (c.endsAt === null || c.endsAt > Date.now()) return;
        const endedAt = c.endsAt;
        // The app wasn't open when it ended (more than a minute ago):
        // just stop it quietly, don't ring late.
        const late = Date.now() - endedAt > 60_000;
        if (!claimFinish()) return;
        if (late) { stopAlarm(); return; }
        const { flashEnabled, osNotificationEnabled } = getNotificationBehaviorSettings();
        flashRef.current?.(flashEnabled);
        if (osNotificationEnabled) notifyTimerFinished();
    };

    // On screen: the 4-times-a-second tick notices zero.
    useEffect(() => {
        if (running && left <= 0) finish();
    }, [left, running]);

    // In a background tab: one sleeping timer wakes right at the end.
    useEffect(() => {
        if (clock.endsAt === null) return;
        return wakeAt(clock.endsAt + 50, finish);
    }, [clock.endsAt]);

    // While it rings: the sound repeats (in one tab only) and the
    // tab's title flashes, until Stop.
    const ringingHere = clock.ringing && clock.ringTab === TAB_ID;
    useEffect(() => {
        if (!ringingHere) return;
        const title = document.title;
        const { title: words } = alarmWords();
        let flip = false;
        playNotificationSound();
        const cancel: (() => void)[] = [];
        // Each ring sets up the next one with wakeAt, so it keeps its
        // pace in a background tab.
        const ring = () => {
            playNotificationSound();
            flip = !flip;
            document.title = flip ? `⏰ ${words}` : title;
            cancel.push(wakeAt(Date.now() + RING_EVERY_MS, ring));
        };
        document.title = `⏰ ${words}`;
        cancel.push(wakeAt(Date.now() + RING_EVERY_MS, ring));
        return () => {
            cancel.forEach((c) => c());
            document.title = title;
            // Stopped (here, in another tab, or on the pop-up): the
            // computer's notification goes too.
            closeTimerNote?.();
            closeTimerNote = null;
        };
    }, [ringingHere]);
}

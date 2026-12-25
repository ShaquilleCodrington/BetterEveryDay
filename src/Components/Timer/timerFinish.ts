// ======================================================
// timerFinish.ts               (added 2026-12-24 (Shaq))
// ------------------------------------------------------
// What happens when the countdown reaches zero: the sound
// and the "Timer finished" notice. Moved out of TimerPage
// so the timer tab and the floating timer share it.
// ======================================================
import { useEffect } from "react";
import { formatTime } from "./FormatTime";
import { claimFinish, readClock, useTimerClock } from "./timerClock";
import { playNotificationSound } from "../../Data/notificationSound";
import { getNotificationBehaviorSettings } from "../../Data/notificationSettings";

// Fires the "timer finished" notification. Goes through the Electron
// bridge when it's available, otherwise the browser Notification API.
function notifyTimerFinished(originalDuration: number)
{
    const body = originalDuration > 0
        ? `Your ${formatTime(originalDuration)} timer is up.`
        : "Time's up.";

    if (window.electron?.notifyTimerComplete)
    {
        window.electron.notifyTimerComplete({ title: "Timer finished", body });
        return;
    }

    if (typeof Notification === "undefined") return;

    if (Notification.permission === "granted")
    {
        new Notification("Timer finished", { body });
    }
    else if (Notification.permission !== "denied")
    {
        Notification.requestPermission().then(permission => {
            if (permission === "granted") new Notification("Timer finished", { body });
        });
    }
}

// Watches the shared clock and rings once when it runs out. onFlash
// is told when the short "just finished" glow should show.
export function useTimerFinish(onFlash?: (on: boolean) => void)
{
    const { left, running, clock } = useTimerClock();

    useEffect(() => {
        if (!running || left > 0) return;
        const endedAt = clock.endsAt ?? Date.now();
        if (!claimFinish()) return;
        // The app wasn't open when it ended (more than a minute ago):
        // just stop it, don't ring late.
        if (Date.now() - endedAt > 60_000) return;
        const { flashEnabled, osNotificationEnabled } = getNotificationBehaviorSettings();
        onFlash?.(flashEnabled);
        if (osNotificationEnabled) notifyTimerFinished(readClock().duration);
        playNotificationSound();
    }, [left, running, clock.endsAt, onFlash]);
}

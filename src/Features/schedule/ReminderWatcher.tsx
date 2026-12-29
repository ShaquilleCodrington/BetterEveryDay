// ======================================================
// ReminderWatcher.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq, Assignment 5 R&D): the in-app half of the double
// alert, built like a phone alarm: the reminder's words on a card and its
// own sound, ringing until you press Stop (or for one minute), with
// Snooze 5 min.
//
// Browsers can't wake a closed web app at a set time (Chrome dropped its
// Notification Triggers API), so:
//   - while BetterEveryDay is open, one timer sleeps until the next alert
//     (no polling), timed by the real time (Data/trueTime.ts);
//   - anything that went off while it was closed is listed under "While
//     you were away" the next time it opens;
//   - Google Calendar sends the same reminder on its own (useReminders.ts).
// It also offers "Sync now" when reminders are waiting for Google.
// ======================================================

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isTaskDone, type Task } from "../../Data/tasks";
import { alertsBetween, type AlertMoment, type Reminder } from "../../Data/reminders";
import { playReminderSound } from "../../Data/notificationSound";
import { syncTrueTime, trueNow } from "../../Data/trueTime";
import { alarmLabel } from "./schedule";
import { connectGoogleCalendar, googleStatus, useGoogleCalendar } from "../../Services/google/googleCalendar";
// 2026-12-29 (Shaq): the timer and stopwatch ring on the same alarm card.
import { snoozeAlarm, stopAlarm, useTimerClock } from "../../Components/Timer/timerClock";
import { alarmWords } from "../../Components/Timer/timerFinish";
import { wakeAt, wakeIn } from "../../Data/wakeAt";
import { showLinkedNotification } from "../../Data/linkedNotification";

const FIRED_KEY = "bettereveryday:remindersFired"; // key -> when it rang
const SEEN_KEY = "bettereveryday:remindersLastSeen";
const LATE_MS = 60000;      // a timer that wakes up to a minute late still rings
const LOOK_AHEAD_MS = 2 * 24 * 3600 * 1000; // the timer is set for the next alert within 2 days
const MISSED_WINDOW_MS = 3 * 24 * 3600 * 1000; // older than 3 days isn't worth an alert
const RING_EVERY_MS = 5000;  // the alarm repeats its sound...
const RING_FOR_MS = 60000;   // ...for up to a minute, unless stopped
const SNOOZE_MS = 5 * 60000;

type Alert = { key: string; title: string; when: string; minutes: number; reminder: Reminder };

function readFired(): Record<string, number> {
    try { return JSON.parse(localStorage.getItem(FIRED_KEY) || "{}"); } catch { return {}; }
}

function beforeText(minutes: number): string {
    if (minutes === 0) return "now";
    if (minutes < 60) return `in ${minutes} min`;
    if (minutes < 1440) return `in ${minutes / 60} hr`;
    return "tomorrow";
}

// A reminder made for tasks stops once every one of them is done
// (unless it repeats: a weekly reminder keeps going).
function stillWanted(reminder: Reminder, tasks: Task[]): boolean {
    if (reminder.schedule.repeat !== "none") return true;
    const linked = tasks.filter((task) => task.reminderIds?.includes(reminder.id));
    return linked.length === 0 || linked.some((task) => !isTaskDone(task));
}

function toAlert(moment: AlertMoment): Alert {
    return {
        key: moment.key,
        title: moment.reminder.title || "Reminder",
        when: alarmLabel(moment.reminder.schedule),
        minutes: moment.minutes,
        reminder: moment.reminder,
    };
}

export default function ReminderWatcher({ tasks, reminders }: { tasks: Task[]; reminders: Reminder[] }) {
    const [live, setLive] = useState<Alert[]>([]);
    // Close functions of the computer notifications, by alert.
    const noteClosers = useRef<Record<string, () => void>>({});
    const [missed, setMissed] = useState<Alert[]>([]);
    const latest = useRef({ tasks, reminders });
    latest.current = { tasks, reminders };
    // Snoozed alarms: key -> when to ring again.
    const snoozed = useRef<Record<string, { at: number; alert: Alert }>>({});
    const google = useGoogleCalendar();

    // ── Checking ─────────────────────────────────────────────────────
    // 2026-12-12 (Shaq): no polling. One timer sleeps until the next
    // alert and wakes exactly then. It is set again only when something
    // could change the answer: a reminder or task changes, a snooze, or
    // you come back to the tab (a sleeping laptop or a background tab can
    // delay timers, so coming back checks what was missed).
    const lastSeen = useRef(Number(localStorage.getItem(SEEN_KEY)) || trueNow());
    const first = useRef(true);
    const cancelWake = useRef<() => void>(() => {});

    const check = () => {
        cancelWake.current();
        const now = trueNow();
        const fired = readFired();
        const newLive: Alert[] = [];
        const newMissed: Alert[] = [];
        const { tasks: currentTasks, reminders: currentReminders } = latest.current;
        const wanted = currentReminders.filter((reminder) => stillWanted(reminder, currentTasks));

        for (const moment of alertsBetween(wanted, now - MISSED_WINDOW_MS, now)) {
            if (fired[moment.key]) continue;
            fired[moment.key] = now;
            // A reminder made after its time had passed today didn't
            // "go off while you were away".
            if (moment.at < Date.parse(moment.reminder.createdAt)) continue;
            // Due since the last check while the app was open = ring now;
            // before that (app closed) = "While you were away".
            if (!first.current && moment.at >= lastSeen.current - LATE_MS) newLive.push(toAlert(moment));
            else newMissed.push(toAlert(moment));
        }

        for (const [key, snooze] of Object.entries(snoozed.current)) {
            if (snooze.at <= now) {
                newLive.push(snooze.alert);
                delete snoozed.current[key];
            }
        }

        for (const [key, at] of Object.entries(fired)) if (at < now - 2 * MISSED_WINDOW_MS) delete fired[key];
        localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
        localStorage.setItem(SEEN_KEY, String(now));
        lastSeen.current = now;
        first.current = false;

        if (newLive.length) {
            setLive((current) => [...current.filter((a) => !newLive.some((n) => n.key === a.key)), ...newLive]);
            // 2026-12-29 (Shaq): closing the computer's notification also
            // stops the reminder here; Stop or Snooze here closes it.
            for (const a of newLive) {
                noteClosers.current[a.key]?.();
                noteClosers.current[a.key] = showLinkedNotification(a.title, { body: `${a.when} · ${beforeText(a.minutes)}`, tag: a.key },
                    () => { delete noteClosers.current[a.key]; stopRef.current(a.key); });
            }
        }
        if (newMissed.length) {
            // Once per reminder and day, even with several alert times.
            setMissed((current) => {
                const seen = new Set(current.map((a) => `${a.reminder.id}|${a.key.split("|")[1]}`));
                return [...current, ...newMissed.filter((a) => {
                    const id = `${a.reminder.id}|${a.key.split("|")[1]}`;
                    if (seen.has(id)) return false;
                    seen.add(id);
                    return true;
                })];
            });
            playReminderSound(newMissed[0].reminder.sound);
        }

        // Sleep until the next alert (or snooze) in the next two days.
        const next = alertsBetween(wanted, now + 1, now + LOOK_AHEAD_MS).find((m) => !fired[m.key])?.at;
        const snoozeAt = Math.min(...Object.values(snoozed.current).map((x) => x.at));
        const wakeTime = Math.min(next ?? Infinity, snoozeAt);
        // 2026-12-29 (Shaq): wakeAt sleeps in a worker, so it wakes on time
        // in a background tab too (plain timers there can run a minute late).
        if (wakeTime !== Infinity) {
            cancelWake.current = wakeIn(Math.max(0, wakeTime - trueNow()), check);
        }
    };
    const checkRef = useRef(check);
    checkRef.current = check;

    // Measure the real time once, then check; check again on coming back.
    useEffect(() => {
        void syncTrueTime().finally(() => checkRef.current());
        const onVisible = () => {
            if (document.visibilityState !== "visible") return;
            void syncTrueTime().finally(() => checkRef.current());
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => { cancelWake.current(); document.removeEventListener("visibilitychange", onVisible); };
    }, []);

    // A reminder or task changed: the next alert may be different.
    useEffect(() => {
        if (!first.current) checkRef.current();
    }, [reminders, tasks]);

    // ── Ringing ──────────────────────────────────────────────────────
    // While an alarm is on screen its sound repeats, for up to a minute.
    const ringing = live[live.length - 1];
    useEffect(() => {
        if (!ringing) return;
        const started = Date.now();
        playReminderSound(ringing.reminder.sound);
        // 2026-12-29 (Shaq): each ring sets up the next with wakeAt, so the
        // alarm keeps its pace in a background tab.
        let cancel = () => {};
        const ring = () => {
            if (Date.now() - started >= RING_FOR_MS) return;
            playReminderSound(ringing.reminder.sound);
            cancel = wakeAt(Date.now() + RING_EVERY_MS, ring);
        };
        cancel = wakeAt(Date.now() + RING_EVERY_MS, ring);
        return () => cancel();
    }, [ringing?.key]);

    const stop = (key: string) => {
        noteClosers.current[key]?.();
        delete noteClosers.current[key];
        setLive((current) => current.filter((a) => a.key !== key));
    };
    const stopRef = useRef(stop);
    useEffect(() => { stopRef.current = stop; });
    const snooze = (alert: Alert) => {
        snoozed.current[alert.key] = { at: trueNow() + SNOOZE_MS, alert };
        stop(alert.key);
        checkRef.current(); // sets the timer for the snooze
    };

    const pending = google.status === "connected" ? reminders.filter((r) => r.schedule.google && r.schedule.googlePending).length : 0;
    const [syncError, setSyncError] = useState("");

    // 2026-12-29 (Shaq): the timer or stopwatch is ringing.
    const { clock } = useTimerClock();
    const timerAlarm = clock.ringing ? alarmWords() : null;

    if (!live.length && !missed.length && !pending && !timerAlarm) return null;

    // A portal, so no page layout (sidebar, transforms) can clip the cards.
    return createPortal(
        <div className="reminder-stack" role="status" aria-live="polite">
            {missed.length > 0 && (
                <div className="reminder-card reminder-missed">
                    <div className="reminder-head">
                        <strong>While you were away</strong>
                        <button className="reminder-close" aria-label="Dismiss" onClick={() => setMissed([])}>×</button>
                    </div>
                    <ul>
                        {missed.map((a) => <li key={a.key}><span>{a.title}</span><em>{a.when}</em></li>)}
                    </ul>
                </div>
            )}
            {timerAlarm && (
                <div className="reminder-card reminder-alarm">
                    <div className="reminder-head">
                        <strong>{timerAlarm.title}</strong>
                    </div>
                    <p>{timerAlarm.body}</p>
                    <div className="reminder-actions">
                        <button className="btn-primary" onClick={stopAlarm}>Stop</button>
                        <button onClick={() => snoozeAlarm()}>Snooze 5 min</button>
                    </div>
                </div>
            )}
            {live.map((a) => (
                <div key={a.key} className="reminder-card reminder-alarm">
                    <div className="reminder-head">
                        <strong>{a.title}</strong>
                    </div>
                    <p>{a.when} · {beforeText(a.minutes)}</p>
                    {a.reminder.notes && <p className="reminder-notes">{a.reminder.notes}</p>}
                    <div className="reminder-actions">
                        <button className="btn-primary" onClick={() => stop(a.key)}>Stop</button>
                        <button onClick={() => snooze(a)}>Snooze 5 min</button>
                    </div>
                </div>
            ))}
            {pending > 0 && googleStatus() === "connected" && (
                <div className="reminder-card reminder-google">
                    <p>{pending === 1 ? "1 reminder is" : `${pending} reminders are`} waiting to go to Google Calendar.</p>
                    <button onClick={() => { setSyncError(""); connectGoogleCalendar().catch((e: Error) => setSyncError(e.message)); }}>Sync now</button>
                    {syncError && <p className="reminders-warn">{syncError}</p>}
                </div>
            )}
        </div>,
        document.body,
    );
}

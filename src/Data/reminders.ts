// ======================================================
// reminders.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq): a reminder is its own record, like an alarm on a
// phone: the words to show, when it goes off, how it repeats and which
// sound it rings with. Tasks don't carry reminders inside them (they would
// bloat); a task only keeps the ids of the reminders linked to it
// (Task.reminderIds). One reminder can be linked to several tasks, or to
// none (made straight on the Calendar).
//
// Its time uses the same Google-event shape as everything else with a
// time (Features/schedule/schedule.ts), so Google Calendar gets the same
// event: start/end or all day, repeat, notification minutes, busy/free,
// and the notes as the description.
//
// Stored on this device under REMINDERS_STORAGE_KEY and synced with the
// personal snapshot, the same way tasks are.
// ======================================================

import type { NotificationSoundPreset } from "./soundPresets";
import { atTime, nextDay, type Schedule } from "../Features/schedule/schedule";
import { createCalendarDate } from "../Features/Calendar/calendar";

export type Reminder = {
    id: string;
    userId: string | null;
    createdAt: string;
    updatedAt: string;

    title: string;          // the words that show when it goes off
    notes: string;          // Google event description
    day: string;            // "YYYY-MM-DD", the first day it goes off
    schedule: Schedule;     // time, repeat, alert minutes, busy, Google
    sound: NotificationSoundPreset | "";  // "" = the reminder sound in Settings
};

const STORAGE_KEY = "bettereveryday:reminders";
export const REMINDERS_STORAGE_KEY = STORAGE_KEY;

// Same idea as TASKS_CHANGED_EVENT: anything that saves reminders tells
// the rest of the app, so every page shows the same list.
export const REMINDERS_CHANGED_EVENT = "bettereveryday:reminders-changed";


// ======================================================
// Storage
// ======================================================

export function loadReminders(): Reminder[] {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as Reminder[];
    } catch {
        return [];
    }
}

export function saveReminders(reminders: Reminder[]): void {
    const text = JSON.stringify(reminders);

    if (localStorage.getItem(STORAGE_KEY) === text) {
        return;
    }

    localStorage.setItem(STORAGE_KEY, text);
    window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
}

// Adds or replaces one reminder in the SAVED list (never a page's copy),
// stamping updatedAt so sync knows it changed.
export function upsertReminder(reminder: Reminder): Reminder {
    const stamped = { ...reminder, updatedAt: new Date().toISOString() };
    const others = loadReminders().filter((item) => item.id !== reminder.id);

    saveReminders([...others, stamped]);

    return stamped;
}

export function deleteReminder(reminderId: string): void {
    saveReminders(loadReminders().filter((item) => item.id !== reminderId));
}

export function newReminder(title: string, day: string, schedule: Schedule, userId: string | null): Reminder {
    const now = new Date().toISOString();

    return {
        id: crypto.randomUUID(),
        userId,
        createdAt: now,
        updatedAt: now,
        title,
        notes: "",
        day: day || createCalendarDate(new Date()),
        schedule,
        sound: "",
    };
}


// ======================================================
// When it goes off
// ======================================================

// Does a reminder starting on `first` (repeating by `schedule.repeat`)
// fall on `day`? All "YYYY-MM-DD".
export function occursOn(reminder: Reminder, day: string): boolean {
    const first = reminder.day;
    const repeat = reminder.schedule.repeat;

    if (day < first) return false;
    if (day === first) return true;

    const date = atTime(day, "12:00");
    const start = atTime(first, "12:00");

    switch (repeat) {
        case "daily":
            return true;
        case "weekdays":
            return date.getDay() !== 0 && date.getDay() !== 6;
        case "weekly":
            return date.getDay() === start.getDay();
        case "monthly": {
            // The 31st falls on the last day of shorter months.
            const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
            return date.getDate() === Math.min(start.getDate(), last);
        }
        default:
            return false;
    }
}

export type AlertMoment = {
    key: string;        // unique per reminder, day and alert, for "already rang"
    reminder: Reminder;
    day: string;
    at: number;         // ms
    minutes: number;    // minutes before the start
};

// Every alert of every reminder between `from` and `to` (ms). Repeating
// reminders are worked out day by day, so nothing has to be copied ahead.
export function alertsBetween(reminders: Reminder[], from: number, to: number): AlertMoment[] {
    const moments: AlertMoment[] = [];
    // A day before `from` too: a "1 day before" alert falls on the day before.
    let day = createCalendarDate(new Date(from - 2 * 24 * 3600 * 1000));
    const lastDay = createCalendarDate(new Date(to + 2 * 24 * 3600 * 1000));

    while (day <= lastDay) {
        for (const reminder of reminders) {
            if (!occursOn(reminder, day)) continue;

            const s = reminder.schedule;
            const start = atTime(day, s.allDay ? "09:00" : s.start).getTime();

            for (const minutes of s.reminders) {
                const at = start - minutes * 60000;

                if (at >= from && at <= to) {
                    moments.push({ key: `${reminder.id}|${day}|${s.allDay ? "all" : s.start}|${minutes}`, reminder, day, at, minutes });
                }
            }
        }

        day = nextDay(day, "daily") as string;
    }

    return moments.sort((a, b) => a.at - b.at);
}

// The next day (today or later) this reminder goes off, or null.
export function nextOccurrence(reminder: Reminder, today: string = createCalendarDate(new Date())): string | null {
    if (reminder.schedule.repeat === "none") {
        return reminder.day >= today ? reminder.day : null;
    }

    let day = reminder.day > today ? reminder.day : today;

    for (let i = 0; i < 400; i++) {
        if (occursOn(reminder, day)) return day;
        day = nextDay(day, "daily") as string;
    }

    return null;
}


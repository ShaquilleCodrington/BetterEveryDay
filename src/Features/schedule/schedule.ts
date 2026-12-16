// ======================================================
// schedule.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq, Assignment 5 R&D): one time shape, copied from a
// Google Calendar event (start/end or all day, repeat, notification
// minutes, busy/free). Used by:
//   - a task's own time and repeat (Task.schedule; its alert minutes and
//     Google switch stay empty/off: reminders do that)
//   - a reminder (Data/reminders.ts), which uses all of it
// Meetings, bills and day-page blocks can use it later too.
// ======================================================

import { createCalendarDate } from "../Calendar/calendar";

export type Repeat = "none" | "daily" | "weekdays" | "weekly" | "monthly";

export type Schedule = {
    allDay: boolean;
    start: string;          // "HH:MM" (24h); ignored when allDay
    end: string;            // "HH:MM"; empty = 30 minutes after start
    repeat: Repeat;
    reminders: number[];    // minutes before start, e.g. [10, 60]
    busy: boolean;          // Google "Busy" vs "Free"
    google: boolean;        // also write it to Google Calendar
    googleEventId?: string; // set once the event exists
    googlePending?: boolean; // saved while Google was not connected/expired
    spawnedNext?: boolean;  // a repeating task already made its next copy
    repeatAnchor?: string;  // the day this repeat was due (completion moves dueDate)
};

export const REPEAT_LABELS: Record<Repeat, string> = {
    none: "Does not repeat",
    daily: "Every day",
    weekdays: "Every weekday (Mon to Fri)",
    weekly: "Every week",
    monthly: "Every month",
};

export const REMINDER_CHOICES: { minutes: number; label: string }[] = [
    { minutes: 0, label: "At the time" },
    { minutes: 10, label: "10 min before" },
    { minutes: 30, label: "30 min before" },
    { minutes: 60, label: "1 hour before" },
    { minutes: 1440, label: "1 day before" },
];

// A task's time: no alerts and no Google (its reminders do that).
export function defaultSchedule(): Schedule {
    return { allDay: false, start: "09:00", end: "", repeat: "none", reminders: [], busy: true, google: false };
}

// A reminder: rings at the time, also goes to Google Calendar.
export function defaultReminderSchedule(start = "09:00"): Schedule {
    return { allDay: false, start, end: "", repeat: "none", reminders: [0], busy: false, google: true };
}

// Local Date for a "YYYY-MM-DD" day at "HH:MM".
export function atTime(day: string, hhmm: string): Date {
    const [y, m, d] = day.split("-").map(Number);
    const [h, min] = (hhmm || "00:00").split(":").map(Number);
    return new Date(y, (m || 1) - 1, d || 1, h || 0, min || 0, 0, 0);
}

export function endTime(s: Schedule): string {
    if (s.end && s.end > s.start) return s.end;
    const [h, m] = s.start.split(":").map(Number);
    const total = h * 60 + m + 30;
    const hh = Math.min(23, Math.floor(total / 60));
    const mm = hh === 23 && total >= 24 * 60 ? 59 : total % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

// "15:30" -> "3:30 PM", "09:00" -> "9:00 AM".
// 2026-12-16 (Shaq, round 18): always the colon and the minutes, even on
// the hour, and AM/PM in capitals like the rest of the calendar.
function clockLabel(hhmm: string): string {
    const [h, m] = hhmm.split(":").map(Number);
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

// A task's time: "3 pm". 2026-12-15 (Shaq): one time, no "to" time
// (was "3 pm–3:30 pm").
export function timeLabel(s: Schedule | undefined): string {
    if (!s) return "";
    if (s.allDay) return "All day";
    return clockLabel(s.start);
}

// A reminder goes off at one moment, like an alarm: "3 pm".
export function alarmLabel(s: Schedule): string {
    return s.allDay ? "All day" : clockLabel(s.start);
}

// The next day a repeating task falls on, after `day`.
export function nextDay(day: string, repeat: Repeat): string | null {
    if (repeat === "none") return null;
    const d = atTime(day, "12:00");
    if (repeat === "daily") d.setDate(d.getDate() + 1);
    if (repeat === "weekly") d.setDate(d.getDate() + 7);
    if (repeat === "monthly") {
        const want = d.getDate();
        d.setDate(1);
        d.setMonth(d.getMonth() + 1);
        const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        d.setDate(Math.min(want, last));
    }
    if (repeat === "weekdays") {
        do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6);
    }
    return createCalendarDate(d);
}

// Google Calendar RRULE for the same repeat.
export function rrule(repeat: Repeat): string[] | undefined {
    switch (repeat) {
        case "daily": return ["RRULE:FREQ=DAILY"];
        case "weekdays": return ["RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"];
        case "weekly": return ["RRULE:FREQ=WEEKLY"];
        case "monthly": return ["RRULE:FREQ=MONTHLY"];
        default: return undefined;
    }
}

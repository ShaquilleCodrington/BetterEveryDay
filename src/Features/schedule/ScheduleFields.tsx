// ======================================================
// ScheduleFields.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq): the time fields, mirroring the Google Calendar event
// form. Two kinds:
//   kind="task"      a task's own time and repeat (Create/Edit Task).
//                    Off by default, so a task without a time works
//                    exactly as before.
//   kind="reminder"  an alarm: ONE time (or all day), repeat, when it
//                    goes off, and Google Calendar (ReminderPopup).
// 2026-12-12 (Shaq, round 8): the reminder form was too much to set up.
// A reminder now has one time (no "to" time; Google gets a 30-minute
// event), Busy/Free is gone (reminders show as Free in Google), and the
// Google row asks to connect right there instead of pointing to Settings.
// ======================================================

import { type Repeat, type Schedule, REPEAT_LABELS, REMINDER_CHOICES, defaultSchedule } from "./schedule";
import GoogleCalendarRow from "./GoogleCalendarRow";

type Props = {
    kind: "task" | "reminder";
    value: Schedule | undefined;
    onChange: (next: Schedule | undefined) => void;
};

export default function ScheduleFields({ kind, value, onChange }: Props) {
    const isReminder = kind === "reminder";
    const s = value;
    const set = (patch: Partial<Schedule>) => s && onChange({ ...s, ...patch });

    if (!s) {
        return (
            <div className="form-field schedule-fields">
                <button type="button" className="schedule-add" onClick={() => onChange(defaultSchedule())}>
                    + Add a time
                </button>
            </div>
        );
    }

    const toggleReminder = (minutes: number) =>
        set({
            reminders: s.reminders.includes(minutes)
                ? s.reminders.filter((m) => m !== minutes)
                : [...s.reminders, minutes].sort((a, b) => a - b),
        });

    if (isReminder) {
        return (
            <fieldset className="schedule-fields">
                <legend>When</legend>
                <div className="schedule-row">
                    {!s.allDay && (
                        <input type="time" aria-label="Time" value={s.start} onChange={(e) => set({ start: e.target.value, end: "" })} />
                    )}
                    <label className="schedule-check">
                        <input type="checkbox" checked={s.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
                        All day
                    </label>
                    <select aria-label="Repeat" value={s.repeat} onChange={(e) => set({ repeat: e.target.value as Repeat })}>
                        {(Object.keys(REPEAT_LABELS) as Repeat[]).map((r) => (
                            <option key={r} value={r}>{REPEAT_LABELS[r]}</option>
                        ))}
                    </select>
                </div>
                <div className="schedule-row schedule-reminders" role="group" aria-label="Goes off">
                    <span className="schedule-label">Goes off</span>
                    {REMINDER_CHOICES.map((c) => (
                        <button
                            type="button"
                            key={c.minutes}
                            className={s.reminders.includes(c.minutes) ? "schedule-chip is-on" : "schedule-chip"}
                            aria-pressed={s.reminders.includes(c.minutes)}
                            onClick={() => toggleReminder(c.minutes)}
                        >
                            {c.label}
                        </button>
                    ))}
                </div>
                <GoogleCalendarRow checked={s.google} onChange={(google) => set({ google })} />
            </fieldset>
        );
    }

    return (
        <fieldset className="schedule-fields">
            <legend>Time</legend>
            <div className="schedule-row">
                <label className="schedule-check">
                    <input type="checkbox" checked={s.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
                    All day
                </label>
                {!s.allDay && (
                    <>
                        <input type="time" aria-label="Start time" value={s.start} onChange={(e) => set({ start: e.target.value })} />
                        <span className="schedule-to">to</span>
                        <input type="time" aria-label="End time" value={s.end} onChange={(e) => set({ end: e.target.value })} />
                    </>
                )}
            </div>
            <div className="schedule-row">
                <select aria-label="Repeat" value={s.repeat} onChange={(e) => set({ repeat: e.target.value as Repeat })}>
                    {(Object.keys(REPEAT_LABELS) as Repeat[]).map((r) => (
                        <option key={r} value={r}>{REPEAT_LABELS[r]}</option>
                    ))}
                </select>
            </div>
            <button type="button" className="schedule-remove" onClick={() => onChange(undefined)}>Remove time</button>
        </fieldset>
    );
}

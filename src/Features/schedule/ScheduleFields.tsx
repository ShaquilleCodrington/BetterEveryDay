// ======================================================
// ScheduleFields.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq): the time fields, mirroring the Google Calendar event
// form. Two kinds:
//   kind="task"      a task's own time and repeat (Create/Edit Task).
//                    Off by default, so a task without a time works
//                    exactly as before.
//   kind="reminder"  everything: also when it goes off, busy/free and
//                    Google Calendar (ReminderPopup).
// ======================================================

import { type Repeat, type Schedule, REPEAT_LABELS, REMINDER_CHOICES, defaultSchedule } from "./schedule";
import { useGoogleCalendar } from "../../Services/google/googleCalendar";

type Props = {
    kind: "task" | "reminder";
    value: Schedule | undefined;
    onChange: (next: Schedule | undefined) => void;
};

export default function ScheduleFields({ kind, value, onChange }: Props) {
    const isReminder = kind === "reminder";
    const google = useGoogleCalendar();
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

    return (
        <fieldset className="schedule-fields">
            <legend>{isReminder ? "When" : "Time"}</legend>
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
                {isReminder && (
                    <select aria-label="Show as" value={s.busy ? "busy" : "free"} onChange={(e) => set({ busy: e.target.value === "busy" })}>
                        <option value="busy">Busy</option>
                        <option value="free">Free</option>
                    </select>
                )}
            </div>
            {isReminder && (<>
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
            <div className="schedule-row">
                <label className="schedule-check">
                    <input type="checkbox" checked={s.google} onChange={(e) => set({ google: e.target.checked })} />
                    Also add to Google Calendar
                </label>
                <span className="schedule-hint">
                    {google.status === "connected" ? "Connected" : google.status === "unavailable" ? "Not set up on this site yet" : "Connect it in Settings > Notifications"}
                </span>
            </div>
            </>)}
            {!isReminder && (
                <button type="button" className="schedule-remove" onClick={() => onChange(undefined)}>Remove time</button>
            )}
        </fieldset>
    );
}

// ======================================================
// ReminderLinks.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq): the "Reminders" part of the Create/Edit Task popups.
// The task only keeps the ids of its reminders (Task.reminderIds); the
// reminders themselves are their own records, so the task doesn't bloat.
//   + New reminder   opens ReminderPopup, filled in from the task (its
//                    title, due day and time); saved, it is linked
//   Use existing     links a reminder already on your calendar
//   Edit / Unlink    per linked reminder (Unlink keeps the reminder on
//                    the calendar; delete it from its own popup)
// ======================================================

import { useState } from "react";
import { newReminder, nextOccurrence, type Reminder } from "../../Data/reminders";
import { alarmLabel, defaultReminderSchedule } from "./schedule";
import { useReminders } from "./useReminders";
import ReminderPopup from "./ReminderPopup";

type Props = {
    value: string[];
    onChange: (next: string[]) => void;
    // What a new reminder starts with.
    title: string;
    day: string;
    start?: string;
    userId: string | null;
};

export default function ReminderLinks({ value, onChange, title, day, start, userId }: Props) {
    const all = useReminders();
    const [editing, setEditing] = useState<{ reminder: Reminder; isNew: boolean } | null>(null);

    const linked = value
        .map((id) => all.find((reminder) => reminder.id === id))
        .filter((reminder): reminder is Reminder => Boolean(reminder));
    const others = all.filter((reminder) => !value.includes(reminder.id));

    return (
        <fieldset className="schedule-fields reminder-links">
            <legend>Reminders</legend>

            {linked.length === 0 && <p className="schedule-hint">No reminders yet.</p>}

            {linked.map((reminder) => (
                <div key={reminder.id} className="reminder-link">
                    <span className="reminder-link__bell" aria-hidden="true">🔔</span>
                    <span className="reminder-link__text">
                        <b>{reminder.title}</b>
                        <small>
                            {nextOccurrence(reminder) ?? reminder.day} · {alarmLabel(reminder.schedule)}
                            {reminder.schedule.repeat !== "none" && " · repeats"}
                        </small>
                    </span>
                    <button type="button" onClick={() => setEditing({ reminder, isNew: false })}>Edit</button>
                    <button type="button" onClick={() => onChange(value.filter((id) => id !== reminder.id))}>Unlink</button>
                </div>
            ))}

            <div className="schedule-row">
                <button
                    type="button"
                    className="schedule-add"
                    onClick={() => setEditing({ reminder: newReminder(title, day, defaultReminderSchedule(start), userId), isNew: true })}
                >
                    + New reminder
                </button>

                {others.length > 0 && (
                    <select
                        aria-label="Use an existing reminder"
                        value=""
                        onChange={(e) => e.target.value && onChange([...value, e.target.value])}
                    >
                        <option value="">Use existing reminder…</option>
                        {others.map((reminder) => (
                            <option key={reminder.id} value={reminder.id}>
                                {reminder.title} ({alarmLabel(reminder.schedule)}{reminder.schedule.repeat !== "none" ? ", repeats" : ""})
                            </option>
                        ))}
                    </select>
                )}
            </div>

            {editing && (
                <ReminderPopup
                    reminder={editing.reminder}
                    isNew={editing.isNew}
                    onSaved={(saved) => {
                        if (!value.includes(saved.id)) onChange([...value, saved.id]);
                        setEditing(null);
                    }}
                    onDeleted={(id) => {
                        onChange(value.filter((linkedId) => linkedId !== id));
                        setEditing(null);
                    }}
                    onClose={() => setEditing(null)}
                />
            )}
        </fieldset>
    );
}

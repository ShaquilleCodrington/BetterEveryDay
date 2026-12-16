// ======================================================
// ReminderPopup.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq): make or change one reminder, like setting an alarm:
// the words it shows, the day, the time (or all day), repeat, when it
// goes off, the sound it rings with, and whether it also goes to Google
// Calendar.
// 2026-12-12 (Shaq, round 8): simpler. One time, notes folded behind
// "+ Add notes", Google asks to connect inline (GoogleCalendarRow).
// Opened from a task's popup ("+ New reminder", "Edit") and
// from the Calendar ("+ New Reminder", or a reminder on a day).
// ======================================================

import { useState } from "react";
import { createPortal } from "react-dom";
import { deleteReminder, upsertReminder, type Reminder } from "../../Data/reminders";
import { PRESETS, PRESET_LIST, type NotificationSoundPreset } from "../../Data/soundPresets";
import { getReminderPreset, playReminderSound } from "../../Data/notificationSound";
import ScheduleFields from "./ScheduleFields";
import { useConfirmDelete } from "../../Components/ConfirmDialog";
import { DateField } from "../../Components/DateTimeFields";

type Props = {
    reminder: Reminder;
    isNew: boolean;
    onSaved: (saved: Reminder) => void;
    onDeleted?: (reminderId: string) => void;
    onClose: () => void;
};

export default function ReminderPopup({ reminder, isNew, onSaved, onDeleted, onClose }: Props) {
    const [draft, setDraft] = useState<Reminder>(reminder);
    const [showNotes, setShowNotes] = useState(Boolean(reminder.notes));
    const { requestDelete, confirmDialog } = useConfirmDelete();
    const set = (patch: Partial<Reminder>) => setDraft((current) => ({ ...current, ...patch }));

    function handleSave() {
        onSaved(upsertReminder({ ...draft, title: draft.title.trim() || "Reminder" }));
    }

    return createPortal(
        <div className="popup-overlay">
            {confirmDialog}
            <div className="glass-panel popup-window">
                <h2>{isNew ? "New Reminder" : "Edit Reminder"}</h2>

                <div className="form-field">
                    <label>What it says</label>
                    <input
                        value={draft.title}
                        autoFocus
                        placeholder="e.g. Take the chicken out"
                        onChange={(e) => set({ title: e.target.value })}
                    />
                </div>

                <div className="form-field">
                    <label>Day</label>
                    <DateField value={draft.day} onChange={(day) => set({ day })} />
                </div>

                <ScheduleFields
                    kind="reminder"
                    value={draft.schedule}
                    onChange={(schedule) => schedule && set({ schedule })}
                />

                <div className="form-field">
                    <label>Sound</label>
                    <div className="reminder-sound-row">
                        <select
                            aria-label="Sound"
                            value={draft.sound}
                            onChange={(e) => set({ sound: e.target.value as NotificationSoundPreset | "" })}
                        >
                            <option value="">Default ({PRESETS[getReminderPreset()].label})</option>
                            {PRESET_LIST.map((preset) => (
                                <option key={preset} value={preset}>{PRESETS[preset].label}</option>
                            ))}
                        </select>
                        <button type="button" onClick={() => playReminderSound(draft.sound)}>Play</button>
                    </div>
                </div>

                {showNotes ? (
                    <div className="form-field">
                        <label>Notes</label>
                        <textarea
                            rows={2}
                            value={draft.notes}
                            placeholder="Shown under the words, and in Google Calendar"
                            onChange={(e) => set({ notes: e.target.value })}
                        />
                    </div>
                ) : (
                    <button type="button" className="schedule-remove" onClick={() => setShowNotes(true)}>+ Add notes</button>
                )}

                <div className="popup-actions">
                    <button className="btn-primary" onClick={handleSave}>Save</button>
                    <button onClick={onClose}>Cancel</button>
                    {!isNew && onDeleted && (
                        <button
                            className="reminder-delete"
                            onClick={() => requestDelete(`Delete the reminder "${draft.title || "Reminder"}"?`, () => {
                                deleteReminder(draft.id);
                                onDeleted(draft.id);
                            })}
                        >
                            Delete
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
}

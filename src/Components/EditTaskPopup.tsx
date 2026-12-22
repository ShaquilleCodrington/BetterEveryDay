import { useState } from "react";
import { TASK_STATUSES, taskStatusLabel, type Task } from "../Data/tasks";
import ScheduleFields from "../Features/schedule/ScheduleFields";
import ReminderLinks from "../Features/schedule/ReminderLinks";
import type { Schedule } from "../Features/schedule/schedule";
import { createPortal } from "react-dom";
import { DateField } from "./DateTimeFields";
import { moodNames } from "../Data/moods";

type EditTaskPopupProps = {
  task: Task;
  onClose: () => void;
  onSave: (updated: Task) => void;
};

export default function EditTaskPopup({ task, onClose, onSave }: EditTaskPopupProps) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [mood, setMood] = useState(task.mood);
  const [status, setStatus] = useState<string>(taskStatusLabel(task));
  const [priority, setPriority] = useState(task.priority);
  const [dueDate, setDueDate] = useState(task.dueDate);
  const [schedule, setSchedule] = useState<Schedule | undefined>(task.schedule);
  // 2026-12-12: linked reminders (their own records, see Data/reminders.ts).
  const [reminderIds, setReminderIds] = useState<string[]>(task.reminderIds ?? []);

   function handleSave() {
    // 2026-10-18 — Manual completion also records/clears completedAt
    const now = new Date().toISOString();
    const isNowCompleted = status === "Completed";

    onSave({
      ...task,
      title,
      notes,
      mood,
      status,
      priority,
      dueDate,
      // A repeat counts from the day it's due, even if ticked later.
      schedule: schedule && { ...schedule, repeatAnchor: schedule.repeat === "none" ? undefined : dueDate },
      reminderIds,
      completed: isNowCompleted,
      completedAt: isNowCompleted ? task.completedAt ?? now : null,
      // 2026-12-12: setting a done task back is a real reopen (see pickTaskCopy).
      reopenedAt: task.completed && !isNowCompleted ? now : task.reopenedAt ?? null,
      updatedAt: now,
    });
  }

  return createPortal(
    <div className="popup-overlay">
      <div className="glass-panel popup-window">
        <h2>Edit Task</h2>

        <div className="form-field">
          <label>Title</label>
          {/* 2026-12-10: the cursor starts in Title, so a new task can be named straight away. */}
          <input value={title} autoFocus onChange={(e) => setTitle(e.target.value)} />
        </div>

        <div className="form-field">
          <label>Mood</label>
          <select value={mood} onChange={(e) => setMood(e.target.value)}>
            {/* 2026-12-22 (Shaq): every mood, your own ones too (and one
                that was removed, so the task keeps it until changed). */}
            {[...new Set([...moodNames(), mood])].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>

        <div className="form-field">
          <label>Priority</label>
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>

        <div className="form-field">
          <label>Due Date</label>
          <DateField label="Due date" value={dueDate} onChange={setDueDate} />
        </div>

        {/* 2026-12-12: time, repeat and reminders (optional). */}
        <ScheduleFields kind="task" value={schedule} onChange={setSchedule} />
        <ReminderLinks
          value={reminderIds}
          onChange={setReminderIds}
          title={title}
          day={dueDate || new Date().toLocaleDateString("en-CA")}
          start={schedule && !schedule.allDay ? schedule.start : undefined}
          userId={task.userId}
        />

        <div className="form-field">
          <label>Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {/* 2026-12-12: the one shared status list. */}
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="form-field">
          <label>Notes</label>
          <textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <div className="popup-actions">
          <button className="btn-primary" onClick={handleSave}>Save Changes</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
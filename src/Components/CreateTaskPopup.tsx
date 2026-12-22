import { createPortal } from "react-dom";
import { useState } from "react";
import type { Task } from "../Data/tasks";
import ScheduleFields from "../Features/schedule/ScheduleFields";
import ReminderLinks from "../Features/schedule/ReminderLinks";
import type { Schedule } from "../Features/schedule/schedule";
import { useAuthConnector } from "../Services/firebase/connector";
import { TASK_STATUSES } from "../Data/tasks";
import { DateField } from "./DateTimeFields";
import { moodNames } from "../Data/moods";

type CreateTaskPopupProps = {
  onClose: () => void;
  onCreate: (task: Task) => void;
  // 2026-10-18 — Optional starting due date (used when creating from the calendar)
  initialDueDate?: string;
  // 2026-12-14 (Shaq): made from an hour of the calendar's hour view.
  initialSchedule?: Schedule;
  // 2026-12-22: made from a mood's page.
  initialMood?: string;
};

export default function CreateTaskPopup({ onClose, onCreate, initialDueDate, initialSchedule, initialMood }: CreateTaskPopupProps)
{ const  currentUser  = useAuthConnector();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [mood, setMood] = useState(initialMood ?? "Focused");
  const [status, setStatus] = useState("Not Started");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState(initialDueDate ?? "");
  const [schedule, setSchedule] = useState<Schedule | undefined>(initialSchedule);
  // 2026-12-12: linked reminders (their own records, see Data/reminders.ts).
  const [reminderIds, setReminderIds] = useState<string[]>([]);
  
  function handleSubmit() {
   // ====================================================== // 2026-08-18 — State Convergence // ------------------------------------------------------ //
   //  Establish Task ownership at the creation boundary. 
   // // Guest-created Tasks use null. 
   // // Authenticated Tasks use the Firebase user's UID. 
   // // ======================================================

   const userId = currentUser?.uid ?? null;
   const now = new Date().toISOString();
   // 2026-12-12: a time needs a day; with no due date it falls on today.
   const day = schedule && !dueDate ? new Date().toLocaleDateString("en-CA") : dueDate;
   const newTask = 
   { 
      id: crypto.randomUUID(),
      userId,
      createdAt: now, 
      updatedAt: now, 
      title,
      notes,
      mood,
      status,
      priority,
      dueDate: day,
      checklist: [],
      ...(schedule ? { schedule: { ...schedule, repeatAnchor: schedule.repeat === "none" ? undefined : day } } : {}),
      ...(reminderIds.length ? { reminderIds } : {}),
      completedAt: status === "Completed" ? now : null,
      completed: status === "Completed",
    };
    onCreate(newTask);
  }

  // 2026-12-12 (Shaq): drawn on top of the whole window, so it is always
    // in view, wherever the page is scrolled to.
    return createPortal((
    <div className="popup-overlay">
      <div className="glass-panel popup-window">
        <h2>Create New Task</h2>

        <div className="form-field">
          <label>Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <div className="form-field">
          <label>Mood</label>
          <select value={mood} onChange={(e) => setMood(e.target.value)}>
            {/* 2026-12-22 (Shaq): every mood, your own ones too. */}
            {moodNames().map((m) => <option key={m} value={m}>{m}</option>)}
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
          userId={currentUser?.uid ?? null}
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
          <button className="btn-primary" onClick={handleSubmit}>Create Task</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  ), document.body);
}

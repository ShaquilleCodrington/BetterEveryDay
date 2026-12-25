// ======================================================
// TaskPicker.tsx           (added 2026-12-23)
// ------------------------------------------------------
// 2026-12-23 (Shaq): "+ Add Task" on a notebook or journey page. One
// picker for both (it was written out twice). So you don't scroll
// through everything: a search box, only your open tasks at first
// ("Show completed" brings the done ones back), soonest due date first,
// and each task's due date under its name. Tasks with no due date go last.
// ======================================================
import { useState } from "react";
import type { Task } from "../Data/tasks";
import { isTaskDone } from "../Data/tasks";
import { sortTasksByDueDate } from "../Data/taskSorting";
import SearchBox, { matchesText } from "./SearchBox";

// "Wed, Dec 23" (and the year when it isn't this year).
function dueText(due: string): string {
    const day = new Date(`${due.slice(0, 10)}T12:00:00`);
    if (Number.isNaN(day.getTime())) return due;
    const sameYear = day.getFullYear() === new Date().getFullYear();
    return day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

export default function TaskPicker({ tasks, onPick, onClose, smoothScroll = true }: {
    tasks: Task[];
    onPick: (taskId: string) => void;
    onClose: () => void;
    smoothScroll?: boolean;
}) {
    const [search, setSearch] = useState("");
    const [showCompleted, setShowCompleted] = useState(false);
    const doneCount = tasks.filter(isTaskDone).length;
    const shown = sortTasksByDueDate(tasks.filter((task) =>
        (showCompleted || !isTaskDone(task)) && matchesText(search, task.title)));
    const today = new Date().toISOString().slice(0, 10);

    return (
        <div className={`task-picker popover-panel${smoothScroll ? "" : " no-motion"}`}>
            <div className="task-picker__head">
                <h4>Select Task</h4>
                <SearchBox value={search} onChange={setSearch} placeholder="Search your tasks" label="Search your tasks" />
                <label className="task-picker__toggle">
                    <input type="checkbox" checked={showCompleted} onChange={(e) => setShowCompleted(e.target.checked)} />
                    Show completed{doneCount > 0 ? ` (${doneCount})` : ""}
                </label>
            </div>
            <div className="task-picker__list">
                {tasks.length === 0 ? (
                    <div className="task-picker__empty">No tasks available.</div>
                ) : shown.length === 0 ? (
                    <div className="task-picker__empty">
                        {search.trim() ? "No task matches that search." : "No open tasks. Tick Show completed to see the rest."}
                    </div>
                ) : (
                    shown.map((task) => {
                        const done = isTaskDone(task);
                        const late = !done && task.dueDate && task.dueDate.slice(0, 10) < today;
                        return (
                            <button key={task.id} type="button" className={`task-picker__row${done ? " task-picker__row--done" : ""}`}
                                onClick={() => onPick(task.id)}>
                                <span className="task-picker__title">{task.title || "Untitled task"}</span>
                                {task.dueDate && (
                                    <span className={`task-picker__due${late ? " task-picker__due--late" : ""}`}>
                                        {done ? "Done · " : late ? "Overdue · " : "Due "}{dueText(task.dueDate)}
                                    </span>
                                )}
                            </button>
                        );
                    })
                )}
            </div>
            <div className="task-picker__foot">
                <button type="button" onClick={onClose}>Close</button>
            </div>
        </div>
    );
}

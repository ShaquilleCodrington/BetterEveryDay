import TaskCard from "../Components/TaskCard";
import { useEffect, useState } from "react";
import CreateTaskPopup from "../Components/CreateTaskPopup";
import EditTaskPopup from "../Components/EditTaskPopup";
import SortControl from "../Components/SortControl";
import type { SortDirection } from "../Components/SortControl";
import SearchBox, { matchesText } from "../Components/SearchBox";
import { useOutletContext } from "react-router-dom";
import { isTaskDone, patchTask, type Task, type TaskOutletContext } from "../Data/tasks";
import
{
    sortTasksByTitle,
    sortTasksByDueDate,
    sortTasksByPriority,
    sortTasksByStatus,
    sortTasksByCompleted,
}
from "../Data/taskSorting";

const TASK_LIST_VIEW_KEY = "bettereveryday:taskListView";

function readTaskListView(): { field: string; direction: SortDirection; showDone: boolean } {
  try {
    const data = JSON.parse(localStorage.getItem(TASK_LIST_VIEW_KEY) || "null");
    if (data && typeof data.field === "string") return { field: data.field, direction: data.direction === "desc" ? "desc" : "asc", showDone: !!data.showDone };
  } catch { /* fall back to the default */ }
  return { field: "dueDate", direction: "asc", showDone: false };
}

export default function TaskListPage() {

    // 2026-10-18 — Backfill createdAt and carry incomplete tasks forward on load
    // 2026-10-18 — Tasks come from the shared owner (MainLayout);
  // this page keeps only its own UI state
  const {
    tasks,
    onCreateTask,
    onEditTask,
    onDeleteTask,
    onChecklistChange,
  } = useOutletContext<TaskOutletContext>();

  const [showCreateTaskPopup, setShowCreateTaskPopup] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  // 2026-12-16 (Shaq): by default you see what's left to do, soonest due
  // first; done tasks are hidden until you ask for them. Your choice is
  // remembered on this device.
  const saved = readTaskListView();
  const [sortField, setSortField] =
    useState(saved.field);

  const [sortDirection, setSortDirection] =
      useState<SortDirection>(saved.direction);

  const [showDone, setShowDone] = useState(saved.showDone);

  useEffect(() => {
    localStorage.setItem(TASK_LIST_VIEW_KEY, JSON.stringify({ field: sortField, direction: sortDirection, showDone }));
  }, [sortField, sortDirection, showDone]);

  const doneCount = tasks.filter(isTaskDone).length;
  // 2026-12-22 (Shaq): the same search box as Open groups, My Nodes and Chat.
  const [search, setSearch] = useState("");
  const shownTasks = (showDone ? tasks : tasks.filter((task) => !isTaskDone(task)))
      .filter((task) => matchesText(search, task.title, task.notes, task.mood, ...(task.checklist ?? []).map((item) => item.text)));

  const sortFieldOptions =
  [
      { value: "title", label: "Title" },
      { value: "dueDate", label: "Due Date" },
      { value: "priority", label: "Priority" },
      { value: "status", label: "Status" },
      { value: "completed", label: "Completed" },
  ];

  function getSortedTasks()
  {
      switch (sortField)
      {
          case "title":
              return sortTasksByTitle(shownTasks, sortDirection);

          case "priority":
              return sortTasksByPriority(shownTasks, sortDirection);

          case "status":
              return sortTasksByStatus(shownTasks, sortDirection);

          case "completed":
              return sortTasksByCompleted(shownTasks, sortDirection);

          case "dueDate":
          default:
              return sortTasksByDueDate(shownTasks, sortDirection);
      }
  }

  const sortedTasks =
      getSortedTasks();

    function handleCreateTask(newTask: Task) {
    onCreateTask(newTask);
    setShowCreateTaskPopup(false);
  }

  function handleEditTask(updated: Task) {
    onEditTask(updated);
    setEditingTask(null);
  }


  return (
    <div>
      <div className="task-list-header">
    <h1>Task List</h1>

    <div style={{ display: "flex", gap: "8px" }}>
        <button onClick={() => setShowCreateTaskPopup(true)}>
          + Create New Task</button>

        <SortControl
            fields={sortFieldOptions}
            currentField={sortField}
            currentDirection={sortDirection}
            onChange={(field, direction) =>
            {
                setSortField(field);
                setSortDirection(direction);
            }}
        />
        <button type="button" aria-pressed={showDone} onClick={() => setShowDone(!showDone)}>
          {showDone ? "Hide done" : `Show done (${doneCount})`}
        </button>
    </div>
</div>

      {showCreateTaskPopup &&
        <CreateTaskPopup onCreate={handleCreateTask}
          onClose={() => setShowCreateTaskPopup(false)} />
      }

      {editingTask &&
        <EditTaskPopup
          task={editingTask}
          onSave={handleEditTask}
          onClose={() => setEditingTask(null)}
        />
      }

      <SearchBox value={search} onChange={setSearch} placeholder="Search tasks" label="Search tasks" />

      <div className="section-heading">{showDone ? "All Tasks" : "To do"}</div>
      {sortedTasks.length === 0 && search.trim() !== "" && (
        <p className="business-muted">No task matches that search.</p>
      )}
      {sortedTasks.length === 0 && search.trim() === "" && (
        <p className="business-muted">{doneCount > 0 ? "Everything here is done. Press Show done to see it." : "No tasks yet."}</p>
      )}
      <div>
        {sortedTasks.map((task) =>
          <TaskCard key={task.id}
            {...task}
            // 2026-12-20 (Shaq): change the task right on its card, like in a notebook.
            onFieldChange={(patch) => onEditTask(patchTask(task, patch))}
            onDelete={() => onDeleteTask(task.id)}
            onEdit={() => setEditingTask(task)}
            onChecklistChange={(items) =>
              onChecklistChange(task.id, items)}
          />
        )}
      </div>
    </div>
  );
}

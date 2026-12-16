// ======================================================
// taskStorage.ts
// ------------------------------------------------------
// Central location for reading and writing task data.
//
// Every page (Focus, Planning, Recharge, Congruence,
// Dashboard, Task List) should use these functions
// instead of calling localStorage directly.
// ======================================================
import { sortTasksByDueDate } from "./taskSorting";
import { isTaskDone, type Task } from "./tasks";

{/* Storage Key */}
const STORAGE_KEY = "tasks";
export const TASKS_STORAGE_KEY = STORAGE_KEY;

//Repairs older Tasks so every Task has an explicit
//userId field.
export function repairTask(task: Task): Task {

     const now = new Date().toISOString();

    return {
        ...task,
        userId: task.userId ?? null,
        createdAt: task.createdAt ?? now,
        updatedAt: task.updatedAt ?? now,
        completedAt: task.completedAt ?? null,
    };
}

{/* Loads Tasks from localStorage */}
export function loadTasks(): Task[] {

    const savedTasks = localStorage.getItem(STORAGE_KEY);

    if (!savedTasks) {
        return [];
    }

    const tasks: Task[] = JSON.parse(savedTasks);


    const seenIds = new Set<string>();
    let needsRepair = false;

    const repairedTasks = tasks.map((task) => {

        let repairedTask = task;

        // ----------------------------------------------
        // Repair missing or duplicate Task IDs
        // ----------------------------------------------

        if (!task.id || seenIds.has(task.id)) {
            needsRepair = true;

            repairedTask = {
                ...repairedTask,
                id: crypto.randomUUID(),
            };
        }

        seenIds.add(repairedTask.id);

        // ----------------------------------------------
        // Repair missing userId
        // ----------------------------------------------

        if ( repairedTask.userId === undefined ||
            repairedTask.createdAt === undefined ||
            repairedTask.updatedAt === undefined ||
            repairedTask.completedAt === undefined
       ) {
            needsRepair = true;

            repairedTask = repairTask(repairedTask);
        }

        return repairedTask;
    });


    // ==================================================
    // Persist repairs immediately.
    //
    // This means once an older Task is loaded, the
    // local copy is upgraded and future reads already
    // contain userId.
    // ==================================================

    if (needsRepair) {
        saveTasks(repairedTasks);
    }

    return repairedTasks;
}



{/* Saves task */}

// 2026-12-11: notebook and journey pages keep their own copy of the
// tasks. When anything saves a different list, this tells the rest of
// the app (App.tsx re-reads), so a task made on a page shows on the
// Calendar and Task List straight away and is never saved over.
export const TASKS_CHANGED_EVENT = "bettereveryday:tasks-changed";

export function saveTasks(tasks: Task[]): void 
{
    const text = JSON.stringify(tasks);

    if (localStorage.getItem(STORAGE_KEY) === text)
    {
        return;
    }

    localStorage.setItem(STORAGE_KEY, text);
    window.dispatchEvent(new Event(TASKS_CHANGED_EVENT));
}


{/* // Loads the current tasks,
// appends the new task,
// then saves everything.*/}

export function addTask(newTask: Task): void
{
    const tasks = loadTasks();
    tasks.push(newTask);
    saveTasks(tasks);
}

{/* / Update Task
// ------------------------------------------------------
// Finds a task by ID and replaces it.*/}

export function updateTask(updatedTask: Task): void
{
    const tasks = loadTasks();

    const updatedTasks = tasks.map((task) =>
        task.id === updatedTask.id
            ? {
                ...updatedTask,
                createdAt: task.createdAt,
                updatedAt: new Date().toISOString(),
            }
            : task
    );

    saveTasks(updatedTasks);
}

{/* Delete Task
// ------------------------------------------------------
// Removes a task by ID.*/}

export function deleteTask(taskId: string): void
{
    const tasks = loadTasks();

    const updatedTasks = tasks.filter(task => task.id !== taskId);

    saveTasks(updatedTasks);
}

{/* Clear All Tasks */}

export function clearTasks(): void
{
    localStorage.removeItem(STORAGE_KEY);
}

///helper functions

//get mood specfic task
export function getTasksByMood(mood: string): Task[]
{
    return loadTasks().filter(task => task.mood === mood);
}

//get number of mood specfic task
export function getTaskCountByMood( mood: string ): number
{
    return getTasksByMood(mood).length;
}

/**
 * Returns a new array sorted by due date.
 * Tasks without a due date are placed at the end.
 */




/**
 * Returns the top N upcoming tasks sorted by due date.
 * Defaults to the first task.
 */

export function getUpcomingTasks(
    task: Task[],
    count: number = 1,
    includeCompleted: boolean = false
): Task[] {

    const filtered = 
        // 2026-12-16: "done" by any signal (flag, status or a fully ticked list).
        includeCompleted ? task : task.filter(task => !isTaskDone(task));

        return sortTasksByDueDate(filtered).slice(0, count);
}

/**
 * Returns the title of the next upcoming task.
 * Returns a default message if no tasks exist.
 */

export function getUpcomingTaskTitle(
    task: Task[],
    ): string
    {
        const nextTask =  getUpcomingTasks(task,)[0];
        return nextTask ? nextTask.title : "No Upcoming Task";

    }

// 2026-12-16 (Shaq): Congruence's "Last Session" is the task you worked on
// last (the one changed most recently), not the next one due.
export function getLastWorkedTaskTitle(tasks: Task[]): string {
    const last = [...tasks]
        .filter(task => task.updatedAt)
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))[0];
    return last ? last.title : "Nothing yet";
}



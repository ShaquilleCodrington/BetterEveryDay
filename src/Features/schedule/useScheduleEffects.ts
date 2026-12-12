// ======================================================
// useScheduleEffects.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq, Assignment 5 R&D): runs in the one place that owns
// tasks (MainLayout), after every change, whichever page made it
// (Task List, Calendar, a notebook's task block...):
//   Repeating tasks: when one is done, its next copy is made on the next
//   day it falls on. It keeps the same time and the same linked
//   reminders. (Google Calendar now follows reminders, not tasks:
//   useReminders.ts.)
// ======================================================

import { useEffect, type Dispatch, type SetStateAction } from "react";
import { isTaskDone, type Task } from "../../Data/tasks";
import { nextDay } from "./schedule";

export function spawnNext(task: Task): Task | null {
    const s = task.schedule;
    if (!s || s.repeat === "none" || s.spawnedNext || !isTaskDone(task)) return null;
    // The day it was due, not the day it was ticked (completion moves dueDate).
    const from = s.repeatAnchor ?? task.dueDate;
    const day = nextDay(from, s.repeat);
    if (!day) return null;
    const now = new Date().toISOString();
    return {
        ...task,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
        completed: false,
        completedAt: null,
        reopenedAt: null,
        status: "Not Started",
        dueDate: day,
        checklist: task.checklist.map((c) => ({ ...c, checked: false })),
        schedule: { ...s, spawnedNext: false, repeatAnchor: day },
    };
}

export function useScheduleEffects(tasks: Task[], setTasks: Dispatch<SetStateAction<Task[]>>) {
    useEffect(() => {
        const copies: Task[] = [];
        const doneIds = new Set<string>();
        for (const t of tasks) {
            const next = spawnNext(t);
            if (next) { copies.push(next); doneIds.add(t.id); }
        }
        if (copies.length === 0) return;
        setTasks((current) => [
            ...copies,
            ...current.map((t) => (doneIds.has(t.id) && t.schedule ? { ...t, schedule: { ...t.schedule, spawnedNext: true } } : t)),
        ]);
    }, [tasks, setTasks]);
}

// ======================================================
// useSharedTaskSync.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq, Assignment 5 R&D): keeps a task you shared and your
// own copy of it the same, both ways, while you're signed in:
//   - a teammate changes its status or ticks its checklist -> your task
//     changes too (and so it shows that way on your Calendar, Task List
//     and notebook pages);
//   - you change your task -> the shared copy follows.
// The newer change wins (updatedAt).
// ======================================================

import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import type { User } from "firebase/auth";
import { database } from "../../Services/firebase/config";
import { applyChecklistChange, settleCompletedTask, type Task } from "../../Data/tasks";
import { loadBusiness } from "./businessStorage";
import { taskSnapshot, updateSharedContent, type SharedItem } from "./sharedItems";

export function useSharedTaskSync(tasks: Task[], setTasks: Dispatch<SetStateAction<Task[]>>, user: User | null) {
    const shared = useRef<Map<string, SharedItem>>(new Map()); // by sourceId
    const businessId = user ? loadBusiness()?.id ?? null : null;

    // Teammates' changes -> my tasks.
    useEffect(() => {
        if (!user || !businessId) return;
        const q = query(collection(database, "businesses", businessId, "shared"), where("ownerUid", "==", user.uid), where("kind", "==", "task"));
        return onSnapshot(q, (snap) => {
            const map = new Map<string, SharedItem>();
            for (const d of snap.docs) {
                const item = { id: d.id, ...(d.data() as Omit<SharedItem, "id">) };
                map.set(item.sourceId, item);
            }
            shared.current = map;
            setTasks((current) => current.map((t) => {
                const item = map.get(t.id);
                if (!item?.task || item.updatedBy === user.uid || item.updatedAt <= t.updatedAt) return t;
                let next: Task = { ...t, status: item.task.status, updatedAt: item.updatedAt };
                next = applyChecklistChange(next, item.task.checklist);
                if (item.task.status === "Completed") next = settleCompletedTask({ ...next, completed: false });
                else next = { ...next, completed: false, completedAt: null };
                return { ...next, updatedAt: item.updatedAt };
            }));
        }, () => { /* not in a shared space, or offline */ });
    }, [user?.uid, businessId, setTasks]);

    // My changes -> the shared copy.
    useEffect(() => {
        if (!user || !businessId) return;
        for (const t of tasks) {
            const item = shared.current.get(t.id);
            if (!item?.task || t.updatedAt <= item.updatedAt) continue;
            const snap = taskSnapshot(t);
            if (JSON.stringify(snap) === JSON.stringify(item.task) && t.title === item.title) continue;
            void updateSharedContent(businessId, item.id, { task: snap, title: t.title }).catch(() => {});
        }
    }, [tasks, user?.uid, businessId]);
}

// ======================================================
// MoodPage.tsx                   (added 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): the task page for the Teams mood and for every mood
// you add on the Congruence page (/congruence/<mood>). Same as the Focus,
// Planning and Recharge pages: that mood's tasks, made and changed right
// here.
//
// The Teams mood also lists every task of yours that you've shared in a
// team or business, whatever its mood, labelled with where it's shared.
// ======================================================

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import TaskCard from "../Components/TaskCard";
import EditTaskPopup from "../Components/EditTaskPopup";
import CreateTaskPopup from "../Components/CreateTaskPopup";
import type { ChecklistItem } from "../Components/Checklist";
import { applyChecklistChange, patchTask, type Task } from "../Data/tasks";
import { addTask, deleteTask, getTasksByMood, loadTasks, updateTask } from "../Data/taskStorage";
import { TEAMS_MOOD, findMood } from "../Data/moods";
import { useMyTeams } from "../Features/business/myTeams";
import { auth, database } from "../Services/firebase/config";

// Your tasks shared in any of your teams: task id -> team names.
function useMySharedTasks(enabled: boolean): Record<string, string[]> {
    const teams = useMyTeams();
    const uid = auth.currentUser?.uid ?? null;
    const [where_, setWhere] = useState<Record<string, string[]>>({});
    const teamKey = teams.map((t) => t.id).join(",");
    useEffect(() => {
        if (!enabled || !uid || teams.length === 0) { setWhere({}); return; }
        let stop = false;
        void Promise.all(teams.map(async (team) => {
            const snap = await getDocs(query(
                collection(database, "businesses", team.id, "shared"),
                where("ownerUid", "==", uid),
                where("kind", "==", "task"),
            )).catch(() => null);
            return { name: team.name, ids: snap ? snap.docs.map((d) => String(d.data().sourceId ?? "")) : [] };
        })).then((found) => {
            if (stop) return;
            const map: Record<string, string[]> = {};
            for (const { name, ids } of found) for (const id of ids) if (id) map[id] = [...(map[id] ?? []), name];
            setWhere(map);
        });
        return () => { stop = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, uid, teamKey]);
    return where_;
}

export default function MoodPage() {
    const { mood: raw = "" } = useParams<{ mood: string }>();
    const mood = findMood(decodeURIComponent(raw));
    const name = mood?.name ?? decodeURIComponent(raw);
    const isTeams = name === TEAMS_MOOD;

    const [tasks, setTasks] = useState<Task[]>([]);
    const [creating, setCreating] = useState(false);
    const [editing, setEditing] = useState<Task | null>(null);
    const sharedIn = useMySharedTasks(isTeams);

    function refresh() {
        const own = getTasksByMood(name);
        if (!isTeams) { setTasks(own); return; }
        const ids = new Set(own.map((t) => t.id));
        const shared = loadTasks().filter((t) => sharedIn[t.id] && !ids.has(t.id));
        setTasks([...own, ...shared]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(refresh, [name, sharedIn]);

    // Being on the page puts you in its mood (and its look).
    useEffect(() => {
        if (!mood || localStorage.getItem("active-mood") === mood.name) return;
        localStorage.setItem("active-mood", mood.name);
        window.dispatchEvent(new CustomEvent("mood-change"));
    }, [mood]);

    if (!mood) {
        return (
            <div>
                <h1>Mood not found</h1>
                <p>There's no mood called "{name}" on this device. <Link to="/congruence">Back to Congruence</Link></p>
            </div>
        );
    }

    function save(task: Task) { updateTask(task); refresh(); }
    function checklist(task: Task, items: ChecklistItem[]) { save(applyChecklistChange(task, items)); }

    return (
        <div>
            <h1>{isTeams ? "Teams" : mood.name}</h1>
            <p>{isTeams
                ? "Every task you've put in the Teams mood, plus every task of yours that's shared in one of your teams or businesses."
                : mood.description || `Tasks you've put in the ${mood.name} mood.`}</p>
            <hr />
            <h2>{mood.name} tasks</h2>
            <button onClick={() => setCreating(true)}>+ Create New Task</button>
            {creating && (
                <CreateTaskPopup
                    initialMood={mood.name}
                    onCreate={(t) => { addTask(t); setCreating(false); refresh(); }}
                    onClose={() => setCreating(false)}
                />
            )}
            {tasks.length === 0 ? (
                <p>{isTeams ? "No team tasks yet. Put a task in the Teams mood, or share one in a team." : `No ${mood.name} tasks yet.`}</p>
            ) : (
                tasks.map((task) => (
                    <div key={task.id} className="mood-task">
                        {sharedIn[task.id] && (
                            <div className="mood-task__where">Shared in {sharedIn[task.id].join(", ")}</div>
                        )}
                        <TaskCard
                            {...task}
                            onFieldChange={(patch) => save(patchTask(task, patch))}
                            onEdit={() => setEditing(task)}
                            onDelete={() => { deleteTask(task.id); refresh(); }}
                            onChecklistChange={(items) => checklist(task, items)}
                        />
                    </div>
                ))
            )}
            {editing && (
                <EditTaskPopup
                    task={editing}
                    onSave={(t) => { save(t); setEditing(null); }}
                    onClose={() => { setEditing(null); refresh(); }}
                />
            )}
        </div>
    );
}

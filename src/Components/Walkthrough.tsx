// ======================================================
// Walkthrough.tsx               (added 2026-12-11)
// ------------------------------------------------------
// First-time walkthrough (Shaq, Dec 11): the person clicks
// the real buttons while a small card says what to do and a
// ring shows where. Five steps: open the Notebook, make a
// page, add a task, name it and give it a due date, see it
// on the Calendar. Skip is always there. Nothing after the
// Calendar for now; a Business walkthrough comes later.
//
// Shows once per device (guest or signed in). "Replay the
// walkthrough" on the Help page starts it again.
// ======================================================

import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { loadPages } from "../Features/notes/storage/notebookStorage";
import { loadTasks } from "../Data/taskStorage";

const DONE_KEY = "bettereveryday:walkthrough";
export const REPLAY_WALKTHROUGH_EVENT = "bettereveryday:walkthrough-replay";

export function replayWalkthrough() {
    localStorage.removeItem(DONE_KEY);
    window.dispatchEvent(new Event(REPLAY_WALKTHROUGH_EVENT));
}

interface Baseline {
    pages: number;
    taskIds: Set<string>;
}

interface Step {
    title: string;
    text: string;
    // Where the ring goes: the first match that is on screen.
    targets: Array<{ selector: string; text?: string }>;
    done: (path: string, base: Baseline) => boolean;
}

const newTask = (base: Baseline) => loadTasks().find((task) => !base.taskIds.has(task.id));

const STEPS: Step[] = [
    {
        title: "Open the Notebook",
        text: "Your notes, plans and tasks live on pages. Click Notebook to open it.",
        targets: [
            { selector: ".sidebar-nav a[href='#/notebook']" },
            { selector: ".focus-tabs a[href='#/notebook']" },
        ],
        done: (path) => path === "/notebook",
    },
    {
        title: "Make a page",
        text: "Open any notebook and press + New Page. (Or make your own notebook first with + New Notebook.)",
        targets: [
            { selector: "button", text: "+ New Page" },
            { selector: "button", text: "+ New Notebook" },
        ],
        done: (_path, base) => loadPages().length > base.pages,
    },
    {
        title: "Add a task",
        text: "Press + Create New Task. A task card goes on your page right away.",
        targets: [{ selector: "button", text: "+ Create New Task" }],
        done: (_path, base) => newTask(base) !== undefined,
    },
    {
        title: "Name it and pick a day",
        text: "Give the task a title and a due date. You can do it in the box that opened, or right on the card.",
        targets: [
            { selector: ".popup-window input" },
            { selector: ".task-chip__field--title" },
        ],
        done: (_path, base) => {
            const task = newTask(base);
            return !!task && task.title.trim() !== "" && task.dueDate !== "";
        },
    },
    // 2026-12-12 (Shaq): people didn't know a card opens. Edit, Remove
    // from Page and Delete are inside.
    {
        title: "Open the card",
        text: "Press More on the card. It opens the task's notes and its Edit, Remove from Page and Delete buttons.",
        targets: [{ selector: ".task-card-toggle" }],
        done: () => document.querySelector(".task-card-toggle[aria-expanded='true']") !== null,
    },
    {
        title: "See it on your Calendar",
        text: "The same task is already on your Calendar. Click Calendar to find it on its day.",
        targets: [
            { selector: ".sidebar-nav a[href='#/calendar']" },
            { selector: ".focus-tabs a[href='#/calendar']" },
        ],
        done: (path) => path === "/calendar",
    },
];

function findTarget(step: Step): DOMRect | null {
    for (const target of step.targets) {
        const found = [...document.querySelectorAll<HTMLElement>(target.selector)].find((element) =>
            (!target.text || element.textContent?.trim() === target.text) &&
            element.getClientRects().length > 0);
        if (found) {
            const rect = found.getBoundingClientRect();
            if (rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight) return rect;
        }
    }
    return null;
}

const baselineNow = (): Baseline => ({
    pages: loadPages().length,
    taskIds: new Set(loadTasks().map((task) => task.id)),
});

export default function Walkthrough() {
    const path = useLocation().pathname;
    const [active, setActive] = useState(() => localStorage.getItem(DONE_KEY) === null);
    const [index, setIndex] = useState(0);
    const [ring, setRing] = useState<DOMRect | null>(null);
    const base = useRef<Baseline>(baselineNow());
    const pathRef = useRef(path);
    pathRef.current = path;

    useEffect(() => {
        const replay = () => {
            base.current = baselineNow();
            setIndex(0);
            setActive(true);
        };
        window.addEventListener(REPLAY_WALKTHROUGH_EVENT, replay);
        return () => window.removeEventListener(REPLAY_WALKTHROUGH_EVENT, replay);
    }, []);

    // Checks a few times a second whether the step is done, and where
    // its button is now (pages scroll, panels open and close).
    useEffect(() => {
        if (!active || index >= STEPS.length) {
            setRing(null);
            return;
        }
        const step = STEPS[index];
        const tick = () => {
            if (step.done(pathRef.current, base.current)) {
                // The new page and task count from here on.
                if (index < 2) base.current = { ...baselineNow(), taskIds: base.current.taskIds };
                setIndex((current) => current + 1);
                return;
            }
            setRing(findTarget(step));
        };
        tick();
        const timer = window.setInterval(tick, 350);
        return () => window.clearInterval(timer);
    }, [active, index]);

    function finish() {
        localStorage.setItem(DONE_KEY, "done");
        setActive(false);
    }

    if (!active || path === "/") return null;

    const last = index >= STEPS.length;
    const step = STEPS[Math.min(index, STEPS.length - 1)];

    return (
        <>
            {ring && !last && (
                <div
                    className="walkthrough-ring"
                    aria-hidden="true"
                    style={{
                        left: ring.left - 6,
                        top: ring.top - 6,
                        width: ring.width + 12,
                        height: ring.height + 12,
                    }}
                />
            )}
            <div className="glass-panel walkthrough-card" role="dialog" aria-label="Walkthrough">
                {last ? (
                    <>
                        <span className="walkthrough-card__count">Done</span>
                        <h2>That's the loop</h2>
                        <p>
                            A page holds your tasks, and every task shows on your Calendar and Task List too.
                            Tick a step anywhere and it's ticked everywhere.
                        </p>
                        <div className="walkthrough-card__buttons">
                            <button type="button" className="btn-primary" onClick={finish}>Finish</button>
                        </div>
                    </>
                ) : (
                    <>
                        <span className="walkthrough-card__count">Step {index + 1} of {STEPS.length}</span>
                        <h2>{step.title}</h2>
                        <p>{step.text}</p>
                        <div className="walkthrough-card__buttons">
                            <button type="button" onClick={finish}>Skip the walkthrough</button>
                        </div>
                    </>
                )}
            </div>
        </>
    );
}

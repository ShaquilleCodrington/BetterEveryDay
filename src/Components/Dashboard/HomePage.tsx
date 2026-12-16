// ======================================================
// HomePage.tsx                  (added 2026-12-09)
// ------------------------------------------------------
// The Personal Dashboard's home, under the folder tabs.
//
// What it's for (the same job the Business Hub does for a
// business): open the app and see, in one look, what needs
// you today, what's coming this week, and where you left
// off, with every item a click away. It reads the same
// data the rest of the app keeps (tasks, notebook pages,
// journeys); nothing here is stored separately.
//   - Today: tasks due today or overdue, not done yet.
//   - This week: tasks due in the next 7 days, by day.
//   - Pick up where you left off: the pages you edited last.
//   - Journeys: the ones you worked on most recently.
//   - This week so far: tasks finished in the last 7 days.
// ======================================================

import { useNavigate, useOutletContext } from "react-router-dom";
import { CalendarDays, CheckCircle2, ListTodo, NotebookTabs, Sparkles } from "lucide-react";
import { LATEST_RELEASE } from "../../Features/community/showcase";
import type { TaskOutletContext } from "../../Data/tasks";
import { isTaskDone } from "../../Data/tasks";
import { createCalendarDate, parseCalendarDate } from "../../Features/Calendar/calendar";
import { loadBlocks, loadNotebooks, loadPages } from "../../Features/notes/storage/notebookStorage";
import { loadJourneys } from "../../Features/journey/Storage/journeyStorage";
import { getProfile } from "../../Data/profileStorage";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import CheckList, { type ChecklistItem } from "../Checklist";
import ExpandToPage from "../ExpandToPage";

// 2026-12-16 (Shaq): a welcome checklist on Home, built from the real
// checklist (its first line is the title, with the progress bar). Ticks
// stay on this device. Quick find ticks itself the first time it's used.
const WELCOME_KEY = "bettereveryday:welcomeTicks";
const WELCOME_HIDDEN_KEY = "bettereveryday:welcomeHidden";
export const QUICK_FIND_USED_KEY = "bettereveryday:quickFindUsed";
const WELCOME_STEPS: { id: string; text: string; to: string }[] = [
    { id: "page", text: "Write your first page in a notebook", to: "/notebook" },
    { id: "task", text: "Make a task with a due date", to: "/task" },
    { id: "hour", text: "Open a day on the Calendar and add something to an hour", to: "/calendar" },
    { id: "title", text: "Add a checklist to a page (its first line is the title)", to: "/notebook" },
    { id: "find", text: "Find anything with Ctrl+K", to: "" },
    { id: "team", text: "Make a team or join an open group", to: "/community" },
    { id: "guide", text: "Read the BetterEveryDay guide", to: "/help/guide" },
];

function WelcomeChecklist() {
    const [ticks, setTicks] = useState<Record<string, boolean>>(() => {
        try { return JSON.parse(localStorage.getItem(WELCOME_KEY) || "{}"); } catch { return {}; }
    });
    const [hidden, setHidden] = useState(() => localStorage.getItem(WELCOME_HIDDEN_KEY) === "1");
    const usedFind = localStorage.getItem(QUICK_FIND_USED_KEY) === "1";
    if (hidden) return null;

    const items: ChecklistItem[] = [
        { id: "welcome-title", text: "Getting started", checked: false, heading: true },
        ...WELCOME_STEPS.map((step) => ({ id: step.id, text: step.text, checked: !!ticks[step.id] || (step.id === "find" && usedFind) })),
    ];
    function save(next: ChecklistItem[]) {
        const map: Record<string, boolean> = {};
        for (const item of next) if (!item.heading) map[item.id] = item.checked;
        localStorage.setItem(WELCOME_KEY, JSON.stringify(map));
        setTicks(map);
    }
    return (
        <section className="glass-panel home-card home-card--wide home-welcome">
            <CheckList
                items={items}
                onItemsChange={save}
                renderText={(item) => {
                    if (item.heading) return item.text;
                    const step = WELCOME_STEPS.find((s) => s.id === item.id);
                    return step?.to ? <Link to={step.to}>{item.text}</Link> : item.text;
                }}
            />
            <button type="button" className="home-link" onClick={() => { localStorage.setItem(WELCOME_HIDDEN_KEY, "1"); setHidden(true); }}>
                Hide this list
            </button>
        </section>
    );
}

function dayLabel(date: string): string {
    return parseCalendarDate(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function greeting(): string {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export default function HomePage() {
    const { tasks } = useOutletContext<TaskOutletContext>();
    const navigate = useNavigate();
    const [name, setName] = useState("");

    useEffect(() => {
        void getProfile().then((profile) => setName(profile.name));
    }, []);

    // Read the clock once per visit, not on every render.
    const [{ today, weekEnd, weekStart }] = useState(() => {
        const now = Date.now();
        return {
            today: createCalendarDate(new Date(now)),
            weekEnd: createCalendarDate(new Date(now + 7 * 86_400_000)),
            weekStart: createCalendarDate(new Date(now - 7 * 86_400_000)),
        };
    });

    const open = tasks.filter((task) => !isTaskDone(task));
    const dueNow = open
        .filter((task) => task.dueDate && task.dueDate <= today)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const thisWeek = open
        .filter((task) => task.dueDate > today && task.dueDate <= weekEnd)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const byDay = new Map<string, typeof thisWeek>();
    for (const task of thisWeek) byDay.set(task.dueDate, [...(byDay.get(task.dueDate) ?? []), task]);
    const finished = tasks.filter((task) => isTaskDone(task) && (task.completedAt ?? "").slice(0, 10) >= weekStart).length;

    const { recentPages, recentJourneys } = useMemo(() => {
        const notebooks = new Map(loadNotebooks().map((notebook) => [notebook.id, notebook]));
        const journeys = loadJourneys();
        const journeyByNotebook = new Map(journeys.map((journey) => [journey.notebookId, journey]));
        // 2026-12-16 (Shaq, round 17): one row per notebook, the notebook you
        // changed last on top, opening its latest page. An untitled page with
        // nothing written on it doesn't count as a change.
        const written = new Set(loadBlocks()
            .filter((block) => JSON.stringify((block as { content?: unknown; text?: unknown }).content ?? (block as { text?: unknown }).text ?? "").replace(/["\[\]{}]/g, "").trim() !== "")
            .map((block) => block.pageId));
        const latestByNotebook = new Map<string, ReturnType<typeof loadPages>[number]>();
        for (const page of loadPages()) {
            if (journeyByNotebook.has(page.notebookId)) continue;
            const untouched = !(page.title || "").trim() || /^untitled page$/i.test((page.title || "").trim());
            if (untouched && !written.has(page.id)) continue;
            const best = latestByNotebook.get(page.notebookId);
            if (!best || (page.updatedAt || "") > (best.updatedAt || "")) latestByNotebook.set(page.notebookId, page);
        }
        const pages = [...latestByNotebook.values()]
            .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
            .slice(0, 5)
            .map((page) => ({ page, notebook: notebooks.get(page.notebookId) }));
        const recent = journeys
            .slice()
            .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
            .slice(0, 4)
            .map((journey) => ({ journey, title: notebooks.get(journey.notebookId)?.title || "Untitled Journey" }));
        return { recentPages: pages, recentJourneys: recent };
    }, []);

    return (
        <div className="home-page">
            <header className="home-page__header">
                <h1>{greeting()}{name ? `, ${name}` : ""}</h1>
                <p className="home-muted">
                    {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
                    {" · "}
                    {dueNow.length === 0 ? "nothing due today" : `${dueNow.length} task${dueNow.length === 1 ? "" : "s"} need you today`}
                    {finished > 0 && ` · ${finished} finished this week`}
                </p>
            </header>

            <div className="home-grid">
                <WelcomeChecklist />
                <section className="glass-panel home-card home-card--wide has-expand">
                    {/* 2026-12-16 (Shaq, round 18): Expand opens the block's own page. */}
                    <ExpandToPage to="/task" what="Task List" />
                    <h2><ListTodo size={16} aria-hidden="true" /> Today</h2>
                    {dueNow.length === 0 && <p className="home-muted">You're clear for today.</p>}
                    <ul className="home-list">
                        {dueNow.slice(0, 6).map((task) => (
                            <li key={task.id}>
                                <button className="home-item" onClick={() => navigate("/task")}>
                                    <span className="home-item__title">{task.title || "Untitled task"}</span>
                                    <span className={`home-item__meta${task.dueDate < today ? " home-item__meta--late" : ""}`}>
                                        {task.dueDate < today ? `Overdue · ${dayLabel(task.dueDate)}` : "Due today"}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <button className="home-link" onClick={() => navigate("/task")}>Open Task List</button>
                </section>

                <section className="glass-panel home-card has-expand">
                    <ExpandToPage to="/calendar" what="Calendar" />
                    <h2><CalendarDays size={16} aria-hidden="true" /> This week</h2>
                    {byDay.size === 0 && <p className="home-muted">Nothing due in the next 7 days.</p>}
                    {[...byDay.entries()].slice(0, 5).map(([date, list]) => (
                        <div key={date} className="home-day">
                            <span className="home-day__date">{dayLabel(date)}</span>
                            <span className="home-day__tasks">{list.map((task) => task.title || "Untitled task").join(", ")}</span>
                        </div>
                    ))}
                    <button className="home-link" onClick={() => navigate("/calendar")}>Open Calendar</button>
                </section>

                <section className="glass-panel home-card">
                    <h2><NotebookTabs size={16} aria-hidden="true" /> Pick up where you left off</h2>
                    {recentPages.length === 0 && <p className="home-muted">Notebooks you write in show up here, the latest first.</p>}
                    <ul className="home-list">
                        {recentPages.map(({ page, notebook }) => (
                            <li key={page.id}>
                                <button className="home-item" onClick={() => navigate(`/notebook?pageId=${encodeURIComponent(page.id)}`)}>
                                    <span className="home-item__title">{notebook?.title || "Notebook"}</span>
                                    <span className="home-item__meta">{page.title || "Untitled Page"}{page.updatedAt ? ` · ${dayLabel(page.updatedAt.slice(0, 10))}` : ""}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="glass-panel home-card">
                    <h2><CheckCircle2 size={16} aria-hidden="true" /> Journeys</h2>
                    {recentJourneys.length === 0 && <p className="home-muted">Start a journey for a long project.</p>}
                    <ul className="home-list">
                        {recentJourneys.map(({ journey, title }) => (
                            <li key={journey.journeyId}>
                                <button className="home-item" onClick={() => navigate(`/journey?journeyId=${encodeURIComponent(journey.journeyId)}`)}>
                                    <span className="home-item__title">{title}</span>
                                    <span className="home-item__meta">Updated {dayLabel((journey.updatedAt || journey.createdAt).slice(0, 10))}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>

                {/* 2026-12-10: the tour and the latest changes (Features/community/showcase.ts). */}
                <section className="glass-panel home-card home-card--wide">
                    <h2><Sparkles size={16} aria-hidden="true" /> See what BetterEveryDay can do</h2>
                    <p className="home-muted" style={{ margin: 0 }}>
                        A short tour of how notebooks, tasks, journeys, nodes and groups connect, built from real pages.
                    </p>
                    <div className="home-tour__links">
                        <button onClick={() => navigate("/help/guide")}>Take the tour</button>
                        <button onClick={() => navigate("/help/guide?view=graph")}>See it as a graph</button>
                        <button onClick={() => navigate("/help/guide/whats-new")}>What's new</button>
                    </div>
                    <ul className="home-tour__news">
                        {LATEST_RELEASE.items.slice(0, 3).map((item) => <li key={item}>{item}</li>)}
                    </ul>
                </section>
            </div>
        </div>
    );
}

// ======================================================
// QuickFind.tsx                 (added 2026-12-16)
// ------------------------------------------------------
// 2026-12-16 (Shaq): Ctrl+K (Cmd+K on a Mac) finds anything
// you've made: pages (by title or words on them), notebooks,
// journeys, tasks (title or checklist) and nodes. Arrow keys
// move, Enter opens, Escape closes. The round button's
// "Quick find" shortcut opens it too.
//
// Everything is read from this device; nothing is sent
// anywhere to search.
// ======================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { BookOpen, CheckSquare, FileText, Map as MapIcon, Network, Search } from "lucide-react";
import { loadBlocks, loadNotebooks, loadPages } from "../Features/notes/storage/notebookStorage";
import { loadJourneys } from "../Features/journey/Storage/journeyStorage";
import { loadGraph } from "../Features/notes/storage/knowledgeStorage";
import { loadTasks } from "../Data/taskStorage";
import { isTaskDone } from "../Data/tasks";
import { auth } from "../Services/firebase/config";

export const QUICK_FIND_EVENT = "bettereveryday:quickFind";

type Kind = "page" | "notebook" | "journey" | "task" | "node";

interface Hit {
    id: string;
    kind: Kind;
    title: string;
    where: string;
    path: string;
    words: string; // everything searchable, lower case
    done?: boolean;
}

const KIND_LABEL: Record<Kind, string> = {
    page: "Page", notebook: "Notebook", journey: "Journey", task: "Task", node: "Node",
};

const ICON = { size: 15, "aria-hidden": true } as const;
const KIND_ICON: Record<Kind, React.ReactNode> = {
    page: <FileText {...ICON} />,
    notebook: <BookOpen {...ICON} />,
    journey: <MapIcon {...ICON} />,
    task: <CheckSquare {...ICON} />,
    node: <Network {...ICON} />,
};

// All the words in a block, whatever its shape.
function blockWords(value: unknown, out: string[] = [], depth = 0): string[] {
    if (depth > 4 || value == null) return out;
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) value.forEach((item) => blockWords(item, out, depth + 1));
    else if (typeof value === "object") {
        for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
            if (key === "id" || key === "spans" || key.endsWith("Id")) continue;
            blockWords(item, out, depth + 1);
        }
    }
    return out;
}

function gatherEverything(): Hit[] {
    const notebooks = loadNotebooks();
    const journeys = loadJourneys();
    const notebookTitle = new Map(notebooks.map((notebook) => [notebook.id, notebook.title || "Untitled notebook"]));
    const journeyByNotebook = new Map(journeys.map((journey) => [journey.notebookId, journey]));
    const wordsByPage = new Map<string, string[]>();
    for (const block of loadBlocks() as { pageId?: string; content?: unknown }[]) {
        if (!block.pageId) continue;
        const list = wordsByPage.get(block.pageId) ?? [];
        blockWords(block.content, list);
        wordsByPage.set(block.pageId, list);
    }

    const hits: Hit[] = [];
    for (const page of loadPages()) {
        const journey = journeyByNotebook.get(page.notebookId);
        hits.push({
            id: page.id, kind: "page", title: page.title || "Untitled page",
            where: journey ? `Journey: ${notebookTitle.get(page.notebookId)}` : notebookTitle.get(page.notebookId) ?? "",
            path: journey
                ? `/journey?journeyId=${encodeURIComponent(journey.journeyId)}`
                : `/notebook?pageId=${encodeURIComponent(page.id)}`,
            words: `${page.title} ${(wordsByPage.get(page.id) ?? []).join(" ")}`.toLowerCase(),
        });
    }
    for (const notebook of notebooks) {
        const journey = journeyByNotebook.get(notebook.id);
        if (journey) {
            hits.push({ id: journey.journeyId, kind: "journey", title: notebook.title || "Untitled journey", where: "Journey",
                path: `/journey?journeyId=${encodeURIComponent(journey.journeyId)}`, words: (notebook.title || "").toLowerCase() });
            continue;
        }
        const first = loadPages().find((page) => page.notebookId === notebook.id);
        hits.push({ id: notebook.id, kind: "notebook", title: notebook.title || "Untitled notebook", where: "Notebook",
            path: first ? `/notebook?pageId=${encodeURIComponent(first.id)}` : "/notebook", words: (notebook.title || "").toLowerCase() });
    }
    for (const task of loadTasks()) {
        hits.push({
            id: task.id, kind: "task", title: task.title || "Untitled task",
            where: task.dueDate ? `Due ${task.dueDate}` : "Task List", path: "/task",
            words: `${task.title} ${task.notes ?? ""} ${task.checklist.map((item) => item.text).join(" ")}`.toLowerCase(),
            done: isTaskDone(task),
        });
    }
    try {
        const uid = auth.currentUser?.uid ?? null;
        for (const node of loadGraph(uid).nodes) {
            if (node.deletedAt || (node.userId && node.userId !== uid)) continue;
            hits.push({ id: node.id, kind: "node", title: node.title, where: "My Nodes",
                path: `/nodes/${encodeURIComponent(node.id)}`, words: `${node.title} ${(node.aliases ?? []).join(" ")}`.toLowerCase() });
        }
    } catch { /* nodes are optional here */ }
    return hits;
}

// Title matches first, then title starts, then words on the page; open
// tasks before done ones.
function rank(hit: Hit, query: string): number {
    const title = hit.title.toLowerCase();
    let score = title === query ? 0 : title.startsWith(query) ? 1 : title.includes(query) ? 2 : 3;
    if (hit.done) score += 4;
    return score;
}

export default function QuickFind() {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const [everything, setEverything] = useState<Hit[]>([]);
    const navigate = useNavigate();
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const show = () => { localStorage.setItem("bettereveryday:quickFindUsed", "1"); setEverything(gatherEverything()); setQuery(""); setActive(0); setOpen(true); };
        const onKey = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "k") {
                event.preventDefault();
                show();
            }
        };
        window.addEventListener("keydown", onKey);
        window.addEventListener(QUICK_FIND_EVENT, show);
        return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(QUICK_FIND_EVENT, show); };
    }, []);

    useEffect(() => { if (open) requestAnimationFrame(() => inputRef.current?.focus()); }, [open]);

    const results = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return [];
        const words = q.split(/\s+/);
        return everything
            .filter((hit) => words.every((word) => hit.words.includes(word) || hit.title.toLowerCase().includes(word)))
            .sort((a, b) => rank(a, q) - rank(b, q) || a.title.localeCompare(b.title))
            .slice(0, 12);
    }, [everything, query]);

    if (!open) return null;

    function go(hit: Hit | undefined) {
        if (!hit) return;
        setOpen(false);
        navigate(hit.path);
    }

    return createPortal(
        <div className="popup-overlay quick-find__overlay" onClick={() => setOpen(false)}>
            <div className="glass-panel quick-find" role="dialog" aria-label="Quick find" onClick={(event) => event.stopPropagation()}>
                <div className="quick-find__box">
                    <Search size={16} aria-hidden="true" />
                    <input
                        ref={inputRef}
                        value={query}
                        placeholder="Find a page, notebook, journey, task or node…"
                        aria-label="Find"
                        onChange={(event) => { setQuery(event.target.value); setActive(0); }}
                        onKeyDown={(event) => {
                            if (event.key === "Escape") setOpen(false);
                            else if (event.key === "ArrowDown") { event.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
                            else if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
                            else if (event.key === "Enter") go(results[active]);
                        }}
                    />
                    <kbd className="quick-find__key">Esc</kbd>
                </div>
                {query.trim() && results.length === 0 && <p className="quick-find__empty">Nothing matches "{query.trim()}".</p>}
                {!query.trim() && <p className="quick-find__empty">Type to search everything you've made. Ctrl+K opens this from any page.</p>}
                <ul className="quick-find__list">
                    {results.map((hit, index) => (
                        <li key={`${hit.kind}-${hit.id}`}>
                            <button
                                type="button"
                                className={`quick-find__hit${index === active ? " quick-find__hit--on" : ""}`}
                                onMouseEnter={() => setActive(index)}
                                onClick={() => go(hit)}
                            >
                                <span className="quick-find__icon">{KIND_ICON[hit.kind]}</span>
                                <span className="quick-find__title">{hit.title}{hit.done ? " (done)" : ""}</span>
                                <span className="quick-find__where">{KIND_LABEL[hit.kind]}{hit.where && hit.where !== KIND_LABEL[hit.kind] ? ` · ${hit.where}` : ""}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </div>,
        document.body,
    );
}

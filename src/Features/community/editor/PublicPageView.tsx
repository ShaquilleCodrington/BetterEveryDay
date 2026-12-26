// ======================================================
// PublicPageView.tsx           (added 2026-11-29)
// ------------------------------------------------------
// Read-only view of one public page. It draws from the
// shared copy (PageBundle) and has no edit callbacks, so
// nobody can change a page from the community screens.
// ======================================================

// 2026-11-29
import { Link } from "react-router-dom";
import type { Task } from "../../../Data/tasks";
import CheckList, { type ChecklistItem } from "../../../Components/Checklist";
import { useGuideTicks } from "../guideTicks";
import type { Block, PageBundle } from "../../notes/types";
import { taskStatusLabel } from "../../../Data/tasks";

const wrap = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;

// 2026-11-29: where [[title]] in a block goes. null leaves it as written.
export type LinkFor = (blockId: string, title: string) => string | null;

// 2026-11-29: block text with each [[ ]] that has a page to go to made
// into a link.
function LinkedText({ text, blockId, linkFor }: {
    text: string;
    blockId: string;
    linkFor?: LinkFor;
}) {
    // Odd positions are the names between the brackets.
    const parts = text.split(/\[\[([^\[\]\n]+)\]\]/);

    return (
        <>
            {parts.map((part, index) => {
                if (index % 2 === 0) return part;

                const path = linkFor?.(blockId, part.trim());

                return path
                    ? <Link key={index} to={path} style={{ color: "rgba(160,190,255,0.9)" }}>{part.trim()}</Link>
                    : `[[${part}]]`;
            })}
        </>
    );
}

function ReadOnlyChecklist({ items, blockId = "", linkFor, tickable = false }: {
    items: ChecklistItem[];
    blockId?: string;
    linkFor?: LinkFor;
    tickable?: boolean;
}) {
    // 2026-12-16 (Shaq): in the BetterEveryDay guide the checklists are the
    // real checklist and you can tick them. Ticks are kept on this device,
    // apart from your own pages.
    const [ticks, setTick] = useGuideTicks();
    if (tickable) {
        return (
            <CheckList
                items={items.map(item => ({ ...item, checked: ticks[item.id] ?? item.checked }))}
                onItemsChange={next => next.forEach(item => {
                    if ((ticks[item.id] ?? items.find(i => i.id === item.id)?.checked) !== item.checked) setTick(item.id, item.checked);
                })}
                renderText={item => <span style={wrap}><LinkedText text={item.text} blockId={blockId} linkFor={linkFor} /></span>}
            />
        );
    }
    return (
        <ul style={{ listStyle: "none", padding: 0, margin: "6px 0" }}>
            {items.map(item => (
                <li key={item.id} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <input type="checkbox" checked={item.checked} readOnly disabled
                        style={{ width: "auto", flex: "none", margin: 0 }} />
                    <span style={wrap}>
                        <LinkedText text={item.text} blockId={blockId} linkFor={linkFor} />
                    </span>
                </li>
            ))}
        </ul>
    );
}

// Same look as TaskCard, without its edit and delete controls.
function ReadOnlyTask({ task, tickable }: { task: Task; tickable?: boolean }) {
    return (
        <div className="glass-panel task-card" style={{ cursor: "default" }}>
            <div className="task-card-header" style={{ cursor: "default" }}>
                <span className="task-chip"><strong>Due</strong> {task.dueDate}</span>
                <span className="task-chip"><strong>Title</strong> {task.title}</span>
                <span className={`task-chip ${task.completed ? "task-status-done" : "task-status-active"}`}>
                    <strong>Status</strong> {taskStatusLabel(task)}
                </span>
                <span className="task-chip"><strong>Mood</strong> {task.mood}</span>
                <span className="task-chip"><strong>Priority</strong> {task.priority}</span>
            </div>

            <ReadOnlyChecklist items={task.checklist} tickable={tickable} />

            {task.notes && (
                <p className="task-note-line" style={wrap}>{task.notes}</p>
            )}
        </div>
    );
}

function ReadOnlyBlock({ block, tasks, linkFor, tickable }: {
    block: Block;
    tasks: Task[];
    linkFor?: LinkFor;
    tickable?: boolean;
}) {
    // 2026-11-29
    const linked = (text: string) =>
        <LinkedText text={text} blockId={block.id} linkFor={linkFor} />;

    switch (block.type) {
        case "heading":
            // 2026-12-16: headings and text were smaller than the lists
            // under them; one size for the words, a bigger one for headings.
            return <h3 style={{ ...wrap, margin: "8px 0", fontSize: "1.2rem" }}>{linked(String(block.content ?? ""))}</h3>;

        // 2026-11-29: text typed into a new block is saved as "empty",
        // so it is shown the same way as a text block.
        case "empty":
        case "text":
            return block.content
                ? <p style={{ ...wrap, margin: 0, fontSize: "1rem", lineHeight: 1.6, color: "var(--text-base)" }}>{linked(String(block.content))}</p>
                : null;

        case "list":
            return (
                <ul style={{ margin: 0 }}>
                    {/* 2026-12-25 (Shaq): an empty line between lines is a gap,
                        with no dot; empty lines at the ends are left out. */}
                    {String(block.content ?? "")
                        .replace(/^(\s*\n)+|(\n\s*)+$/g, "")
                        .split("\n")
                        .map((line, index) => line.trim() === ""
                            ? <li key={index} aria-hidden="true" style={{ listStyle: "none", height: "1em" }} />
                            : <li key={index} style={wrap}>{linked(line)}</li>)}
                </ul>
            );

        case "checklist":
            return <ReadOnlyChecklist items={block.content} blockId={block.id} linkFor={linkFor} tickable={tickable} />;

        case "divider":
            return <hr style={{ width: "100%" }} />;

        // 2026-12-19 (Shaq): a comment, with who wrote it.
        case "comment":
            return block.content
                ? <p style={{ ...wrap, margin: 0, fontSize: "1rem", lineHeight: 1.6, color: "var(--text-base)" }}><strong>{block.by?.name ?? "Someone"}:</strong> {linked(String(block.content))}</p>
                : null;

        case "task": {
            const task = tasks.find(item => item.id === block.content.taskId);
            return task ? <ReadOnlyTask task={task} tickable={tickable} /> : null;
        }

        default:
            return null;
    }
}

export default function PublicPageView({ bundle, linkFor, tickable }: {
    bundle: PageBundle;
    linkFor?: LinkFor;
    // 2026-12-16: the guide's checklists can be ticked (kept on this device).
    tickable?: boolean;
}) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {bundle.blocks.map(block => (
                <ReadOnlyBlock key={block.id} block={block} tasks={bundle.tasks} linkFor={linkFor} tickable={tickable} />
            ))}
        </div>
    );
}
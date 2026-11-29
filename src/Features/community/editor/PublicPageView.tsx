// ======================================================
// PublicPageView.tsx           (added 2026-11-29)
// ------------------------------------------------------
// Read-only view of one public page. It draws from the
// shared copy (PageBundle) and has no edit callbacks, so
// nobody can change a page from the community screens.
// ======================================================

import type { Task } from "../../../Data/tasks";
import type { ChecklistItem } from "../../../Components/Checklist";
import type { Block, PageBundle } from "../../notes/types";

const wrap = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;

function ReadOnlyChecklist({ items }: { items: ChecklistItem[] }) {
    return (
        <ul style={{ listStyle: "none", padding: 0, margin: "6px 0" }}>
            {items.map(item => (
                <li key={item.id} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <input type="checkbox" checked={item.checked} readOnly disabled
                        style={{ width: "auto", flex: "none", margin: 0 }} />
                    <span style={wrap}>{item.text}</span>
                </li>
            ))}
        </ul>
    );
}

// Same look as TaskCard, without its edit and delete controls.
function ReadOnlyTask({ task }: { task: Task }) {
    return (
        <div className="glass-panel task-card" style={{ cursor: "default" }}>
            <div className="task-card-header" style={{ cursor: "default" }}>
                <span className="task-chip"><strong>Due</strong> {task.dueDate}</span>
                <span className="task-chip"><strong>Title</strong> {task.title}</span>
                <span className={`task-chip ${task.completed ? "task-status-done" : "task-status-active"}`}>
                    <strong>Status</strong> {task.completed ? "Done" : "Active"}
                </span>
                <span className="task-chip"><strong>Mood</strong> {task.mood}</span>
                <span className="task-chip"><strong>Priority</strong> {task.priority}</span>
            </div>

            <ReadOnlyChecklist items={task.checklist} />

            {task.notes && (
                <p className="task-note-line" style={wrap}>{task.notes}</p>
            )}
        </div>
    );
}

function ReadOnlyBlock({ block, tasks }: { block: Block; tasks: Task[] }) {
    switch (block.type) {
        case "heading":
            return <h3 style={{ ...wrap, margin: "8px 0" }}>{block.content}</h3>;

        case "text":
            return <p style={{ ...wrap, margin: 0 }}>{block.content}</p>;

        case "list":
            return (
                <ul style={{ margin: 0 }}>
                    {String(block.content ?? "")
                        .split("\n")
                        .filter(line => line.trim() !== "")
                        .map((line, index) => (
                            <li key={index} style={wrap}>{line}</li>
                        ))}
                </ul>
            );

        case "checklist":
            return <ReadOnlyChecklist items={block.content} />;

        case "divider":
            return <hr style={{ width: "100%" }} />;

        case "task": {
            const task = tasks.find(item => item.id === block.content.taskId);
            return task ? <ReadOnlyTask task={task} /> : null;
        }

        default:
            return null;
    }
}

export default function PublicPageView({ bundle }: { bundle: PageBundle }) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {bundle.blocks.map(block => (
                <ReadOnlyBlock key={block.id} block={block} tasks={bundle.tasks} />
            ))}
        </div>
    );
}
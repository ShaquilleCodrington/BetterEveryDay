// ======================================================
// ListGraphHeader.tsx
// ------------------------------------------------------
// 2026-11-30: the title with the List view / Graph view
// switch. Moved out of NodesPage (was MyNodesHeader) so
// My Nodes and Community's Knowledge Nodes share it.
// ======================================================

import { List, Network } from "lucide-react";

export default function ListGraphHeader({ title, graph, onView }: {
    title: string;
    graph: boolean;
    onView: (graph: boolean) => void;
}) {
    const views = [
        { label: "List view", Icon: List, value: false },
        { label: "Graph view", Icon: Network, value: true },
    ];

    return (
        <div style={{
            display: "flex", alignItems: "center", flexWrap: "wrap", gap: "12px",
            justifyContent: "space-between",
        }}>
            <h1 style={{ margin: 0 }}>{title}</h1>
            <div style={{ display: "flex", gap: "8px" }} role="group" aria-label="View">
                {views.map(({ label, Icon, value }) => (
                    <button
                        key={label}
                        type="button"
                        aria-pressed={graph === value}
                        className={graph === value ? "btn-primary" : undefined}
                        onClick={() => onView(value)}
                        style={{ display: "flex", alignItems: "center", gap: "8px" }}
                    >
                        <Icon size={16} aria-hidden="true" /> {label}
                    </button>
                ))}
            </div>
        </div>
    );
}

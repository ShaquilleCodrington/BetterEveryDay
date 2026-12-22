// ======================================================
// NodeFiltersMenu.tsx           (added 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): the Filter button and its menu for My Nodes. It
// looks and closes like Sort (same button, same panel, drawn on top and
// kept in view). Choices combine: who made the node, single nodes you
// hid, and how much of the graph shows at once.
// ======================================================
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFloating } from "./useFloating";
import type { NodeFilters } from "../Features/notes/graph/nodeFilters";

export default function NodeFiltersMenu({ filters, onChange, hiddenTitles }: {
    filters: NodeFilters;
    onChange: (next: NodeFilters) => void;
    // id -> title, for the nodes you hid
    hiddenTitles: Map<string, string>;
}) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const placed = useFloating(buttonRef, menuRef, open, "start");

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [open]);

    const changed = (filters.mine ? 0 : 1) + (filters.others ? 0 : 1) + (filters.hidden.length > 0 ? 1 : 0);
    const set = (part: Partial<NodeFilters>) => onChange({ ...filters, ...part });

    return (
        <div ref={rootRef} className="sort-control node-filters">
            <button
                ref={buttonRef}
                type="button"
                className={`sort-control__button${open ? " sort-control__button--open" : ""}`}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                Filter{changed > 0 ? ` (${changed})` : ""}
            </button>
            {open && createPortal(
                <div ref={menuRef} className="sort-control__menu sort-control__menu--open node-filters__menu" style={placed} role="dialog" aria-label="Filter your nodes">
                    <h4>Show</h4>
                    <label><input type="checkbox" checked={filters.mine} onChange={(e) => set({ mine: e.target.checked })} /> Created by you</label>
                    <label><input type="checkbox" checked={filters.others} onChange={(e) => set({ others: e.target.checked })} /> Created by others</label>

                    <h4>Graph</h4>
                    <div className="node-filters__row">
                        <span>Generations at a time</span>
                        <select value={filters.generations} onChange={(e) => set({ generations: Number(e.target.value) })}>
                            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                            <option value={0}>All</option>
                        </select>
                    </div>
                    <div className="node-filters__row">
                        <span>Children under each node</span>
                        <select value={filters.children} onChange={(e) => set({ children: Number(e.target.value) })}>
                            {[3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                            <option value={0}>All</option>
                        </select>
                    </div>

                    <h4>Hidden nodes</h4>
                    {filters.hidden.length === 0 ? (
                        <span style={{ opacity: 0.65, fontSize: "0.85rem" }}>None. Use Hide on a node in the list.</span>
                    ) : (
                        <div className="node-filters__hidden">
                            {filters.hidden.map((id) => (
                                <div key={id} className="node-filters__row">
                                    <span>{hiddenTitles.get(id) ?? "A node"}</span>
                                    <button type="button" onClick={() => set({ hidden: filters.hidden.filter((other) => other !== id) })}>Show</button>
                                </div>
                            ))}
                            <button type="button" onClick={() => set({ hidden: [] })}>Show all</button>
                        </div>
                    )}
                </div>,
                document.body,
            )}
        </div>
    );
}

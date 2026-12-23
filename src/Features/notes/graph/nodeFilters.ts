// ======================================================
// nodeFilters.ts                (added 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): My Nodes filters, kept on this device.
//   Created by you / Created by others: which nodes show.
//   Hidden: single nodes you put away, until you show them again.
//   Generations / Children: how much of the graph shows at once.
// And the graph's step-down view: it opens on the top two
// generations, at most three children under each node ("Name + N more",
// 2026-12-23 (Shaq): named after the node whose children it opens;
// shows the rest). Clicking a node steps down to it: the generations
// above its parent drop away, and you see its parent, the nodes
// beside it and its own children. The path above the graph steps back.
// 2026-12-22 (Shaq): Community > Knowledge Nodes gets the same filters,
// kept apart from My Nodes' (scope "community"), so hiding a node in one
// doesn't hide it in the other.
// ======================================================

import { useEffect, useState } from "react";
import type { GraphLineData, GraphNodeData } from "./graphData";

export interface NodeFilters {
    mine: boolean;
    others: boolean;
    hidden: string[];
    // 0 = all
    generations: number;
    children: number;
}

export type NodeFilterScope = "mine" | "community";
const KEYS: Record<NodeFilterScope, string> = {
    mine: "bettereveryday:nodesFilters",
    community: "bettereveryday:communityNodesFilters",
};
const CHANGED = "bettereveryday:nodesFiltersChanged";
export const DEFAULT_NODE_FILTERS: NodeFilters = { mine: true, others: true, hidden: [], generations: 2, children: 3 };

export function readNodeFilters(scope: NodeFilterScope = "mine"): NodeFilters {
    try {
        const saved = JSON.parse(localStorage.getItem(KEYS[scope]) || "null");
        if (saved && typeof saved === "object") return { ...DEFAULT_NODE_FILTERS, ...saved };
    } catch { /* fall through */ }
    return DEFAULT_NODE_FILTERS;
}

export function saveNodeFilters(next: NodeFilters, scope: NodeFilterScope = "mine"): void {
    localStorage.setItem(KEYS[scope], JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGED));
}

export function useNodeFilters(scope: NodeFilterScope = "mine"): [NodeFilters, (next: NodeFilters) => void] {
    const [filters, setFilters] = useState(() => readNodeFilters(scope));
    useEffect(() => {
        const sync = () => setFilters(readNodeFilters(scope));
        window.addEventListener(CHANGED, sync);
        return () => window.removeEventListener(CHANGED, sync);
    }, [scope]);
    return [filters, (next: NodeFilters) => saveNodeFilters(next, scope)];
}

// Created by you = a node you made yourself. Created by others = anything
// else in My Nodes: nodes you added from Community (BetterEveryDay's too)
// and other people's nodes your nodes link to.
export function passesFilters(filters: NodeFilters, createdByYou: boolean, id: string): boolean {
    if (filters.hidden.includes(id)) return false;
    return createdByYou ? filters.mine : filters.others;
}

export const MORE_PREFIX = "more:";

export interface StepView {
    nodes: GraphNodeData[];
    links: GraphLineData[];
    // From the top down to the node you stepped to.
    path: GraphNodeData[];
}

// The step-down view of the graph.
export function stepDownView(
    data: { nodes: GraphNodeData[]; links: GraphLineData[] },
    focusId: string | null,
    generations: number,
    childLimit: number,
    expanded: Set<string>,
): StepView {
    const byId = new Map(data.nodes.map(node => [node.id, node] as const));
    const children = new Map<string, string[]>();
    const parents = new Map<string, string[]>();
    for (const line of data.links) {
        if (line.kind !== "child" || !byId.has(line.source) || !byId.has(line.target)) continue;
        children.set(line.source, [...(children.get(line.source) ?? []), line.target]);
        parents.set(line.target, [...(parents.get(line.target) ?? []), line.source]);
    }
    for (const list of children.values()) list.sort((a, b) => (byId.get(a)?.title ?? "").localeCompare(byId.get(b)?.title ?? ""));

    const focus = focusId ? byId.get(focusId) ?? null : null;
    const shown = new Set<string>();
    const more: GraphNodeData[] = [];
    const moreLines: GraphLineData[] = [];

    // Shows a node's children (at most childLimit, the one you're on always),
    // then theirs, for `levels` levels.
    const down = (id: string, levels: number, keep: string | null) => {
        if (levels <= 0) return;
        const all = children.get(id) ?? [];
        const limit = childLimit > 0 && !expanded.has(id) ? childLimit : all.length;
        const first = all.slice(0, limit);
        if (keep && all.includes(keep) && !first.includes(keep)) first[first.length - 1] = keep;
        for (const child of first) {
            if (shown.has(child)) continue;
            shown.add(child);
            down(child, levels - 1, null);
        }
        const rest = all.length - first.length;
        if (rest > 0) {
            const parent = byId.get(id)!;
            more.push({ ...parent, id: MORE_PREFIX + id, title: `${parent.title} + ${rest} more`, degree: 0, own: true, path: "" });
            moreLines.push({ source: id, target: MORE_PREFIX + id, kind: "child" });
        }
    };

    const levels = generations > 0 ? generations : 99;
    if (!focus) {
        // The top: every node with no parent here, and what's under it.
        for (const node of data.nodes) {
            if ((parents.get(node.id) ?? []).length > 0) continue;
            shown.add(node.id);
            down(node.id, levels - 1, null);
        }
    } else {
        // One level up (so you can see where you are), the nodes beside
        // you, and your own children.
        const parent = (parents.get(focus.id) ?? [])[0];
        shown.add(focus.id);
        if (parent) {
            shown.add(parent);
            down(parent, 1, focus.id);
        }
        down(focus.id, Math.max(levels - 1, 1), null);
    }

    // The path from the top to where you are.
    const path: GraphNodeData[] = [];
    const seen = new Set<string>();
    for (let at: string | undefined = focus?.id; at && !seen.has(at); at = (parents.get(at) ?? [])[0]) {
        seen.add(at);
        const node = byId.get(at);
        if (node) path.unshift(node);
    }

    const nodes = [...data.nodes.filter(node => shown.has(node.id)), ...more];
    const links = [...data.links.filter(line => shown.has(line.source) && shown.has(line.target)), ...moreLines];
    return { nodes, links, path };
}

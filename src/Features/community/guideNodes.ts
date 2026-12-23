// ======================================================
// guideNodes.ts                 (added 2026-12-21)
// ------------------------------------------------------
// 2026-12-21 (Shaq): BetterEveryDay's own nodes (the guide in Help:
// BetterEveryDay > Features > Calendar, Notebook...) are default nodes
// everyone can use. Adding one makes a node of your own with the same
// name, under the same parent, so it becomes your own thing: your pages,
// your links. The guide itself stays apart and never changes.
// ======================================================

import { SHOWCASE, SHOWCASE_LIST, showcasePagePath } from "./showcase";
import {
    connectNodes, deleteKnowledgeNode, findNode, findOrCreateNode, loadGraph, loadLinks,
    loadNodes, renameNode, restoreKnowledgeNode, saveNodes,
} from "../notes/storage/knowledgeStorage";
import { parentsOf } from "../notes/utils/knowledgeRules";
import type { KnowledgeNode } from "../notes/types";
import { nodeLook } from "../notes/utils/nodeColors";

export interface GuideNode {
    id: string;   // 2026-12-22 (Shaq): the showcase node's id (the graph uses it too)
    slug: string;
    title: string;
    blurb: string;
    parentTitle: string | null;
    depth: number;
    path: string; // the guide page in Help
}

// In tour order, each with the guide node it sits under.
export const GUIDE_NODES: GuideNode[] = (() => {
    const titleOf = new Map(SHOWCASE.nodes.map((node) => [node.id, node.title] as const));
    const parentOf = new Map(SHOWCASE.links
        .filter((link) => link.kind === "child-of")
        .map((link) => [titleOf.get(link.fromNodeId) ?? "", titleOf.get(link.toNodeId) ?? null] as const));
    const depth = (title: string, seen = 0): number => {
        const parent = parentOf.get(title);
        return parent && seen < 8 ? 1 + depth(parent, seen + 1) : 0;
    };
    const idOf = new Map(SHOWCASE.nodes.map((node) => [node.title, node.id] as const));
    return SHOWCASE_LIST.map((page) => ({
        id: idOf.get(page.title) ?? page.slug,
        slug: page.slug,
        title: page.title,
        blurb: page.blurb,
        parentTitle: parentOf.get(page.title) ?? null,
        depth: depth(page.title),
        path: showcasePagePath(page.slug),
    }));
})();

// 2026-12-22 (Shaq): each guide node's colours, worked out the same way
// as everyone's nodes (generation colours), from the guide's own tree.
export function guideNodeLooks(): { title: string; color: string; ringColor: string }[] {
    const graph = { nodes: SHOWCASE.nodes, links: SHOWCASE.links };
    return SHOWCASE.nodes.map((node) => {
        const look = nodeLook(graph, node);
        return { title: node.title, color: look.color, ringColor: look.ringColor };
    });
}

// Your own node with this name, if you have one.
export function myGuideNode(title: string, userId: string | null): KnowledgeNode | null {
    const found = findNode(title, userId);
    return found && found.userId === userId ? found : null;
}

// 2026-12-22 (Shaq): a guide node you add stays tied to BetterEveryDay's
// original (sourceNodeId), so when we change the original your copy
// follows. Removing it from My Nodes puts it away (restorable) without
// touching your pages; adding it again brings the same copy back.
const guideIdOf = (title: string) =>
    SHOWCASE.nodes.find((node) => node.title.toLowerCase() === title.toLowerCase())?.id ?? null;

function ownCopyOf(guideId: string, userId: string | null): KnowledgeNode | null {
    return loadNodes().find((node) => node.userId === userId && node.sourceNodeId === guideId) ?? null;
}

// Nodes added before copies were tied to the original: same name as a
// guide node, and BetterEveryDay itself or somewhere under it.
function looksLikeOldCopy(node: KnowledgeNode, userId: string | null): string | null {
    const guideId = guideIdOf(node.title);
    if (!guideId || node.userId !== userId || node.sourceNodeId) return null;
    const graph = loadGraph(userId);
    const seen = new Set<string>();
    const reachesRoot = (current: KnowledgeNode): boolean => {
        if (current.title === GUIDE_NODES[0]?.title) return true;
        if (seen.has(current.id)) return false;
        seen.add(current.id);
        return parentsOf(graph, current.id).some(reachesRoot);
    };
    return reachesRoot(node) ? guideId : null;
}

// True for a node of yours that came from Community (a BetterEveryDay
// node you added, or any copy of someone else's node).
export function isAddedNode(node: KnowledgeNode, userId: string | null): boolean {
    return Boolean(node.sourceNodeId) || looksLikeOldCopy(node, userId) !== null;
}

// Ties old copies to their original and brings every copy's name up to
// date with BetterEveryDay's. Run when My Nodes or Knowledge Nodes opens.
export function refreshGuideCopies(userId: string | null): boolean {
    let changed = false;
    const tied = loadNodes().map((node) => {
        const guideId = looksLikeOldCopy(node, userId);
        if (!guideId) return node;
        changed = true;
        return { ...node, sourceNodeId: guideId, updatedAt: new Date().toISOString() };
    });
    if (changed) saveNodes(tied);
    for (const node of loadNodes()) {
        if (node.userId !== userId || node.deletedAt || !node.sourceNodeId) continue;
        const original = SHOWCASE.nodes.find((item) => item.id === node.sourceNodeId);
        if (original && original.title !== node.title && renameNode(node.id, original.title, userId) === null) changed = true;
    }
    return changed;
}

// Your copy of a guide node, if it's in My Nodes.
export function myGuideCopy(title: string, userId: string | null): KnowledgeNode | null {
    const guideId = guideIdOf(title);
    const copy = guideId ? ownCopyOf(guideId, userId) : null;
    if (copy) return copy.deletedAt ? null : copy;
    return myGuideNode(title, userId);
}

export function removeGuideNode(title: string, userId: string | null): void {
    const copy = myGuideCopy(title, userId);
    if (copy) deleteKnowledgeNode(copy.id, userId);
}

// Makes the guide node yours (and its parent, so the tree comes along).
export function adoptGuideNode(title: string, userId: string | null): KnowledgeNode {
    const guide = GUIDE_NODES.find((node) => node.title === title);
    const guideId = guideIdOf(title);
    const earlier = guideId ? ownCopyOf(guideId, userId) : null;
    if (earlier?.deletedAt) restoreKnowledgeNode(earlier.id, userId);
    const mine = earlier ? (loadNodes().find((node) => node.id === earlier.id) ?? earlier) : findOrCreateNode(title, userId);
    if (guideId && mine.userId === userId && !mine.sourceNodeId) {
        saveNodes(loadNodes().map((node) => node.id === mine.id ? { ...node, sourceNodeId: guideId, updatedAt: new Date().toISOString() } : node));
    }
    if (guide?.parentTitle && mine.userId === userId) {
        const parent = myGuideNode(guide.parentTitle, userId) ?? adoptGuideNode(guide.parentTitle, userId);
        const linked = loadLinks().some((link) => link.kind === "child-of" && link.fromNodeId === mine.id && link.toNodeId === parent.id);
        if (!linked) connectNodes(mine.id, "parent", parent.title, userId);
    }
    return mine;
}

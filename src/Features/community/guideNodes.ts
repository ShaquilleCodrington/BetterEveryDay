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
import { connectNodes, findNode, findOrCreateNode, loadLinks } from "../notes/storage/knowledgeStorage";
import type { KnowledgeNode } from "../notes/types";
import { nodeLook } from "../notes/utils/nodeColors";

export interface GuideNode {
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
    return SHOWCASE_LIST.map((page) => ({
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

// Makes the guide node yours (and its parent, so the tree comes along).
export function adoptGuideNode(title: string, userId: string | null): KnowledgeNode {
    const guide = GUIDE_NODES.find((node) => node.title === title);
    const mine = findOrCreateNode(title, userId);
    if (guide?.parentTitle && mine.userId === userId) {
        const parent = myGuideNode(guide.parentTitle, userId) ?? adoptGuideNode(guide.parentTitle, userId);
        const linked = loadLinks().some((link) => link.kind === "child-of" && link.fromNodeId === mine.id && link.toNodeId === parent.id);
        if (!linked) connectNodes(mine.id, "parent", parent.title, userId);
    }
    return mine;
}

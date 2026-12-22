// ======================================================
// graphData.ts                  (added 2026-11-29)
// ------------------------------------------------------
// What the graph view shows: your nodes, the nodes they
// are directly connected to, and three kinds of line:
//
//   child     a parent to its subnode (arrow at the subnode)
//             2026-12-07: was drawn subnode -> parent.
//   related   two related nodes
//   backlink  a page on one node writes [[ ]] for another
//
// It only reads. Deleted nodes are left out, and the
// nodes above and below them stay linked.
//
// 2026-11-30: buildCommunityGraph draws the same kinds of
// line from the shared community copy only (public data),
// for the Community graph. Both builders share joinLines
// and toGraphNodes.
// ======================================================

import {
    loadGraph,
    nodeIdsByPage,
    visibleMentions,
} from "../storage/knowledgeStorage";
import {
    parentsOf,
    relatedTo,
    // 2026-11-30
    visibleGraph,
    type KnowledgeGraph,
} from "../utils/knowledgeRules";
import { nodeLook } from "../utils/nodeColors";
// 2026-11-30
import type { KnowledgeNode } from "../types";
import {
    communityNodePath,
    loadCommunity,
    type CommunityData,
} from "../../community/storage/communityStorage";

export type GraphLineKind = "child" | "related" | "backlink";

export interface GraphNodeData {
    id: string;
    title: string;
    own: boolean;
    color: string;
    topicColor: string;
    ringColor: string;
    generation: number;
    // How many lines touch it. Busier nodes are drawn larger.
    degree: number;
    path: string;
    // 2026-12-22 (Shaq): one of BetterEveryDay's shared nodes.
    official?: boolean;
}

export interface GraphLineData {
    source: string;
    target: string;
    kind: GraphLineKind;
}

// 2026-11-30: the lines between live nodes. Moved out of
// buildNodeGraph so the Community graph draws them the same way.
function joinLines(
    graph: KnowledgeGraph,
    live: KnowledgeNode[],
    mentions: { pageId: string; nodeId: string }[],
    byPage: Map<string, Set<string>>,
): GraphLineData[] {
    const liveIds = new Set(live.map(node => node.id));
    const lines: GraphLineData[] = [];
    // One line per pair. The first kind added wins, so a backlink is
    // only drawn where the nodes aren't already connected.
    const joined = new Set<string>();

    function join(source: string, target: string, kind: GraphLineKind) {
        if (source === target || !liveIds.has(source) || !liveIds.has(target)) return;

        const pair = [source, target].sort().join(" ");
        if (joined.has(pair)) return;

        joined.add(pair);
        lines.push({ source, target, kind });
    }

    for (const node of live) {
        // 2026-12-07: parent first, so the arrow points at the subnode.
        for (const parent of parentsOf(graph, node.id)) join(parent.id, node.id, "child");
    }

    for (const node of live) {
        for (const other of relatedTo(graph, node.id)) join(node.id, other.id, "related");
    }

    for (const mention of mentions) {
        for (const from of byPage.get(mention.pageId) ?? []) {
            join(from, mention.nodeId, "backlink");
        }
    }

    return lines;
}

// 2026-11-30: the drawn nodes, sized by how many lines touch them.
// Moved out of buildNodeGraph so both graphs share it.
function toGraphNodes(
    graph: KnowledgeGraph,
    shownNodes: KnowledgeNode[],
    links: GraphLineData[],
    userId: string | null,
    pathFor: (node: KnowledgeNode, own: boolean) => string,
): GraphNodeData[] {
    const degrees = new Map<string, number>();
    for (const id of links.flatMap(line => [line.source, line.target])) {
        degrees.set(id, (degrees.get(id) ?? 0) + 1);
    }

    return shownNodes.map(node => {
        const { color, topicColor, ringColor, generation } = nodeLook(graph, node);
        const own = node.userId === userId;

        return {
            id: node.id,
            title: node.title,
            own,
            color,
            topicColor,
            ringColor,
            generation,
            degree: degrees.get(node.id) ?? 0,
            path: pathFor(node, own),
        };
    });
}

export function buildNodeGraph(userId: string | null): {
    nodes: GraphNodeData[];
    links: GraphLineData[];
} {
    const graph = loadGraph(userId);
    const live = graph.nodes.filter(node => !node.deletedAt);

    // 2026-11-30: line building moved to joinLines.
    const lines = joinLines(
        graph, live, visibleMentions(userId), nodeIdsByPage(userId));

    const ownIds = new Set(live
        .filter(node => node.userId === userId)
        .map(node => node.id));
    const shown = new Set(ownIds);

    for (const line of lines) {
        if (ownIds.has(line.source)) shown.add(line.target);
        if (ownIds.has(line.target)) shown.add(line.source);
    }

    const links = lines.filter(line => shown.has(line.source) && shown.has(line.target));

    // 2026-11-30: node building moved to toGraphNodes.
    const nodes = toGraphNodes(
        graph,
        live.filter(node => shown.has(node.id)),
        links,
        userId,
        (node, own) => own ? `/nodes/${node.id}` : `/community/nodes/${node.id}`,
    );

    return { nodes, links };
}

// 2026-11-30: every public node and the lines between them, read
// only from the shared community copy, so nothing private can
// appear. Clicking a node opens its public page (see
// communityNodePath). Your own public nodes are drawn solid.
// 2026-12-10: also draws the BetterEveryDay tour (showcase.ts),
// which passes its own data and where a click goes.
export function buildCommunityGraph(
    userId: string | null,
    community: CommunityData = loadCommunity(),
    pathFor: (nodeId: string) => string = nodeId => communityNodePath(nodeId, community),
): {
    nodes: GraphNodeData[];
    links: GraphLineData[];
} {
    const graph = visibleGraph(
        { nodes: community.nodes, links: community.links }, null);
    const live = graph.nodes.filter(node => !node.deletedAt);

    const byPage = new Map<string, Set<string>>();
    for (const item of community.nodePages) {
        if (!byPage.has(item.pageId)) byPage.set(item.pageId, new Set());
        byPage.get(item.pageId)!.add(item.nodeId);
    }

    const links = joinLines(graph, live, community.mentions, byPage);

    const nodes = toGraphNodes(
        graph, live, links, userId,
        node => pathFor(node.id),
    );

    return { nodes, links };
}

// 2026-12-22 (Shaq): My Nodes also shows BetterEveryDay's own nodes (the
// guide's tree, shared with everyone and updated with the app). Where you
// have a node with the same name, yours takes its place in the tree, so
// it joins up with the rest; the others open their guide page.
export function withOfficialNodes(
    mine: { nodes: GraphNodeData[]; links: GraphLineData[] },
    official: { nodes: GraphNodeData[]; links: GraphLineData[] },
): { nodes: GraphNodeData[]; links: GraphLineData[] } {
    const myByTitle = new Map(mine.nodes.filter(node => node.own).map(node => [node.title.toLowerCase(), node.id] as const));
    const swap = new Map<string, string>();
    for (const node of official.nodes) {
        const twin = myByTitle.get(node.title.toLowerCase());
        if (twin) swap.set(node.id, twin);
    }
    const idOf = (id: string) => swap.get(id) ?? id;
    const nodes = [
        ...mine.nodes,
        ...official.nodes.filter(node => !swap.has(node.id)).map(node => ({ ...node, official: true })),
    ];
    const seen = new Set(mine.links.map(line => [line.source, line.target].sort().join(" ")));
    const links = [...mine.links];
    for (const line of official.links) {
        if (line.kind === "backlink") continue;
        const source = idOf(line.source), target = idOf(line.target);
        const pair = [source, target].sort().join(" ");
        if (source === target || seen.has(pair)) continue;
        seen.add(pair);
        links.push({ source, target, kind: line.kind });
    }
    // Lines changed, so recount how many each node has.
    const degree = new Map<string, number>();
    for (const id of links.flatMap(line => [line.source, line.target])) degree.set(id, (degree.get(id) ?? 0) + 1);
    return { nodes: nodes.map(node => ({ ...node, degree: degree.get(node.id) ?? 0 })), links };
}

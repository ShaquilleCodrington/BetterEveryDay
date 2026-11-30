// ======================================================
// graphData.ts                  (added 2026-11-29)
// ------------------------------------------------------
// What the graph view shows: your nodes, the nodes they
// are directly connected to, and three kinds of line:
//
//   child     a subnode to its parent (arrow at parent)
//   related   two related nodes
//   backlink  a page on one node writes [[ ]] for another
//
// It only reads. Deleted nodes are left out, and the
// nodes above and below them stay linked.
// ======================================================

import {
    loadGraph,
    nodeIdsByPage,
    visibleMentions,
} from "../storage/knowledgeStorage";
import { parentsOf, relatedTo } from "../utils/knowledgeRules";
import { nodeLook } from "../utils/nodeColors";

export type GraphLineKind = "child" | "related" | "backlink";

export interface GraphNodeData {
    id: string;
    title: string;
    own: boolean;
    color: string;
    topicColor: string;
    generation: number;
    // How many lines touch it. Busier nodes are drawn larger.
    degree: number;
    path: string;
}

export interface GraphLineData {
    source: string;
    target: string;
    kind: GraphLineKind;
}

export function buildNodeGraph(userId: string | null): {
    nodes: GraphNodeData[];
    links: GraphLineData[];
} {
    const graph = loadGraph(userId);
    const live = graph.nodes.filter(node => !node.deletedAt);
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
        for (const parent of parentsOf(graph, node.id)) join(node.id, parent.id, "child");
    }

    for (const node of live) {
        for (const other of relatedTo(graph, node.id)) join(node.id, other.id, "related");
    }

    const byPage = nodeIdsByPage(userId);

    for (const mention of visibleMentions(userId)) {
        for (const from of byPage.get(mention.pageId) ?? []) {
            join(from, mention.nodeId, "backlink");
        }
    }

    const ownIds = new Set(live
        .filter(node => node.userId === userId)
        .map(node => node.id));
    const shown = new Set(ownIds);

    for (const line of lines) {
        if (ownIds.has(line.source)) shown.add(line.target);
        if (ownIds.has(line.target)) shown.add(line.source);
    }

    const links = lines.filter(line => shown.has(line.source) && shown.has(line.target));

    const degrees = new Map<string, number>();
    for (const id of links.flatMap(line => [line.source, line.target])) {
        degrees.set(id, (degrees.get(id) ?? 0) + 1);
    }

    const nodes = live
        .filter(node => shown.has(node.id))
        .map(node => {
            const { color, topicColor, generation } = nodeLook(graph, node);
            const own = node.userId === userId;

            return {
                id: node.id,
                title: node.title,
                own,
                color,
                topicColor,
                generation,
                degree: degrees.get(node.id) ?? 0,
                path: own ? `/nodes/${node.id}` : `/community/nodes/${node.id}`,
            };
        });

    return { nodes, links };
}
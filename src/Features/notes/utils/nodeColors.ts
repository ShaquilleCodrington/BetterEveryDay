// ======================================================
// nodeColors.ts                 (added 2026-11-29)
// ------------------------------------------------------
// Topic, generation and color rules for nodes.
//
//   Topic       the top node above this one.
//   Generation  1 for a topic, 2 for its subnodes, and so on.
//   Color       the node's own color if one was picked,
//               otherwise the color set for its generation.
//
// A node's place comes only from "child-of" links made by
// that node's owner, so nobody else can move your node to
// another topic or change its color. With several parents,
// the shortest way to a top node wins, then the oldest.
//
// Nothing about topic or generation is stored on a node.
// It is worked out from the links you can see, so a
// private parent never shows through in Community.
// ======================================================

import type { KnowledgeNode } from "../types";
import { parentsOf, type KnowledgeGraph } from "./knowledgeRules";

export function placeInTree(graph: KnowledgeGraph, node: KnowledgeNode) {
    const owners = new Map(graph.nodes.map(item => [item.id, item.userId] as const));
    const own: KnowledgeGraph = {
        nodes: graph.nodes,
        links: graph.links.filter(link => owners.get(link.fromNodeId) === link.userId),
    };

    const seen = new Set([node.id]);
    let level = [node];

    for (let generation = 1; level.length > 0; generation++) {
        const tops = level.filter(item => parentsOf(own, item.id).length === 0);

        if (tops.length > 0) {
            const [topic] = tops.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            return { topic, generation };
        }

        level = level
            .flatMap(item => parentsOf(own, item.id))
            .filter(item => !seen.has(item.id) && seen.add(item.id));
    }

    // Only reachable if links form a loop.
    return { topic: node, generation: 1 };
}

    /* ---------- Generation colors (a setting on this device) ---------- */

const GENERATION_KEY = "knowledge.generationHues";

// Generations 1, 2, 3, and 4 and up.
export const DEFAULT_GENERATION_HUES = [215, 160, 40, 285];

export function loadGenerationHues(): number[] {
    const data = localStorage.getItem(GENERATION_KEY);
    return data ? (JSON.parse(data) as number[]) : [...DEFAULT_GENERATION_HUES];
}

export function saveGenerationHues(hues: number[]): void {
    localStorage.setItem(GENERATION_KEY, JSON.stringify(hues));
}

export const hueColor = (hue: number) => `hsl(${hue}, 80%, 62%)`;

export function nodeHue(node: KnowledgeNode, generation: number): number {
    const hues = loadGenerationHues();
    return node.color ?? hues[Math.min(generation, hues.length) - 1];
}

// Everything needed to draw one node.
export function nodeLook(graph: KnowledgeGraph, node: KnowledgeNode) {
    const { topic, generation } = placeInTree(graph, node);

    return {
        topic,
        generation,
        color: hueColor(nodeHue(node, generation)),
        topicColor: hueColor(nodeHue(topic, 1)),
    };
}
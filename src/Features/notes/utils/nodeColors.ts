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
// 2026-12-16 (Shaq): his exact colours, as hex. A colour the user picks on
// the colour ring is still saved as a hue (a number); both kinds work.
export type GenerationColor = number | string;
export const DEFAULT_GENERATION_HUES: GenerationColor[] = ["#4F67FF", "#6F2073", "#1EDF85", "#AE3767"];

export function loadGenerationHues(): GenerationColor[] {
    const data = localStorage.getItem(GENERATION_KEY);
    return data ? (JSON.parse(data) as GenerationColor[]) : [...DEFAULT_GENERATION_HUES];
}

export function saveGenerationHues(hues: GenerationColor[]): void {
    localStorage.setItem(GENERATION_KEY, JSON.stringify(hues));
}

export const hueColor = (hue: GenerationColor) => (typeof hue === "string" ? hue : `hsl(${hue}, 80%, 62%)`);

// The colour ring works in hues, so a hex colour is shown at its own hue.
export function hueOf(color: GenerationColor): number {
    if (typeof color === "number") return color;
    const hex = color.replace("#", "");
    const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return 0;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
}

export function nodeHue(node: KnowledgeNode, generation: number): GenerationColor {
    const hues = loadGenerationHues();
    return node.color ?? hues[Math.min(generation, hues.length) - 1];
}

// 2026-12-16 (Shaq): the ring is the parent's color, so you can read the
// generations: a green node with a blue ring hangs off a blue node, an
// orange one with a green ring off a green one. A top node's ring is its
// own color. Picking your own color for a node still works.
function parentOnTheWayUp(graph: KnowledgeGraph, node: KnowledgeNode, generation: number) {
    if (generation <= 1) return null;
    const owners = new Map(graph.nodes.map(item => [item.id, item.userId] as const));
    const own: KnowledgeGraph = {
        nodes: graph.nodes,
        links: graph.links.filter(link => owners.get(link.fromNodeId) === link.userId),
    };
    const parents = parentsOf(own, node.id);
    return parents.find(parent => placeInTree(graph, parent).generation === generation - 1) ?? parents[0] ?? null;
}

// Everything needed to draw one node.
export function nodeLook(graph: KnowledgeGraph, node: KnowledgeNode) {
    const { topic, generation } = placeInTree(graph, node);
    const color = hueColor(nodeHue(node, generation));
    const parent = parentOnTheWayUp(graph, node, generation);

    return {
        topic,
        generation,
        color,
        topicColor: hueColor(nodeHue(topic, 1)),
        ringColor: parent ? hueColor(nodeHue(parent, generation - 1)) : color,
    };
}
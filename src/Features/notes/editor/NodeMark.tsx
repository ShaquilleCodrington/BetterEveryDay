// ======================================================
// NodeMark.tsx                  (added 2026-11-29)
// ------------------------------------------------------
// The colored dot beside a node's name. The fill is the
// node's color; the ring is its topic's color.
// ======================================================

import type { KnowledgeNode } from "../types";
import type { KnowledgeGraph } from "../utils/knowledgeRules";
import { nodeLook } from "../utils/nodeColors";

export function ColorDot({ color, ring = color }: { color: string; ring?: string }) {
    return (
        <span
            aria-hidden="true"
            style={{
                display: "inline-block", width: "9px", height: "9px",
                flexShrink: 0, borderRadius: "50%", background: color,
                border: `2px solid ${ring}`, marginRight: "6px",
            }}
        />
    );
}

export default function NodeMark({ node, graph }: {
    node: KnowledgeNode;
    graph: KnowledgeGraph;
}) {
    const { topic, generation, color, topicColor } = nodeLook(graph, node);

    return (
        <span role="img" aria-label={`Topic: ${topic.title}, generation ${generation}`}>
            <ColorDot color={color} ring={topicColor} />
        </span>
    );
}
// ======================================================
// NodeGraph.tsx                 (added 2026-11-29)
// ------------------------------------------------------
// The graph view of your nodes.
// 2026-11-29: it is a view inside My Nodes, under the same
// title and List / Graph switch.
//
// Drag a node to move it, drag the background to pan,
// scroll to zoom, and click a node to open it.
//
//   Fill     the node's own color, or its generation color
//   Ring     its topic's color
//   Faded    someone else's node
//
// Drawing and physics: react-force-graph-2d (MIT).
//
// 2026-11-30: `community` draws the Community graph
// instead: public nodes only, from the shared community
// copy (buildCommunityGraph). Faded = someone else's.
// ======================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import ForceGraph2D, {
    type ForceGraphMethods,
    type LinkObject,
    type NodeObject,
} from "react-force-graph-2d";

import { ColorDot } from "../editor/NodeMark";
import { SHOWCASE, showcasePagePath, showcaseSlug } from "../../community/showcase";
import { hueColor, loadGenerationHues } from "../utils/nodeColors";
import {
    buildNodeGraph,
    // 2026-11-30
    buildCommunityGraph,
    type GraphLineData,
    type GraphNodeData,
} from "./graphData";
import { gravityForce, PHYSICS, spacingForce } from "./graphPhysics";

type DrawnNode = NodeObject<GraphNodeData>;
type DrawnLine = LinkObject<GraphNodeData, GraphLineData>;

const radius = (node: GraphNodeData) => 5 + Math.min(node.degree, 8) * 0.8;

// 2026-12-07: parent -> subnode lines are silver, so they stand
// apart from related lines and backlinks.
const LINE_COLOR = "rgba(160,175,210,0.55)";
const PARENT_LINE_COLOR = "rgba(205,210,220,0.9)";

const DASHES: Record<GraphLineData["kind"], number[] | null> = {
    child: null,
    related: [5, 3],
    backlink: [2, 3],
};

const LEGEND_LINES = [
    // 2026-12-07: parent -> subnode, in silver.
    { label: "Parent → subnode", style: "solid", color: PARENT_LINE_COLOR },
    { label: "Related", style: "dashed", color: "currentColor" },
    { label: "Backlink", style: "dotted", color: "currentColor" },
];

function Legend() {
    const hues = loadGenerationHues();

    return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", opacity: 0.8, fontSize: "13px" }}>
            {hues.map((hue, index) => (
                <span key={index}>
                    <ColorDot color={hueColor(hue)} />
                    Generation {index + 1}{index === hues.length - 1 ? " and up" : ""}
                </span>
            ))}
            {LEGEND_LINES.map(line => (
                <span key={line.label} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <span style={{ width: "24px", borderTop: `2px ${line.style} ${line.color}` }} />
                    {line.label}
                </span>
            ))}
            <span>Ring = topic color · Faded = someone else's</span>
        </div>
    );
}

// version changes whenever the stored nodes may have changed.
export default function NodeGraph({ userId, version, community = false, showcase = false }: {
    userId: string | null;
    version: number;
    // 2026-11-30: true = the public Community graph.
    community?: boolean;
    // 2026-12-10: true = the BetterEveryDay tour (showcase.ts).
    showcase?: boolean;
}) {
    const navigate = useNavigate();
    const area = useRef<HTMLDivElement>(null);
    const graphRef = useRef<ForceGraphMethods<DrawnNode, DrawnLine> | undefined>(undefined);
    const [size, setSize] = useState({ width: 0, height: 0 });
    // The view is fitted once, then left where you put it.
    const fitted = useRef(false);
    // 2026-12-07: true once you zoom, pan or drag, so the
    // automatic fit never moves the view out from under you.
    const touched = useRef(false);

    // The same text means nothing changed, so the layout isn't restarted.
    // 2026-11-30: Community reads only the public copy.
    const dataText = useMemo(
        () => JSON.stringify(
            showcase
                ? buildCommunityGraph(userId, SHOWCASE, id => showcasePagePath(showcaseSlug(id) ?? ""))
                : community ? buildCommunityGraph(userId) : buildNodeGraph(userId)),
        [userId, version, community, showcase]);

    // Nodes keep their places when the data changes.
    const drawn = useRef(new Map<string, DrawnNode>());
    const data = useMemo(() => {
        const next = JSON.parse(dataText) as ReturnType<typeof buildNodeGraph>;
        const nodes: DrawnNode[] = next.nodes.map(node =>
            Object.assign(drawn.current.get(node.id) ?? {}, node));

        drawn.current = new Map(nodes.map(node => [String(node.id), node]));
        return { nodes, links: next.links as DrawnLine[] };
    }, [dataText]);

    // The canvas needs its size in pixels.
    useEffect(() => {
        const element = area.current;
        if (!element) return;

        const observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            setSize({ width: Math.floor(width), height: Math.floor(height) });
        });

        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const ready = size.width > 0 && size.height > 0 && data.nodes.length > 0;

    useEffect(() => {
        const graph = graphRef.current;
        if (!ready || !graph) return;

        const charge = graph.d3Force("charge");
        charge?.strength(PHYSICS.repel);
        charge?.distanceMax(PHYSICS.repelRange);
        graph.d3Force("link")?.distance(
            (line: GraphLineData) => PHYSICS.length[line.kind]);
        graph.d3Force("gravity", gravityForce(PHYSICS.gravity) as never);
        graph.d3Force("spacing", spacingForce(PHYSICS.spacing) as never);
        graph.d3ReheatSimulation();
    }, [ready, data]);

    const fit = useCallback(() => {
        graphRef.current?.zoomToFit(400, 60);

        // A few nodes shouldn't be blown up to fill the screen.
        window.setTimeout(() => {
            const graph = graphRef.current;
            if (graph && graph.zoom() > 2.5) graph.zoom(2.5, 200);
        }, 450);
    }, []);

    // 2026-12-07: the graph starts fitted. It fits right after
    // the first layout ticks (warmupTicks), then once more when
    // the layout settles (onEngineStop), unless you have already
    // moved the view. Before, the one fit came at 1.5 s while the
    // nodes were still spreading for 8 s, so they ended up
    // off screen until you pressed Fit to screen.
    useEffect(() => {
        if (!ready || fitted.current) return;

        const timer = window.setTimeout(() => {
            if (!touched.current) fit();
        }, 50);

        return () => window.clearTimeout(timer);
    }, [ready, fit]);

    const fitWhenSettled = useCallback(() => {
        if (fitted.current || touched.current) return;
        fitted.current = true;
        fit();
    }, [fit]);

    function drawNode(node: DrawnNode, context: CanvasRenderingContext2D, scale: number) {
        const x = node.x ?? 0;
        const y = node.y ?? 0;
        const size = radius(node);

        context.save();
        context.globalAlpha = node.own ? 1 : 0.5;

        context.beginPath();
        context.arc(x, y, size, 0, 2 * Math.PI);
        context.fillStyle = node.color;
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = node.topicColor;
        context.stroke();

        // Labels are hidden when zoomed far out, except for topics.
        if (scale > 0.7 || node.generation === 1) {
            const title = node.title.length > 32
                ? `${node.title.slice(0, 31)}…` : node.title;

            context.font = `${12 / scale}px sans-serif`;
            context.textAlign = "center";
            context.textBaseline = "top";
            // Follows the app's text color.
            context.fillStyle = area.current
                ? getComputedStyle(area.current).color : "#fff";
            context.fillText(title, x, y + size + 3 / scale);
        }

        context.restore();
    }

    return (
        // 2026-11-29: fills the space under My Nodes' title.
        <div style={{
            display: "flex", flexDirection: "column", flex: 1, minHeight: 0,
        }}>
            <div style={{ padding: "12px 0" }}>
                <Legend />
                <div style={{
                    display: "flex", flexWrap: "wrap", alignItems: "center",
                    justifyContent: "space-between", gap: "12px", marginTop: "8px",
                }}>
                    <span style={{ opacity: 0.65, fontSize: "13px" }}>
                        Click a node to open its page. Drag to move or pan, and scroll to zoom.
                    </span>
                    {data.nodes.length > 0 && (
                        <button type="button" onClick={fit}>Fit to screen</button>
                    )}
                </div>
            </div>

            <div
                ref={area}
                className="glass-panel"
                // 2026-12-07: any zoom, pan or drag stops the automatic fit.
                onPointerDown={() => { touched.current = true; }}
                onWheel={() => { touched.current = true; }}
                style={{
                    flex: 1, minHeight: "320px", overflow: "hidden", padding: 0,
                }}
            >
                {data.nodes.length === 0 && (
                    <p style={{ opacity: 0.65, padding: "24px" }}>
                        {/* 2026-11-30 */}
                        {community
                            ? "Nothing has been published yet."
                            : "No nodes yet. Create one in the list view, or type [[Name]] on a page."}
                    </p>
                )}

                {ready && (
                    <ForceGraph2D<GraphNodeData, GraphLineData>
                        ref={graphRef}
                        width={size.width}
                        height={size.height}
                        graphData={data}
                        // These tooltips draw text as HTML. Other people's
                        // titles must never run as HTML, so they stay off.
                        nodeLabel={() => ""}
                        linkLabel={() => ""}
                        nodeCanvasObject={drawNode}
                        nodePointerAreaPaint={(node, color, context) => {
                            context.fillStyle = color;
                            context.beginPath();
                            context.arc(node.x ?? 0, node.y ?? 0, radius(node) + 3, 0, 2 * Math.PI);
                            context.fill();
                        }}
                        linkColor={line => line.kind === "child" ? PARENT_LINE_COLOR : LINE_COLOR}
                        linkWidth={line => line.kind === "related" ? 1 : 1.5}
                        linkLineDash={line => DASHES[line.kind]}
                        linkDirectionalArrowLength={line => line.kind === "child" ? 5 : 0}
                        // Stops the arrow at the subnode's edge.
                        linkDirectionalArrowRelPos={0.85}
                        d3VelocityDecay={PHYSICS.damping}
                        d3AlphaDecay={PHYSICS.cooling}
                        // 2026-12-07: more layout before the first frame, so
                        // the first fit is close to the final one.
                        warmupTicks={60}
                        cooldownTime={8000}
                        onEngineStop={fitWhenSettled}
                        onNodeClick={node => navigate(node.path)}
                    />
                )}
            </div>
        </div>
    );
}
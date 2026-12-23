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
//   Ring     its parent's color (2026-12-16; a top node: its own)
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
import { useTheme } from "../../../Data/workspaceMode";
import { SHOWCASE, showcasePagePath, showcaseSlug } from "../../community/showcase";
import { isAddedNode } from "../../community/guideNodes";
import { loadNodes } from "../storage/knowledgeStorage";
import { MORE_PREFIX, passesFilters, stepDownView, type NodeFilters } from "./nodeFilters";
import { hueColor, loadGenerationHues } from "../utils/nodeColors";
import {
    buildNodeGraph,
    // 2026-11-30
    buildCommunityGraph,
    withOfficialNodes,
    type GraphLineData,
    type GraphNodeData,
} from "./graphData";
import { calmForce, gravityForce, PHYSICS, spacingForce } from "./graphPhysics";

// 2026-12-22 (Shaq): My Nodes filters: created by you / by others, and
// single nodes you hid.
function filtered(data: ReturnType<typeof buildNodeGraph>, filters: NodeFilters | null, userId: string | null) {
    if (!filters) return data;
    const stored = new Map(loadNodes().map(node => [node.id, node] as const));
    const keep = new Set(data.nodes.filter(node => {
        const record = stored.get(node.id);
        const byYou = node.own && !(record && isAddedNode(record, userId));
        return passesFilters(filters, byYou, node.id);
    }).map(node => node.id));
    return {
        nodes: data.nodes.filter(node => keep.has(node.id)),
        links: data.links.filter(line => keep.has(line.source) && keep.has(line.target)),
    };
}

// A line's end is an id until the layout swaps in the node itself.
const endId = (end: unknown): string =>
    typeof end === "object" && end !== null ? String((end as { id?: unknown }).id) : String(end);

type DrawnNode = NodeObject<GraphNodeData>;
type DrawnLine = LinkObject<GraphNodeData, GraphLineData>;

const radius = (node: GraphNodeData) => 5 + Math.min(node.degree, 8) * 0.8;

// 2026-12-07: parent -> subnode lines are silver, so they stand
// apart from related lines and backlinks.
const LINE_COLOR = "rgba(160,175,210,0.55)";

// 2026-12-16 (Shaq): trees of knowledge, not a glob of lines.
//  - Parent -> subnode lines get darker the further from the top they
//    are: a first-generation line (everything hangs off the top node)
//    says the least, so it's the faintest.
//  - Related lines are a different colour (the light sidebar's purple)
//    and get brighter the more links the two ends have.
const TREE_RGB = "140,150,180";
const RELATED_RGB = "121,92,255";
// 2026-12-16 (Shaq): on dark mode the same lines are lighter, every one by
// the same step, so they read as well as they do on light mode.
const TREE_RGB_DARK = "205,212,235";
const RELATED_RGB_DARK = "176,160,255";
const DARK_LIFT = 1.5;
function lineRgba(rgb: string, alpha: number, dark: boolean): string {
    return `rgba(${rgb},${Math.min(1, dark ? alpha * DARK_LIFT : alpha)})`;
}
function treeAlpha(childGeneration: number): number {
    if (childGeneration <= 2) return 0.18;
    if (childGeneration === 3) return 0.5;
    return 0.8;
}
function relatedAlpha(links: number): number {
    return Math.min(0.9, 0.3 + 0.12 * links);
}
// Each kind of line pulls this hard: related lines barely pull, so the
// trees stay apart, and a first-generation line is long and loose.
const PULL = { child: 0.7, related: 0.04, backlink: 0.02 };

const DASHES: Record<GraphLineData["kind"], number[] | null> = {
    child: null,
    related: [5, 3],
    backlink: [2, 3],
};

const LEGEND_LINES = [
    // 2026-12-07: parent -> subnode, in silver.
    { label: "Parent → subnode (darker = further down)", style: "solid", color: `rgba(${TREE_RGB},0.8)` },
    { label: "Related (brighter = more links)", style: "dashed", color: `rgb(${RELATED_RGB})` },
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
            <span>Ring = parent's color · Faded = someone else's</span>
        </div>
    );
}

// version changes whenever the stored nodes may have changed.
export default function NodeGraph({ userId, version, community = false, showcase = false, filters = null }: {
    // 2026-12-22 (Shaq): My Nodes filters and the step-down view (nodeFilters.ts).
    filters?: NodeFilters | null;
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
                // 2026-12-22 (Shaq): BetterEveryDay's own nodes show with
                // everything shared in Knowledge Nodes; My Nodes is only yours.
                // 2026-12-22 (Shaq): Community gets the same filters.
                : community ? filtered(withOfficialNodes(buildCommunityGraph(userId),
                        buildCommunityGraph(userId, SHOWCASE, id => showcasePagePath(showcaseSlug(id) ?? ""))), filters, userId)
                    : filtered(buildNodeGraph(userId), filters, userId)),
        [userId, version, community, showcase, filters]);

    // 2026-12-22 (Shaq): where you've stepped down to, and which "+ more"
    // you opened. Only in My Nodes.
    const stepping = Boolean(filters) && !showcase;
    const [focusId, setFocusId] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
    const view = useMemo(() => {
        const full = JSON.parse(dataText) as ReturnType<typeof buildNodeGraph>;
        if (!stepping || !filters) return { ...full, path: [] as GraphNodeData[] };
        return stepDownView(full, focusId, filters.generations, filters.children, expanded);
    }, [dataText, stepping, filters, focusId, expanded]);
    const viewText = JSON.stringify({ nodes: view.nodes, links: view.links });
    // A new place in the tree is fitted to the screen again.
    function stepTo(id: string | null) {
        setFocusId(id);
        touched.current = false;
        fitted.current = false;
        window.setTimeout(() => { if (!touched.current) fit(); }, 700);
    }

    // Nodes keep their places when the data changes.
    const drawn = useRef(new Map<string, DrawnNode>());
    const data = useMemo(() => {
        const next = JSON.parse(viewText) as ReturnType<typeof buildNodeGraph>;
        const nodes: DrawnNode[] = next.nodes.map(node =>
            Object.assign(drawn.current.get(node.id) ?? {}, node));

        drawn.current = new Map(nodes.map(node => [String(node.id), node]));
        // 2026-12-16 (Shaq): in the guide, a page naming another isn't drawn
        // as a line; the trees and related lines say how things connect.
        const links = (next.links as DrawnLine[]).filter(line => !(showcase && line.kind === "backlink"));
        return { nodes, links };
    }, [viewText, showcase]);

    // 2026-12-16: how deep each node is, and how many related lines it has.
    const [theme] = useTheme();
    const dark = theme !== "light";
    const lineLook = useMemo(() => {
        const generation = new Map(data.nodes.map(node => [String(node.id), node.generation]));
        const related = new Map<string, number>();
        for (const line of data.links) {
            if (line.kind !== "related") continue;
            for (const end of [endId(line.source), endId(line.target)]) related.set(end, (related.get(end) ?? 0) + 1);
        }
        return {
            color(line: DrawnLine): string {
                if (line.kind === "child") return lineRgba(dark ? TREE_RGB_DARK : TREE_RGB, treeAlpha(generation.get(endId(line.target)) ?? 2), dark);
                if (line.kind === "related") {
                    const links = (related.get(endId(line.source)) ?? 0) + (related.get(endId(line.target)) ?? 0);
                    return lineRgba(dark ? RELATED_RGB_DARK : RELATED_RGB, relatedAlpha(links), dark);
                }
                return LINE_COLOR;
            },
            length(line: DrawnLine): number {
                if (line.kind !== "child") return PHYSICS.length[line.kind];
                // First generation: long, so each tree gets its own space.
                return (generation.get(endId(line.target)) ?? 2) <= 2 ? PHYSICS.length.child * 2.6 : PHYSICS.length.child * 1.4;
            },
        };
    }, [data, dark]);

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
        graph.d3Force("link")
            ?.distance((line: DrawnLine) => lineLook.length(line))
            .strength((line: DrawnLine) => PULL[line.kind]);
        graph.d3Force("gravity", gravityForce(PHYSICS.gravity) as never);
        graph.d3Force("spacing", spacingForce(PHYSICS.spacing) as never);
        // 2026-12-16 (Shaq): dragging a node far threw the rest around.
        graph.d3Force("calm", calmForce(PHYSICS.maxSpeed) as never);
        graph.d3ReheatSimulation();
    }, [ready, data, lineLook]);

    const keepInView = useCallback((node: DrawnNode) => {
        const graph = graphRef.current;
        if (!graph || size.width === 0) return;
        const edge = radius(node) + 4;
        const topLeft = graph.screen2GraphCoords(edge, edge);
        const bottomRight = graph.screen2GraphCoords(size.width - edge, size.height - edge);
        const clamp = (value: number | undefined, low: number, high: number) =>
            Math.min(Math.max(value ?? 0, low), high);
        node.fx = node.x = clamp(node.fx ?? node.x, topLeft.x, bottomRight.x);
        node.fy = node.y = clamp(node.fy ?? node.y, topLeft.y, bottomRight.y);
    }, [size.width, size.height]);

    const fit = useCallback(() => {
        graphRef.current?.zoomToFit(400, 60);

        // A few nodes shouldn't be blown up to fill the screen.
        window.setTimeout(() => {
            const graph = graphRef.current;
            if (graph && graph.zoom() > 4) graph.zoom(4, 200);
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

    // 2026-12-16 (Shaq): always open fitted to the screen. The space the
    // graph sits in can still be growing after the first fit, so it fits
    // again when its size changes, until you move the view yourself.
    useEffect(() => {
        if (!ready || touched.current) return;
        const timer = window.setTimeout(() => { if (!touched.current) fit(); }, 120);
        return () => window.clearTimeout(timer);
    }, [ready, size.width, size.height, fit]);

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
        // 2026-12-16 (Shaq): the guide's nodes are drawn at full colour.
        context.globalAlpha = node.own || node.official || showcase ? 1 : 0.5;

        context.beginPath();
        context.arc(x, y, size, 0, 2 * Math.PI);
        context.fillStyle = node.color;
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = node.ringColor;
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
                        {stepping
                            ? "Click a node to step down to it, and click it again to open its page. A name with \"+ more\" shows the rest of that node's children. Drag to move or pan, and scroll to zoom."
                            : "Click a node to open its page. Drag to move or pan, and scroll to zoom."}
                    </span>
                    {data.nodes.length > 0 && (
                        <button type="button" onClick={fit}>Fit to screen</button>
                    )}
                </div>
                {/* 2026-12-22 (Shaq): where you are, and the way back up. */}
                {stepping && (
                    <nav className="node-path" aria-label="Where you are in the graph">
                        <button type="button" className={focusId ? undefined : "btn-primary"} onClick={() => stepTo(null)}>Top</button>
                        {view.path.map((node) => (
                            <span key={node.id} className="node-path__step">
                                <span aria-hidden="true">›</span>
                                <button type="button" className={node.id === focusId ? "btn-primary" : undefined}
                                    onClick={() => (node.id === focusId ? navigate(node.path) : stepTo(node.id))}
                                    title={node.id === focusId ? "Open its page" : "Step back to here"}>
                                    {node.title}
                                </button>
                            </span>
                        ))}
                        {focusId && view.path.length > 1 && (
                            <button type="button" onClick={() => stepTo(view.path[view.path.length - 2].id)}>Up one level</button>
                        )}
                    </nav>
                )}
            </div>

            <div
                ref={area}
                className="glass-panel"
                // 2026-12-07: any zoom, pan or drag stops the automatic fit.
                onPointerDown={() => { touched.current = true; }}
                onWheel={() => { touched.current = true; }}
                style={{
                    // 2026-12-16: taller, so a fitted graph is big enough to read.
                    flex: 1, minHeight: "max(420px, 62vh)", overflow: "hidden", padding: 0,
                    // 2026-12-22: a drag never selects page text or scrolls the page.
                    userSelect: "none", touchAction: "none", overscrollBehavior: "contain",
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
                        linkColor={line => lineLook.color(line)}
                        linkWidth={line => line.kind === "related" ? 1.4 : 1.5}
                        linkLineDash={line => DASHES[line.kind]}
                        linkDirectionalArrowLength={line => line.kind === "child" ? 5 : 0}
                        // Stops the arrow at the subnode's edge.
                        linkDirectionalArrowRelPos={0.85}
                        d3VelocityDecay={PHYSICS.damping}
                        d3AlphaDecay={PHYSICS.cooling}
                        // 2026-12-07: more layout before the first frame, so
                        // the first fit is close to the final one.
                        warmupTicks={140}
                        // 2026-12-16: a node you drag stays where you put it.
                        // 2026-12-22 (Shaq): dragging could carry a node off the
                        // edge, where it stayed stuck out of sight; it now stops
                        // at the edge of the graph's space.
                        onNodeDrag={keepInView}
                        onNodeDragEnd={node => { keepInView(node); node.fx = node.x; node.fy = node.y; }}
                        cooldownTime={8000}
                        onEngineStop={fitWhenSettled}
                        onNodeClick={node => {
                            // 2026-12-22 (Shaq): click to step down to a node;
                            // click the one you're on to open its page.
                            if (!stepping) { navigate(node.path); return; }
                            if (node.id.startsWith(MORE_PREFIX)) {
                                const parentId = node.id.slice(MORE_PREFIX.length);
                                setExpanded(open => new Set([...open, parentId]));
                            } else if (node.id !== focusId) stepTo(node.id);
                            else navigate(node.path);
                        }}
                    />
                )}
            </div>
        </div>
    );
}
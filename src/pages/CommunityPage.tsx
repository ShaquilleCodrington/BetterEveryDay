// ======================================================
// CommunityPage.tsx            (added 2026-11-29)
// ------------------------------------------------------
// /community                    Feedback Board (first)
// /community/nodes              every public node
// /community/nodes/<node>...    one node. Nested: the path
//                               is how you got there, and
//                               the last ID picks it.
//
// 2026-11-29
// The board is the existing FeedbackPage. The node
// screens show only the shared community copy
// (communityStorage). A new Community section is one more
// entry in SECTIONS and one more branch below.
// ======================================================

import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";

import FeedbackPage from "./FeedbackPage";
import NodeMark, { ColorDot } from "../Features/notes/editor/NodeMark";
import { nodeLook } from "../Features/notes/utils/nodeColors";

import {
    listCommunityNodes,
    loadCommunity,
    loadCommunityNode,
} from "../Features/community/storage/communityStorage";
import PublicPageView from "../Features/community/editor/PublicPageView";
import type { KnowledgeNode, PageBundle } from "../Features/notes/types";
import {
    childrenOf,
    parentsOf,
    relatedTo,
    // 2026-11-29
    visibleGraph,
    type KnowledgeGraph,
} from "../Features/notes/utils/knowledgeRules";

import { autoSync } from "../Services/Snapshot/syncManager";
import { KNOWLEDGE_SYNCED_EVENT } from "../Services/Snapshot/knowledgeSync";

interface CommunityPageProps {
    userId: string;
}

const muted = { opacity: 0.65 } as const;
// Same link blue as the back button on the Deleted page.
const linkStyle = { color: "rgba(160,190,255,0.9)" } as const;

// A node already in the path goes back to that point.
function pathTo(trail: string[], nodeId: string): string {
    const index = trail.indexOf(nodeId);
    const next = index === -1 ? [...trail, nodeId] : trail.slice(0, index + 1);
    // 2026-11-29
    return `/community/nodes/${next.join("/")}`;
}

// Topic and generation come from public links only.
const publicGraph = (): KnowledgeGraph => {
    const { nodes, links } = loadCommunity();
    return visibleGraph({ nodes, links }, null);
};

function NodeLinks({ title, nodes, trail, graph }: {
    graph: KnowledgeGraph;
    title: string;
    nodes: KnowledgeNode[];
    trail: string[];
}) {
    if (nodes.length === 0) return null;

    return (
        <section>
            <h3>{title}</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
                {nodes.map(node => (
                    // 2026-11-29
                    <span key={node.id}>
                        <NodeMark node={node} graph={graph} />
                        <Link to={pathTo(trail, node.id)} style={linkStyle}>
                            {node.title}
                        </Link>
                    </span>
                ))}
            </div>
        </section>
    );
}

function PageCard({ bundle, userId }: { bundle: PageBundle; userId: string }) {
    return (
        <article className="glass-panel" style={{ padding: "20px", marginTop: "16px" }}>
            <h2 style={{ marginTop: 0 }}>
                {bundle.page.title}
                {bundle.userId === userId && (
                    <span style={{ ...muted, fontSize: "13px" }}> · Your page</span>
                )}
            </h2>
            <PublicPageView bundle={bundle} />
        </article>
    );
}

function NodeList() {
    const nodes = listCommunityNodes();
    // 2026-11-29
    const graph = publicGraph();

    return (
        <>
            <h1>Knowledge Nodes</h1>
            <p style={muted}>
                Only what people have made public appears here. Publish a node
                from My Nodes, or a page from a notebook or journey.
            </p>
            <hr style={{ margin: "24px 0" }} />

            {nodes.length === 0 ? (
                <p style={muted}>Nothing has been published yet.</p>
            ) : (
                // 2026-11-29
                nodes.map(({ node, pageCount }) => {
                    const { topic, generation } = nodeLook(graph, node);

                    return (
                        <div key={node.id} style={{ padding: "6px 0" }}>
                            <NodeMark node={node} graph={graph} />
                            <Link to={`/community/nodes/${node.id}`} style={linkStyle}>
                                {node.title}
                            </Link>
                            <span style={muted}>
                                {" "}· Topic: {topic.title} · Generation {generation}
                                {" "}· {pageCount} {pageCount === 1 ? "page" : "pages"}
                            </span>
                        </div>
                    );
                })
            )}
        </>
    );
}

function NodeView({ trail, userId }: { trail: string[]; userId: string }) {
    const nodeId = trail[trail.length - 1];
    const data = loadCommunityNode(nodeId);
    // 2026-11-29
    const look = data && nodeLook(data.graph, data.node);
    const titles = new Map(
        loadCommunity().nodes.map(node => [node.id, node.title] as const));

    return (
        <>
            {/* The way you got here */}
            <nav style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <Link to="/community/nodes" style={linkStyle}>Knowledge Nodes</Link>
                {trail.slice(0, -1).map(id => (
                    <span key={id}>
                        / <Link to={pathTo(trail, id)} style={linkStyle}>{titles.get(id) ?? "Unavailable"}</Link>
                    </span>
                ))}
            </nav>

            {/* 2026-11-29 */}
            {!data || !look ? (
                <p style={muted}>This node isn't in the community.</p>
            ) : (
                <>
                    <h1 style={{ marginBottom: "4px" }}>
                        <NodeMark node={data.node} graph={data.graph} />
                        {data.node.title}
                    </h1>
                    <p style={{ ...muted, marginTop: 0 }}>
                        <ColorDot color={look.topicColor} />
                        Topic: {look.topic.title} · Generation {look.generation}
                    </p>

                    {data.node.deletedAt && (
                        <p style={muted}>The owner deleted this node.</p>
                    )}

                    {/* 2026-11-29 */}
                    <NodeLinks graph={data.graph} title="Parents" nodes={parentsOf(data.graph, nodeId)} trail={trail} />
                    <NodeLinks graph={data.graph} title="Children" nodes={childrenOf(data.graph, nodeId)} trail={trail} />
                    <NodeLinks graph={data.graph} title="Related" nodes={relatedTo(data.graph, nodeId)} trail={trail} />

                    {data.pages.length === 0 && (
                        <p style={muted}>No public pages on this node yet.</p>
                    )}

                    {data.pages.map(bundle => (
                        <PageCard key={bundle.id} bundle={bundle} userId={userId} />
                    ))}

                    <hr style={{ margin: "24px 0" }} />

                    {/* 2026-11-29 */}
                    <NodeLinks graph={data.graph} title="Links to" nodes={data.linksTo} trail={trail} />
                    <NodeLinks graph={data.graph} title="Backlinks" nodes={data.backlinkNodes} trail={trail} />

                    {data.backlinkNodes.length === 0 && (
                        <p style={muted}>No backlinks yet.</p>
                    )}
                </>
            )}
        </>
    );
}

// 2026-11-29
// The Community sections, in the order they're shown.
const SECTIONS = [
    { label: "Feedback Board", path: "/community" },
    { label: "Knowledge Nodes", path: "/community/nodes" },
];

function NodeSection({ trail, userId }: { trail: string[]; userId: string }) {
    // Bumping this redraws the page from local storage.
    const [, setVersion] = useState(0);

    // 2026-11-29
    // Sync when the section opens, and redraw when the community copy changes.
    useEffect(() => {
        const reload = () => setVersion(version => version + 1);
        window.addEventListener(KNOWLEDGE_SYNCED_EVENT, reload);

        void autoSync(userId);

        return () => {
            window.removeEventListener(KNOWLEDGE_SYNCED_EVENT, reload);
        };
    }, [userId]);

    return (
        // 2026-11-29
        <div style={{ height: "100%", overflowY: "auto", overflowX: "hidden", background: "var(--bg-panel)" }}>
            <main style={{ display: "flex", justifyContent: "center", padding: "clamp(12px, 4vw, 40px)" }}>
                <div
                    className="glass-panel"
                    style={{
                        width: "95%", maxWidth: "100%", boxSizing: "border-box",
                        padding: "clamp(16px, 4vw, 48px)",
                    }}
                >
                    {trail.length === 0
                        ? <NodeList />
                        : <NodeView trail={trail} userId={userId} />}
                </div>
            </main>
        </div>
    );
}

// 2026-11-29
export default function CommunityPage({ userId }: CommunityPageProps) {
    const [section = "", ...trail] =
        (useParams()["*"] ?? "").split("/").filter(Boolean);

    if (section !== "" && section !== "nodes") {
        return <Navigate to="/community" replace />;
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
            <nav
                aria-label="Community sections"
                style={{ display: "flex", flexWrap: "wrap", gap: "8px", padding: "12px clamp(12px, 4vw, 40px) 0" }}
            >
                {SECTIONS.map(item => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.path === "/community"}
                        className="community-tab"
                    >
                        {item.label}
                    </NavLink>
                ))}
            </nav>

            <div style={{ flex: 1, minHeight: 0 }}>
                {section === "nodes"
                    ? <NodeSection trail={trail} userId={userId} />
                    : <FeedbackPage userId={userId} />}
            </div>
        </div>
    );
}
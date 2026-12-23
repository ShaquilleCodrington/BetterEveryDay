// ======================================================
// CommunityPage.tsx            (added 2026-11-29)
// ------------------------------------------------------
// /community                    Feedback Board (first)
// /community/nodes              every public node
// /community/nodes/<node>...    one node. Nested: the path
//                               is how you got there, and
//                               the last ID picks it.
// /community/pages/<page>       2026-11-29: reads one public page.
// /community/nodes?view=graph   2026-11-30: the public graph.
//
// 2026-11-29
// The board is the existing FeedbackPage. The node
// screens show only the shared community copy
// (communityStorage). A new Community section is one more
// entry in SECTIONS and one more branch below.
// ======================================================

// 2026-11-30: lazy, Suspense and useSearchParams for the graph view.
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, NavLink, Navigate, useLocation, useSearchParams } from "react-router-dom";

import FeedbackPage from "./FeedbackPage";
// 2026-12-10
import OpenGroupsSection from "../Features/community/OpenGroups";
// 2026-11-29
import PageReader from "../Features/notes/editor/PageReader";
import NodeMark, { ColorDot } from "../Features/notes/editor/NodeMark";
import { nodeLook } from "../Features/notes/utils/nodeColors";

// 2026-11-30
import ListGraphHeader from "../Components/ListGraphHeader";
import GuideNodesList from "../Features/community/GuideNodesList";
import SortControl, { type SortDirection } from "../Components/SortControl";
import SearchBox, { matchesText } from "../Components/SearchBox";
import NodeFiltersMenu from "../Components/NodeFiltersMenu";
import { passesFilters, useNodeFilters, type NodeFilters } from "../Features/notes/graph/nodeFilters";
import { GUIDE_NODES } from "../Features/community/guideNodes";

import {
    // 2026-11-30
    communityNodePath,
    listCommunityNodes,
    loadCommunity,
    loadCommunityNode,
    // 2026-11-29
    loadCommunityPage,
} from "../Features/community/storage/communityStorage";
import PublicPageView, { type LinkFor } from "../Features/community/editor/PublicPageView";
// 2026-11-29
import PageLinks from "../Features/notes/editor/PageLinks";
import { editorLink, linkedPages } from "../Features/notes/storage/knowledgeStorage";
import { loadPages } from "../Features/notes/storage/notebookStorage";
import type { KnowledgeNode, PageBundle } from "../Features/notes/types";
import {
    childrenOf,
    parentsOf,
    relatedTo,
    // 2026-11-29
    visibleGraph,
    mentionedNode,
    type KnowledgeGraph,
} from "../Features/notes/utils/knowledgeRules";

import { autoSync } from "../Services/Snapshot/syncManager";
import { KNOWLEDGE_SYNCED_EVENT } from "../Services/Snapshot/knowledgeSync";

// 2026-11-30: loaded only when opened, because of the graph library.
const NodeGraph = lazy(() => import("../Features/notes/graph/NodeGraph"));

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

// 2026-11-29: [[ ]] links to public nodes only.
function communityLinks(): LinkFor {
    const { nodes, mentions } = loadCommunity();

    return (blockId, title) => {
        const node = mentionedNode(blockId, title, mentions, nodes);
        return node ? `/community/nodes/${node.id}` : null;
    };
}

const pageEntry = (bundle: PageBundle, userId: string) => ({
    pageId: bundle.id,
    title: bundle.page.title || "Untitled Page",
    detail: bundle.userId === userId ? "Your page" : "",
    path: `/community/pages/${bundle.id}`,
});

function PageCard({ bundle, userId }: { bundle: PageBundle; userId: string }) {
    return (
        <article className="glass-panel" style={{ padding: "20px", marginTop: "16px" }}>
            <h2 style={{ marginTop: 0 }}>
                {/* 2026-11-29: opens the page on its own screen. */}
                <Link to={`/community/pages/${bundle.id}`} style={{ color: "inherit" }}>
                    {bundle.page.title || "Untitled Page"}
                </Link>
                {bundle.userId === userId && (
                    <span style={{ ...muted, fontSize: "13px" }}> · Your page</span>
                )}
            </h2>
            <PublicPageView bundle={bundle} linkFor={communityLinks()} />
        </article>
    );
}

// 2026-12-22 (Shaq): Knowledge Nodes gets the same Sort, Filter and
// search as My Nodes (Components/SortControl, NodeFiltersMenu, SearchBox).
// Its filters are kept apart from My Nodes' (scope "community").
// "Created by you" = nodes you published; BetterEveryDay's and everyone
// else's are "Created by others".
const COMMUNITY_SORT_KEY = "bettereveryday:communityNodesSort";
const COMMUNITY_SORT_FIELDS = [
    { value: "title", label: "Title" },
    { value: "created", label: "Created" },
    { value: "activity", label: "Recent Activity" },
    { value: "pages", label: "Page Count" },
];

function readCommunitySort(): { field: string; direction: SortDirection } {
    try {
        const saved = JSON.parse(localStorage.getItem(COMMUNITY_SORT_KEY) || "null");
        if (saved && COMMUNITY_SORT_FIELDS.some((f) => f.value === saved.field)) return saved;
    } catch { /* fall through */ }
    return { field: "title", direction: "asc" };
}

function CommunityFilterButton({ filters, setFilters }: { filters: NodeFilters; setFilters: (next: NodeFilters) => void }) {
    const titles = new Map<string, string>([
        ...loadCommunity().nodes.map(node => [node.id, node.title] as const),
        ...GUIDE_NODES.map(guide => [guide.id, guide.title] as const),
    ].filter(([id]) => filters.hidden.includes(id)));
    return <NodeFiltersMenu filters={filters} onChange={setFilters} hiddenTitles={titles} />;
}

function CommunityGraph({ userId, version }: { userId: string; version: number }) {
    const [filters, setFilters] = useNodeFilters("community");
    return (
        <>
            <div style={{ marginBottom: "10px" }}>
                <CommunityFilterButton filters={filters} setFilters={setFilters} />
            </div>
            <Suspense fallback={null}>
                <NodeGraph userId={userId} version={version} community filters={filters} />
            </Suspense>
        </>
    );
}

function NodeList({ userId }: { userId: string }) {
    const [filters, setFilters] = useNodeFilters("community");
    const [sort, setSort] = useState(readCommunitySort);
    const [search, setSearch] = useState("");
    useEffect(() => { localStorage.setItem(COMMUNITY_SORT_KEY, JSON.stringify(sort)); }, [sort]);
    const hide = (id: string) => setFilters({ ...filters, hidden: [...filters.hidden, id] });
    const nodes = listCommunityNodes()
        .filter(({ node }) => passesFilters(filters, node.userId === userId, node.id)
            && matchesText(search, node.title, ...(node.aliases ?? [])))
        .sort((a, b) => {
            let result = 0;
            if (sort.field === "created") result = a.node.createdAt.localeCompare(b.node.createdAt);
            else if (sort.field === "activity") result = a.node.updatedAt.localeCompare(b.node.updatedAt);
            else if (sort.field === "pages") result = a.pageCount - b.pageCount;
            if (result === 0) result = a.node.title.localeCompare(b.node.title);
            return sort.direction === "desc" ? -result : result;
        });
    const published = listCommunityNodes().length;
    // 2026-11-29
    const graph = publicGraph();

    return (
        <>
            {/* 2026-11-30: the title is in ListGraphHeader above. */}
            <p style={muted}>
                Only what people have made public appears here. Publish a node
                from My Nodes, or a page from a notebook or journey.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <SortControl
                    fields={COMMUNITY_SORT_FIELDS}
                    currentField={sort.field}
                    currentDirection={sort.direction}
                    onChange={(field, direction) => setSort({ field, direction })}
                />
                <CommunityFilterButton filters={filters} setFilters={setFilters} />
            </div>
            <hr style={{ margin: "24px 0" }} />
            <SearchBox value={search} onChange={setSearch} placeholder="Search Knowledge Nodes" label="Search Knowledge Nodes" />

            {/* 2026-12-22 (Shaq): BetterEveryDay's own nodes are here, with
                everything shared, not in My Nodes. */}
            <GuideNodesList userId={userId} filters={filters} search={search} onHide={hide} />

            <hr style={{ margin: "24px 0" }} />

            {published === 0 ? (
                <p style={muted}>Nothing has been published yet.</p>
            ) : nodes.length === 0 ? (
                <p style={muted}>No published node matches.</p>
            ) : (
                // 2026-11-29
                nodes.map(({ node, pageCount }) => {
                    const { topic, generation } = nodeLook(graph, node);

                    return (
                        <div key={node.id} style={{ padding: "6px 0" }}>
                            <NodeMark node={node} graph={graph} />
                            {/* 2026-11-30: opens its public page (see communityNodePath). */}
                            <Link to={communityNodePath(node.id)} style={linkStyle}>
                                {node.title}
                            </Link>
                            <span style={muted}>
                                {" "}· Topic: {topic.title} · Generation {generation}
                                {" "}· {pageCount} {pageCount === 1 ? "page" : "pages"}
                                {node.userId === userId ? " · Yours" : ""} ·{" "}
                            </span>
                            <button type="button" className="node-hide" onClick={() => hide(node.id)}>Hide</button>
                        </div>
                    );
                })
            )}
        </>
    );
}

// 2026-11-29: your own pages that use this node and aren't in Community.
// This reads only your copy on this device; nothing here is shared.
function YourOtherPages({ nodeId, userId, shown }: {
    nodeId: string;
    userId: string;
    shown: string[];
}) {
    const pages = linkedPages(nodeId, userId).filter(page =>
        page.own && !shown.includes(page.pageId) &&
        !page.path.startsWith("/community/"));

    if (pages.length === 0) return null;

    return (
        <section style={{ marginTop: "16px" }}>
            <h3 style={{ marginBottom: "4px" }}>Your pages that use this node</h3>
            <p style={{ ...muted, marginTop: 0 }}>
                These aren't shown on this node in Community. Only you see this
                list. To share a private page, open it and choose Publish.
            </p>
            <PageLinks pages={pages} empty="" />
        </section>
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

                    {/* 2026-11-29 */}
                    <YourOtherPages
                        nodeId={nodeId}
                        userId={userId}
                        shown={data.pages.map(bundle => bundle.id)}
                    />

                    {data.pages.map(bundle => (
                        <PageCard key={bundle.id} bundle={bundle} userId={userId} />
                    ))}

                    <hr style={{ margin: "24px 0" }} />

                    {/* 2026-11-29 */}
                    <NodeLinks graph={data.graph} title="Links to" nodes={data.linksTo} trail={trail} />
                    {/* 2026-11-29: backlinks are pages you can open. */}
                    <h3>Backlinks</h3>
                    <PageLinks
                        pages={data.mentionedOn.map(bundle => pageEntry(bundle, userId))}
                        empty="No backlinks yet."
                    />
                    <NodeLinks graph={data.graph} title="Linked from nodes" nodes={data.backlinkNodes} trail={trail} />
                </>
            )}
        </>
    );
}

// 2026-11-29: one public page on its own screen.
function CommunityReader({ pageId, userId }: { pageId: string; userId: string }) {
    const data = loadCommunityPage(pageId);
    const graph = publicGraph();
    // 2026-11-29: your own page can be edited from here.
    const mine = data?.bundle.userId === userId
        ? loadPages().find(page => page.id === pageId && page.userId === userId)
        : undefined;

    return (
        <PageReader
            edit={mine ? editorLink(mine) : null}
            bundle={data?.bundle ?? null}
            missing="This page isn't in the community."
            status={data?.bundle.userId === userId ? "Your public page" : "Public page"}
            nodes={(data?.nodes ?? []).map(node =>
                ({ node, path: `/community/nodes/${node.id}` }))}
            graph={graph}
            linkFor={communityLinks()}
            backlinks={(data?.backlinks ?? []).map(bundle => pageEntry(bundle, userId))}
        />
    );
}

// 2026-11-29
// The Community sections, in the order they're shown.
const SECTIONS = [
    // 2026-12-16 (Shaq): Open groups first, then the Feedback Board, then
    // Knowledge Nodes. The BetterEveryDay guide moved to Help (/help/guide).
    // 2026-12-11: groups anyone can join (Features/community/OpenGroups.tsx).
    { label: "Open groups", path: "/community" },
    { label: "Feedback Board", path: "/community/feedback" },
    { label: "Knowledge Nodes", path: "/community/nodes" },
];

function NodeSection({ section, trail, userId }: {
    section: string;
    trail: string[];
    userId: string;
}) {
    // Bumping this redraws the page from local storage.
    // 2026-11-30: version is also handed to the graph.
    const [version, setVersion] = useState(0);

    // 2026-11-30: List / Graph, kept in the address like My Nodes.
    const [search, setSearch] = useSearchParams();
    const atList = section === "nodes" && trail.length === 0;
    const graph = atList && search.get("view") === "graph";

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
                        // 2026-11-30: the graph gets the full height.
                        ...(graph
                            // 2026-12-22: grows with the graph instead of letting it hang out the bottom.
                            ? { display: "flex", flexDirection: "column" as const, minHeight: "max(520px, 100%)" }
                            : null),
                    }}
                >
                    {/* 2026-11-30: header with the List / Graph switch. */}
                    {atList && (
                        <ListGraphHeader
                            title="Knowledge Nodes"
                            graph={graph}
                            onView={showGraph => setSearch(
                                showGraph ? { view: "graph" } : {}, { replace: true })}
                        />
                    )}

                    {/* 2026-11-29 */}
                    {section === "pages"
                        ? <CommunityReader pageId={trail[0] ?? ""} userId={userId} />
                        : graph
                            ? (
                                // 2026-11-30: public nodes only.
                                <CommunityGraph userId={userId} version={version} />
                            )
                        : trail.length === 0
                            ? <NodeList userId={userId} />
                            : <NodeView trail={trail} userId={userId} />}
                </div>
            </main>
        </div>
    );
}

// 2026-11-29
export default function CommunityPage({ userId }: CommunityPageProps) {
    // 2026-12-10: read from the address, because the tour has its
    // own route (open to visitors) that has no "*" part.
    const [section = "", ...trail] =
        useLocation().pathname.replace(/^\/community\/?/, "").split("/").filter(Boolean);

    if (section === "bettereveryday") return <Navigate to={trail[0] ? `/help/guide/${trail[0]}` : "/help/guide"} replace />;
    if (section !== "" && section !== "nodes" && section !== "pages" && section !== "feedback" && section !== "groups") {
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
                {section === "" || section === "groups"
                    ? <OpenGroupsSection groupId={trail[0]} />
                    : section === "feedback"
                    ? <FeedbackPage userId={userId} />
                    : <NodeSection section={section} trail={trail} userId={userId} />}
            </div>
        </div>
    );
}
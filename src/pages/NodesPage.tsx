// ======================================================
// NodesPage.tsx                  (added 2026-11-29)
// ------------------------------------------------------
// /nodes             your nodes, grouped by topic, and
//                    the generation colors
// /nodes?view=graph  2026-11-29: the same screen as a graph
// /nodes/<node>      2026-11-29: opens the node's page. With
//                    no page, shows an empty one
//                    2026-12-03: now the node page itself (pages
//                    that use it, parents, subnodes, related), like
//                    a node in Community
// /nodes/<node>/details  one of your nodes: name, color,
//                    visibility, connections, pages, delete
//
// Every change goes through knowledgeStorage.
// ======================================================

import { lazy, Suspense, useEffect, useState } from "react";
import {
    // 2026-12-03: Navigate no longer needed (NodeOpen's redirect removed).
    Link, useNavigate, useParams, useSearchParams,
} from "react-router-dom";
// 2026-11-30: the List / Graph header moved to its own component,
// shared with Community.
import ListGraphHeader from "../Components/ListGraphHeader";
import SortControl, { type SortDirection } from "../Components/SortControl";
import SearchBox, { matchesText } from "../Components/SearchBox";
import { GUIDE_NODES, adoptGuideNode, guideNodeLooks, myGuideNode } from "../Features/community/guideNodes";

import HueRing from "../Components/HueRing";
import NodeTitlePopup from "../Components/NodeTitlePopup";
import { useConfirmDelete } from "../Components/ConfirmDialog";
import NodeMark, { ColorDot } from "../Features/notes/editor/NodeMark";
// 2026-11-29
import PageLinks from "../Features/notes/editor/PageLinks";
// 2026-12-03: node links preview on hover with the existing HoverPreview.
import HoverPreview from "../Features/document/HoverPreview";
import { loadNodePreviewSources } from "../Features/document/previewSource";
import {
    connectNodes,
    deleteKnowledgeNode,
    deleteLink,
    findOrCreateNode,
    loadGraph,
    loadLinks,
    loadNodes,
    makeNodePrivate,
    // 2026-11-29
    linkedPages,
    publishNode,
    removeAlias,
    renameNode,
    restoreKnowledgeNode,
    setNodeColor,
    type NodeRelation,
} from "../Features/notes/storage/knowledgeStorage";
import type { KnowledgeNode } from "../Features/notes/types";
import {
    childrenOf,
    parentsOf,
    relatedTo,
    type KnowledgeGraph,
} from "../Features/notes/utils/knowledgeRules";
import {
    DEFAULT_GENERATION_HUES,
    type GenerationColor,
    hueColor,
    hueOf,
    loadGenerationHues,
    nodeHue,
    nodeLook,
    saveGenerationHues,
} from "../Features/notes/utils/nodeColors";

import { autoSync } from "../Services/Snapshot/syncManager";
import { KNOWLEDGE_SYNCED_EVENT } from "../Services/Snapshot/knowledgeSync";

// 2026-11-29: loaded only when opened, because of the graph library.
const NodeGraph = lazy(() => import("../Features/notes/graph/NodeGraph"));

interface NodesPageProps {
    userId: string | null;
}

const muted = { opacity: 0.65 } as const;
const linkStyle = { color: "rgba(160,190,255,0.9)" } as const;
const row = {
    display: "flex", alignItems: "center", flexWrap: "wrap", gap: "12px",
} as const;
const hr = { margin: "24px 0" } as const;

const visibilityText = (node: KnowledgeNode) =>
    node.visibility === "public" ? "Public" : "Private";

    /* ---------- Generation colors ---------- */

const GENERATION_NAMES = [
    "Generation 1 (topics)", "Generation 2", "Generation 3", "Generation 4 and up",
];

function GenerationColors({ onChanged }: { onChanged: () => void }) {
    const [open, setOpen] = useState<number | null>(null);
    const hues = loadGenerationHues();

    function save(next: GenerationColor[]) {
        saveGenerationHues(next);
        onChanged();
    }

    return (
        <section>
            <h3>Generation colors</h3>
            <p style={muted}>
                Used by every node that doesn't have its own color. These are
                saved on this device, like your Appearance settings.
            </p>

            <div style={row}>
                {GENERATION_NAMES.map((name, index) => (
                    <button
                        key={name}
                        type="button"
                        aria-expanded={open === index}
                        onClick={() => setOpen(open === index ? null : index)}
                    >
                        <ColorDot color={hueColor(hues[index])} />
                        {name}
                    </button>
                ))}

                <button type="button" onClick={() => save([...DEFAULT_GENERATION_HUES])}>
                    Reset
                </button>
            </div>

            {open !== null && (
                <div style={{ marginTop: "16px" }}>
                    <HueRing
                        hue={hueOf(hues[open])}
                        size={140}
                        onChange={hue => save(hues.map(
                            (old, index) => index === open ? hue : old))}
                    />
                </div>
            )}
        </section>
    );
}

    /* ---------- The list ---------- */

// 2026-12-22 (Shaq): My Nodes gets the same Sort button and search box as
// the other lists. Sort orders the topics; inside a topic, nodes keep
// their family order (parents above children).
const NODE_SORT_KEY = "bettereveryday:nodesSort";
const NODE_SORT_FIELDS = [
    { value: "title", label: "Title" },
    { value: "created", label: "Created" },
    { value: "activity", label: "Recent Activity" },
    { value: "count", label: "Node Count" },
];

function readNodeSort(): { field: string; direction: SortDirection } {
    try {
        const saved = JSON.parse(localStorage.getItem(NODE_SORT_KEY) || "null");
        if (saved && NODE_SORT_FIELDS.some((f) => f.value === saved.field)) return saved;
    } catch { /* fall through */ }
    return { field: "title", direction: "asc" };
}

function NodeList({ userId, onChanged }: NodesPageProps & { onChanged: () => void }) {
    const navigate = useNavigate();
    const [creating, setCreating] = useState(false);
    const [sort, setSort] = useState(readNodeSort);
    const [search, setSearch] = useState("");
    useEffect(() => { localStorage.setItem(NODE_SORT_KEY, JSON.stringify(sort)); }, [sort]);
    const graph = loadGraph(userId);
    const own = loadNodes().filter(node => node.userId === userId);
    const deleted = own.filter(node => node.deletedAt);

    // Your live nodes under the topic each one belongs to.
    const topics = new Map<string, {
        topic: KnowledgeNode;
        items: { node: KnowledgeNode; generation: number }[];
    }>();

    for (const node of own.filter(item => !item.deletedAt && matchesText(search, item.title, ...(item.aliases ?? [])))) {
        const { topic, generation } = nodeLook(graph, node);
        const group = topics.get(topic.id) ?? { topic, items: [] };
        group.items.push({ node, generation });
        topics.set(topic.id, group);
    }

    const newest = (items: { node: KnowledgeNode }[], key: "createdAt" | "updatedAt") =>
        items.reduce((max, { node }) => (node[key] > max ? node[key] : max), "");
    const groups = [...topics.values()].sort((a, b) => {
        let result = 0;
        if (sort.field === "created") result = newest(a.items, "createdAt").localeCompare(newest(b.items, "createdAt"));
        else if (sort.field === "activity") result = newest(a.items, "updatedAt").localeCompare(newest(b.items, "updatedAt"));
        else if (sort.field === "count") result = a.items.length - b.items.length;
        if (result === 0) result = a.topic.title.localeCompare(b.topic.title);
        return sort.direction === "desc" ? -result : result;
    });

    function create(title: string): string | null {
        const name = title.trim();

        if (name === "" || /[\[\]]/.test(name)) {
            return "Type a node name without [ or ].";
        }

        // Same rule as [[ ]]: an existing node with this name is used.
        const node = findOrCreateNode(name, userId);
        onChanged();
        navigate(node.userId === userId
            ? `/nodes/${node.id}`
            : `/community/nodes/${node.id}`);
        return null;
    }

    return (
        <>
            <p style={muted}>
                Ideas and topics you keep and connect. Tasks are for work to
                finish. New nodes are private.
            </p>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button type="button" onClick={() => setCreating(true)}>
                    + Create New Node
                </button>
                <SortControl
                    fields={NODE_SORT_FIELDS}
                    currentField={sort.field}
                    currentDirection={sort.direction}
                    onChange={(field, direction) => setSort({ field, direction })}
                />
            </div>

            {creating && (
                <NodeTitlePopup
                    userId={userId}
                    onCreate={create}
                    onClose={() => setCreating(false)}
                />
            )}

            <hr style={hr} />

            {/* 2026-12-22 (Shaq): BetterEveryDay's nodes come first, so they're easy to find. */}
            <GuideNodes userId={userId} onChanged={onChanged} />

            <hr style={hr} />

            <SearchBox value={search} onChange={setSearch} placeholder="Search your nodes" label="Search your nodes" />

            {groups.length === 0 && search.trim() !== "" && (
                <p style={muted}>No node matches that search.</p>
            )}

            {groups.length === 0 && search.trim() === "" && (
                <p style={muted}>
                    No nodes yet. Create one here, or type [[Name]] on a notebook
                    or journey page.
                </p>
            )}

            {groups.map(({ topic, items }) => (
                <section key={topic.id} style={{ marginBottom: "20px" }}>
                    <h3 style={{ marginBottom: "8px" }}>
                        <ColorDot color={nodeLook(graph, topic).color} />
                        Topic: {topic.title}
                        {topic.userId !== userId && (
                            <span style={muted}> · someone else's</span>
                        )}
                    </h3>

                    {items
                        .sort((a, b) => a.generation - b.generation ||
                            a.node.title.localeCompare(b.node.title))
                        .map(({ node, generation }) => (
                            <div
                                key={node.id}
                                style={{
                                    padding: "5px 0",
                                    paddingLeft: `${Math.min(generation - 1, 5) * 20}px`,
                                }}
                            >
                                <NodeMark node={node} graph={graph} />
                                {/* 2026-12-03: opens the node page; hover previews it. */}
                                <HoverPreview
                                    path={`/nodes/${node.id}`}
                                    load={() => loadNodePreviewSources(node, userId)}
                                >
                                    <Link to={`/nodes/${node.id}`} style={linkStyle}>
                                        {node.title}
                                    </Link>
                                </HoverPreview>
                                <span style={muted}>
                                    {" "}· Generation {generation} · {visibilityText(node)} ·{" "}
                                </span>
                                {/* 2026-11-29: the name opens the page; this opens the node. */}
                                {/* 2026-12-03: the name opens the node page; this opens its settings. */}
                                <Link
                                    to={`/nodes/${node.id}/details`}
                                    aria-label={`Details for ${node.title}`}
                                    style={linkStyle}
                                >
                                    Details
                                </Link>
                            </div>
                        ))}
                </section>
            ))}

            <hr style={hr} />
            <GenerationColors onChanged={onChanged} />

            {deleted.length > 0 && (
                <>
                    <hr style={hr} />
                    <h3>Deleted nodes</h3>
                    {deleted.map(node => (
                        <div key={node.id} style={{ padding: "5px 0" }}>
                            {/* 2026-11-29: straight to the screen that restores it. */}
                            <Link to={`/nodes/${node.id}/details`} style={linkStyle}>
                                {node.title}
                            </Link>
                        </div>
                    ))}
                </>
            )}
        </>
    );
}

// 2026-12-21 (Shaq): BetterEveryDay's own nodes, there for everyone.
// "Add to my nodes" makes one yours (with its parent), to put on your
// own pages and build on.
function GuideNodes({ userId, onChanged }: NodesPageProps & { onChanged: () => void }) {
    const [, setVersion] = useState(0);
    // The same colours the graph gives them (generation colours).
    const guideLooks = new Map(guideNodeLooks().map(look => [look.title, look] as const));
    function adopt(title: string) {
        adoptGuideNode(title, userId);
        setVersion(v => v + 1);
        onChanged();
        if (userId) void autoSync(userId);
    }
    return (
        <section>
            <h3 style={{ marginBottom: "4px" }}>
                <ColorDot color={guideLooks.get(GUIDE_NODES[0]?.title ?? "")?.color ?? "var(--accent)"} />
                BetterEveryDay nodes
                <span style={muted}> · shared by BetterEveryDay, kept up to date for everyone</span>
            </h3>
            <p style={muted}>
                What each part of the app does and how they connect. Open one to read it.
                They're in your graph too. Add one to make it your own: put it on your
                pages and build on it. A node of yours with the same name joins up with it.
            </p>
            {GUIDE_NODES.map(guide => {
                const mine = myGuideNode(guide.title, userId);
                const look = guideLooks.get(guide.title);
                return (
                    <div key={guide.slug} style={{ padding: "5px 0", paddingLeft: `${Math.min(guide.depth, 4) * 20}px` }}>
                        {look && <ColorDot color={look.color} ring={look.ringColor} />}
                        <Link to={guide.path} style={linkStyle}>{guide.title}</Link>
                        <span style={muted}> · {guide.blurb}</span>{" "}
                        {mine ? (
                            <Link to={`/nodes/${mine.id}`} style={linkStyle}>In your nodes</Link>
                        ) : (
                            <button type="button" style={{ width: "auto", padding: "2px 10px", fontSize: "0.8rem" }} onClick={() => adopt(guide.title)}>
                                + Add to my nodes
                            </button>
                        )}
                    </div>
                );
            })}
        </section>
    );
}

    /* ---------- One node ---------- */

function Connections({ node, relation, label, nodes, graph, userId, onChanged }: {
    node: KnowledgeNode;
    relation: NodeRelation;
    label: string;
    nodes: KnowledgeNode[];
    graph: KnowledgeGraph;
    userId: string | null;
    onChanged: () => void;
}) {
    const [name, setName] = useState("");
    const [message, setMessage] = useState<string | null>(null);

    // Your own direct link to another node, if there is one. Others
    // can't be removed here.
    function ownLink(otherId: string) {
        return loadLinks().find(link => {
            if (link.userId !== userId) return false;

            if (relation === "related") {
                return link.kind === "related" &&
                    [link.fromNodeId, link.toNodeId].includes(node.id) &&
                    [link.fromNodeId, link.toNodeId].includes(otherId);
            }

            const [child, parent] = relation === "parent"
                ? [node.id, otherId] : [otherId, node.id];

            return link.kind === "child-of" &&
                link.fromNodeId === child && link.toNodeId === parent;
        });
    }

    return (
        <section style={{ marginBottom: "16px" }}>
            <h3 style={{ marginBottom: "8px" }}>{label}</h3>

            <div style={row}>
                {nodes.length === 0 && <span style={muted}>None.</span>}

                {nodes.map(other => {
                    const link = ownLink(other.id);

                    return (
                        <span key={other.id} className="task-chip">
                            <NodeMark node={other} graph={graph} />
                            <Link
                                style={linkStyle}
                                to={other.userId === userId
                                    ? `/nodes/${other.id}`
                                    : `/community/nodes/${other.id}`}
                            >
                                {other.title}
                            </Link>
                            {link && (
                                <button
                                    type="button"
                                    aria-label={`Disconnect ${other.title}`}
                                    title="Remove this connection. Both nodes are kept."
                                    onClick={() => { deleteLink(link.id, userId); onChanged(); }}
                                >
                                    ✕
                                </button>
                            )}
                        </span>
                    );
                })}

                <form
                    style={{ display: "flex", gap: "8px" }}
                    onSubmit={(event) => {
                        event.preventDefault();
                        const result = connectNodes(node.id, relation, name, userId);
                        setMessage(result);
                        if (result === null) { setName(""); onChanged(); }
                    }}
                >
                    <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Node name"
                        aria-label={`${label} name`}
                        list="node-names"
                        style={{ width: "180px" }}
                    />
                    <button type="submit">Add</button>
                </form>

                {message && <span role="status">{message}</span>}
            </div>
        </section>
    );
}

function NodeDetail({ nodeId, userId, onChanged }: NodesPageProps & {
    nodeId: string;
    onChanged: () => void;
}) {
    const node = loadNodes().find(
        item => item.id === nodeId && item.userId === userId);
    const [title, setTitle] = useState(node?.title ?? "");
    const [message, setMessage] = useState<string | null>(null);
    const { requestDelete, confirmDialog } = useConfirmDelete();

    const back = (
        <Link to="/nodes" style={linkStyle}>‹ My Nodes</Link>
    );

    if (!node) {
        return (
            <>
                {back}
                <p style={muted}>This isn't one of your nodes.</p>
            </>
        );
    }

    // Changes that affect what others see are synced right away.
    function changedAndSync() {
        onChanged();
        if (userId) void autoSync(userId).then(onChanged);
    }

    if (node.deletedAt) {
        return (
            <>
                {back}
                <h1>{node.title}</h1>
                <p style={muted}>
                    This node is deleted. The nodes and pages around it were kept.
                </p>
                <button
                    type="button"
                    onClick={() => {
                        restoreKnowledgeNode(node.id, userId);
                        // A restored node always comes back private.
                        if (userId) makeNodePrivate(node.id, userId);
                        changedAndSync();
                    }}
                >
                    Restore as private
                </button>
            </>
        );
    }

    const graph = loadGraph(userId);
    const look = nodeLook(graph, node);
    // 2026-11-29
    const pages = linkedPages(node.id, userId);
    const isPublic = node.visibility === "public";

    function toggleVisibility() {
        if (!userId) {
            setMessage("Sign in to publish.");
            return;
        }

        if (isPublic) {
            const count = makeNodePrivate(node!.id, userId);
            setMessage(count === 0
                ? "This node is private."
                : `This node is private. ${count} ${count === 1 ? "page was" : "pages were"} unpublished.`);
        } else {
            publishNode(node!.id, userId);
            setMessage("This node is in Community.");
        }

        changedAndSync();
    }

    return (
        <>
            {confirmDialog}
            {back}

            <datalist id="node-names">
                {graph.nodes
                    .filter(item => !item.deletedAt && item.id !== node.id)
                    .map(item => <option key={item.id} value={item.title} />)}
            </datalist>

            <h1 style={{ marginBottom: "4px" }}>
                <NodeMark node={node} graph={graph} />
                {node.title}
            </h1>
            <p style={{ ...muted, marginTop: 0 }}>
                <ColorDot color={look.topicColor} />
                Topic: {look.topic.title} · Generation {look.generation}
            </p>

            {/* 2026-11-29: the pages come first. Private pages open in
                Notebook or Journey, public ones in Community. */}
            <h3>Pages that use this node</h3>
            <PageLinks
                pages={pages}
                empty={`None yet. Name a page "${node.title}", or write [[${node.title}]] on a page.`}
            />

            <hr style={hr} />

            <form
                style={row}
                onSubmit={(event) => {
                    event.preventDefault();
                    const result = renameNode(node.id, title, userId);
                    setMessage(result ?? "Name saved.");
                    if (result === null) changedAndSync();
                }}
            >
                <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    aria-label="Node name"
                    style={{ width: "min(320px, 100%)" }}
                />
                <button type="submit">Save name</button>
            </form>

            {node.aliases.length > 0 && (
                <div style={{ ...row, marginTop: "12px" }}>
                    <span style={muted}>
                        Also found by (only you can see these):
                    </span>
                    {node.aliases.map(alias => (
                        <span key={alias} className="task-chip">
                            {alias}{" "}
                            <button
                                type="button"
                                aria-label={`Remove other name ${alias}`}
                                onClick={() => {
                                    removeAlias(node.id, alias, userId);
                                    changedAndSync();
                                }}
                            >
                                ✕
                            </button>
                        </span>
                    ))}
                </div>
            )}

            <div style={{ ...row, marginTop: "20px" }}>
                <strong>{visibilityText(node)}</strong>
                <button type="button" onClick={toggleVisibility}>
                    {isPublic ? "Make private" : "Make public"}
                </button>
                {isPublic && (
                    <Link to={`/community/nodes/${node.id}`} style={linkStyle}>
                        View in Community
                    </Link>
                )}
            </div>
            <p style={muted}>
                {isPublic
                    ? "Making it private also unpublishes your pages whose only public node is this one."
                    : "Making it public shows its name, color and connections to your other public nodes. It doesn't publish any page."}
            </p>

            {message && <p role="status">{message}</p>}

            <hr style={hr} />

            <h3>Color</h3>
            <div style={{ ...row, gap: "24px" }}>
                <HueRing
                    hue={hueOf(nodeHue(node, look.generation))}
                    size={140}
                    onChange={hue => { setNodeColor(node.id, hue, userId); onChanged(); }}
                />
                <div>
                    <p style={muted}>
                        {node.color === undefined
                            ? `Using the generation ${look.generation} color.`
                            : "This node has its own color."}
                    </p>
                    {node.color !== undefined && (
                        <button
                            type="button"
                            onClick={() => { setNodeColor(node.id, null, userId); onChanged(); }}
                        >
                            Use generation color
                        </button>
                    )}
                </div>
            </div>

            <hr style={hr} />

            {([
                ["parent", "Parents", parentsOf(graph, node.id)],
                ["subnode", "Subnodes", childrenOf(graph, node.id)],
                ["related", "Related", relatedTo(graph, node.id)],
            ] as const).map(([relation, label, nodes]) => (
                <Connections
                    key={relation}
                    relation={relation}
                    label={label}
                    nodes={nodes}
                    node={node}
                    graph={graph}
                    userId={userId}
                    onChanged={changedAndSync}
                />
            ))}

            <hr style={hr} />


            <button
                type="button"
                onClick={() => requestDelete(
                    `Delete the node "${node.title}"? Connected nodes and pages are kept, and the nodes above and below it stay linked.`,
                    () => { deleteKnowledgeNode(node.id, userId); changedAndSync(); })}
            >
                Delete node
            </button>
        </>
    );
}

// 2026-11-29: what clicking a node does. If a page uses the node, that
// page opens. If none does, the node shows as an empty page.
// 2026-12-03: replaced. Clicking a node now opens its node page, the
// same kind of page Community shows for a node: the pages that use it,
// its parents, subnodes and related nodes. Every link previews on
// hover. Node details (name, color, visibility, delete) stay one click
// away. Graph View and node links on pages open here too.
function NodePage({ nodeId, userId, onChanged }: NodesPageProps & {
    nodeId: string;
    onChanged: () => void;
}) {
    const navigate = useNavigate();
    const node = loadNodes().find(
        item => item.id === nodeId && item.userId === userId);

    // A deleted node, or one that isn't yours, goes to the details
    // screen, which explains it (and restores a deleted one).
    if (!node || node.deletedAt) {
        return <NodeDetail nodeId={nodeId} userId={userId} onChanged={onChanged} />;
    }

    const graph = loadGraph(userId);
    const look = nodeLook(graph, node);
    const pages = linkedPages(node.id, userId);

    const nodeSections = [
        ["Parents", parentsOf(graph, node.id)],
        ["Subnodes", childrenOf(graph, node.id)],
        ["Related", relatedTo(graph, node.id)],
    ] as const;

    return (
        <>
            <div style={{ ...row, justifyContent: "space-between" }}>
                <Link to="/nodes" style={linkStyle}>‹ My Nodes</Link>
                <button type="button" onClick={() => navigate(`/nodes/${node.id}/details`)}>
                    Node details
                </button>
            </div>

            <h1 style={{ marginBottom: "4px", overflowWrap: "anywhere" }}>
                <NodeMark node={node} graph={graph} />
                {node.title}
            </h1>
            <p style={{ ...muted, marginTop: 0 }}>
                <ColorDot color={look.topicColor} />
                Topic: {look.topic.title} · Generation {look.generation}
                {" "}· {visibilityText(node)}
            </p>

            <hr style={hr} />

            {/* Private pages open in Notebook or Journey, public ones in
                Community. Hover a name to preview the page. */}
            <h3>Pages that use this node</h3>
            <PageLinks
                pages={pages}
                empty={`None yet. Name a page "${node.title}", or write [[${node.title}]] on a notebook or journey page.`}
            />

            <hr style={hr} />

            {nodeSections.map(([label, nodes]) => (
                <section key={label} style={{ marginBottom: "16px" }}>
                    <h3 style={{ marginBottom: "8px" }}>{label}</h3>
                    <div style={row}>
                        {nodes.length === 0 && <span style={muted}>None.</span>}
                        {nodes.map(other => {
                            const to = other.userId === userId
                                ? `/nodes/${other.id}`
                                : `/community/nodes/${other.id}`;

                            return (
                                <span key={other.id} className="task-chip">
                                    <NodeMark node={other} graph={graph} />
                                    <HoverPreview
                                        path={to}
                                        load={() => loadNodePreviewSources(other, userId)}
                                    >
                                        <Link to={to} style={linkStyle}>{other.title}</Link>
                                    </HoverPreview>
                                </span>
                            );
                        })}
                    </div>

                    {/* 2026-12-09 (Shaq): the pages that use each of these
                        nodes, right under them, so a page linked to a
                        subnode (Life insurance under Insurance) shows here
                        too. Hover a name to preview it. */}
                    {nodes
                        .map(other => ({ other, used: linkedPages(other.id, userId) }))
                        .filter(({ used }) => used.length > 0)
                        .map(({ other, used }) => (
                            <div key={other.id} className="node-section-pages">
                                <p className="node-section-pages__label">
                                    Pages that use <strong>{other.title}</strong>
                                </p>
                                <PageLinks pages={used} empty="" />
                            </div>
                        ))}
                </section>
            ))}

            <p style={muted}>
                Add or remove connections in{" "}
                <Link to={`/nodes/${node.id}/details`} style={linkStyle}>Node details</Link>.
            </p>
        </>
    );
}

export default function NodesPage({ userId, details = false }: NodesPageProps & {
    // 2026-11-29: the node's own screen, not its page.
    details?: boolean;
}) {
    const { nodeId } = useParams();
    // 2026-11-29: kept in the address, so Back returns to the same view.
    const [search, setSearch] = useSearchParams();
    const graph = !nodeId && search.get("view") === "graph";
    // Bumping this redraws the page from local storage.
    const [version, setVersion] = useState(0);
    const redraw = () => setVersion(version => version + 1);

    // Sync when the screen opens and again when you leave it.
    useEffect(() => {
        window.addEventListener(KNOWLEDGE_SYNCED_EVENT, redraw);

        if (userId) void autoSync(userId).then(redraw);

        return () => {
            window.removeEventListener(KNOWLEDGE_SYNCED_EVENT, redraw);
            if (userId) void autoSync(userId);
        };
    }, [userId]);

    const header = (
        <ListGraphHeader
            title="My Nodes"
            graph={graph}
            onView={showGraph => setSearch(
                showGraph ? { view: "graph" } : {}, { replace: true })}
        />
    );

    return (
        <div style={{ display: "flex", height: "100%", minHeight: 0, background: "var(--bg-panel)" }}>
            <main
                style={{
                    flex: 1, minWidth: 0, minHeight: 0,
                    display: "flex", justifyContent: "center",
                    padding: "clamp(12px, 4vw, 40px)",
                    overflowY: "auto", overflowX: "hidden",
                }}
            >
                <div
                    className="glass-panel"
                    style={{
                        width: "95%", maxWidth: "100%", boxSizing: "border-box",
                        padding: "clamp(16px, 4vw, 48px)",
                        alignSelf: "flex-start",
                        // 2026-11-29: the graph gets the full height.
                        ...(graph
                            // 2026-12-22: grows with the graph instead of letting it hang out the bottom.
                            ? { display: "flex", flexDirection: "column" as const, minHeight: "max(520px, 100%)" }
                            : null),
                    }}
                >
                    {nodeId && details
                        ? <NodeDetail
                            key={nodeId}
                            nodeId={nodeId}
                            userId={userId}
                            onChanged={redraw}
                        />
                        : nodeId
                        // 2026-12-03: was NodeOpen (jumped to the first page).
                        ? <NodePage
                            key={nodeId}
                            nodeId={nodeId}
                            userId={userId}
                            onChanged={redraw}
                        />
                        : (
                            <>
                                {header}
                                {graph ? (
                                    <Suspense fallback={null}>
                                        <NodeGraph userId={userId} version={version} />
                                    </Suspense>
                                ) : (
                                    <NodeList userId={userId} onChanged={redraw} />
                                )}
                            </>
                        )}
                </div>
            </main>
        </div>
    );
}
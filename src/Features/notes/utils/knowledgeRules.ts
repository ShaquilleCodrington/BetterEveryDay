// ======================================================
// knowledgeRules.ts            (added 2026-11-28)
// ------------------------------------------------------
// Ownership, visibility, deletion and relationship rules
// for the Knowledge Graph. Pure functions: nothing here
// reads or writes storage.
// ======================================================

import type {
    KnowledgeLink,
    KnowledgeLinkKind,
    KnowledgeMention,
    KnowledgeNode,
    KnowledgeNodePage,
    KnowledgeRecord,
    Page,
    Visibility,
} from "../types";

    /* ---------- Ownership and visibility ---------- */

export function canModify(record: { userId: string | null }, viewerId: string | null): boolean {
    return record.userId === viewerId;
}

// Public content must have a real owner.
export function canView(record: KnowledgeRecord, viewerId: string | null): boolean {
    if (record.userId === viewerId) return true;
    return record.visibility === "public" && record.userId !== null;
}

export function canViewPage(page: Page, viewerId: string | null): boolean {
    if (page.userId === viewerId) return true;
    return page.visibility === "public" && page.userId !== null;
}

// 2026-11-28: for pages saved before these fields existed. Run on load,
// then save, so every stored page says "private" or "public" itself.
export type SavedPage =
    Omit<Page, "userId" | "visibility"> & Partial<Pick<Page, "userId" | "visibility">>;

export function upgradePage(page: SavedPage, notebookOwnerId: string | null): Page {
    return {
        ...page,
        userId: page.userId !== undefined ? page.userId : notebookOwnerId,
        visibility: page.visibility ?? "private",
    };
}

    /* ---------- Publishing (2026-11-28) ---------- */

// The app's only way to make something public or private again.
export function setVisibility<T extends {
    userId: string | null; visibility: Visibility;
    visibilityChangedAt?: string; updatedAt: string;
}>(
    record: T,
    visibility: Visibility,
    viewerId: string | null,
    now: string,
): T {
    // Signed-out content has no real owner, so it cannot change visibility.
    if (viewerId === null || !canModify(record, viewerId)) return record;
    if (record.visibility === visibility) return record;
    return { ...record, visibility, visibilityChangedAt: now, updatedAt: now };
}

export interface PublishRequest {
    page: Page;
    nodePage: KnowledgeNodePage;
    node: KnowledgeNode;        // the node the page is attached to
    graph: KnowledgeGraph;
    mentions: KnowledgeMention[];
    viewerId: string;
    now: string;
}

// Publishing a page publishes the page, its attachment, the node it sits on
// (if the publisher owns it) and the publisher's links that now join two
// public nodes. No other node or page changes. Returns null if not allowed.
export function publishPage({ page, nodePage, node, graph, mentions, viewerId, now }: PublishRequest) {
    if (!canModify(page, viewerId) || !canModify(nodePage, viewerId)) return null;
    if (nodePage.pageId !== page.id || nodePage.nodeId !== node.id) return null;
    if (node.deletedAt) return null;

    const publishedNode = setVisibility(node, "public", viewerId, now);
    // Someone else's node must already be public.
    if (publishedNode.visibility !== "public") return null;

    const publicIds = new Set(graph.nodes
        .filter(item => item.visibility === "public")
        .map(item => item.id));
    publicIds.add(node.id);

    const links = graph.links
        .filter(link =>
            link.visibility === "private" &&
            (link.fromNodeId === node.id || link.toNodeId === node.id) &&
            publicIds.has(link.fromNodeId) && publicIds.has(link.toNodeId) &&
            canModify(link, viewerId))
        .map(link => setVisibility(link, "public", viewerId, now));

    // Only the records returned here need saving.
    return {
        page: setVisibility(page, "public", viewerId, now),
        nodePage: setVisibility(nodePage, "public", viewerId, now),
        node: publishedNode,
        links,
        // Mentions on this page of nodes that are already public.
        mentions: mentions
            .filter(item =>
                item.pageId === page.id &&
                item.visibility === "private" &&
                publicIds.has(item.nodeId) &&
                canModify(item, viewerId))
            .map(item => setVisibility(item, "public", viewerId, now)),
    };
}

    /* ---------- What one viewer is allowed to see ---------- */

export interface KnowledgeGraph {
    nodes: KnowledgeNode[];
    links: KnowledgeLink[];
}

// Run this before any query that shows results to a user.
// Deleted nodes are kept here so relinking still works.
export function visibleGraph(graph: KnowledgeGraph, viewerId: string | null): KnowledgeGraph {
    const nodes = graph.nodes.filter(node => canView(node, viewerId));
    const ids = new Set(nodes.map(node => node.id));

    // A link shows only if the link and both of its ends are visible.
    const links = graph.links.filter(link =>
        canView(link, viewerId) && ids.has(link.fromNodeId) && ids.has(link.toNodeId));

    return { nodes, links };
}

// 2026-11-28: every page on a node, from any account. Both the attachment
// and the page must be visible. The node's owner is not involved.
export function pagesOnNode(
    nodeId: string,
    nodePages: KnowledgeNodePage[],
    pages: Page[],
    viewerId: string | null,
): Page[] {
    const ids = new Set(nodePages
        .filter(item => item.nodeId === nodeId && canView(item, viewerId))
        .map(item => item.pageId));
    return pages.filter(page => ids.has(page.id) && canViewPage(page, viewerId));
}

// 2026-11-28: which nodes a set of pages is attached to or mentions.
export function nodeIdsOnPages(
    pageIds: string[],
    nodePages: KnowledgeNodePage[],
    mentions: KnowledgeMention[],
): string[] {
    const wanted = new Set(pageIds);
    return [...new Set([...nodePages, ...mentions]
        .filter(item => wanted.has(item.pageId))
        .map(item => item.nodeId))].sort();
}

    /* ---------- Relationships (both directions) ---------- */

function liveNodes(graph: KnowledgeGraph, ids: string[]): KnowledgeNode[] {
    const wanted = new Set(ids);
    return graph.nodes.filter(node => wanted.has(node.id) && !node.deletedAt);
}

// 2026-11-28: follows "child-of" links one step and passes straight through
// deleted nodes. No link is rewritten, so nobody's record is edited.
function hierarchy(graph: KnowledgeGraph, nodeId: string, direction: "up" | "down"): KnowledgeNode[] {
    const byId = new Map(graph.nodes.map(node => [node.id, node]));
    const found: KnowledgeNode[] = [];
    const seen = new Set([nodeId]);    // guards against loops
    const queue = [nodeId];

    while (queue.length > 0) {
        const current = queue.pop()!;

        for (const link of graph.links) {
            if (link.kind !== "child-of") continue;
            const near = direction === "up" ? link.fromNodeId : link.toNodeId;
            const far = direction === "up" ? link.toNodeId : link.fromNodeId;
            if (near !== current || seen.has(far)) continue;
            seen.add(far);

            const node = byId.get(far);
            if (!node) continue;
            if (node.deletedAt) queue.push(far);
            else found.push(node);
        }
    }
    return found;
}

export function parentsOf(graph: KnowledgeGraph, nodeId: string): KnowledgeNode[] {
    return hierarchy(graph, nodeId, "up");
}

export function childrenOf(graph: KnowledgeGraph, nodeId: string): KnowledgeNode[] {
    return hierarchy(graph, nodeId, "down");
}

// "related" has no direction.
export function relatedTo(graph: KnowledgeGraph, nodeId: string): KnowledgeNode[] {
    return liveNodes(graph, graph.links
        .filter(link => link.kind === "related")
        .flatMap(link =>
            link.fromNodeId === nodeId ? [link.toNodeId]
            : link.toNodeId === nodeId ? [link.fromNodeId]
            : []));
}

export function forwardLinks(
    graph: KnowledgeGraph,
    nodeId: string,
    kind: KnowledgeLinkKind = "reference",
): KnowledgeNode[] {
    return liveNodes(graph, graph.links
        .filter(link => link.kind === kind && link.fromNodeId === nodeId)
        .map(link => link.toNodeId));
}

export function backlinks(
    graph: KnowledgeGraph,
    nodeId: string,
    kind: KnowledgeLinkKind = "reference",
): KnowledgeNode[] {
    return liveNodes(graph, graph.links
        .filter(link => link.kind === kind && link.toNodeId === nodeId)
        .map(link => link.fromNodeId));
}

    /* ---------- Node names (2026-11-29) ---------- */

// The one rule for "is this the same name?". Capitals, extra spaces,
// accents, apostrophes, a hyphen or underscore between words and
// ending punctuation don't make a new node. Spelling does: look-alike
// names are only suggested (isSimilarName), never merged for you.
export function nodeKey(name: string): string {
    const key = name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/['\u2018\u2019`]/g, "")
        .replace(/(?<=[\p{L}\p{N}])[-_\u2010-\u2015]+(?=[\p{L}\p{N}])/gu, " ")
        .replace(/\s+/g, " ")
        .replace(/[\s.,;:!?]+$/, "")
        .trim();

    return key || name.trim().toLowerCase();
}

// How many single-letter edits separate two words. Two letters
// swapped count as one.
function editDistance(a: string, b: string): number {
    const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];

    for (let i = 1; i <= a.length; i++) {
        rows.push([i]);

        for (let j = 1; j <= b.length; j++) {
            let best = Math.min(
                rows[i - 1][j] + 1,
                rows[i][j - 1] + 1,
                rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));

            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                best = Math.min(best, rows[i - 2][j - 2] + 1);
            }

            rows[i].push(best);
        }
    }

    return rows[a.length][b.length];
}

// True if two different names are close enough to be worth asking
// about: a plural, a missing space or a likely typo.
export function isSimilarName(a: string, b: string): boolean {
    const [x, y] = [a, b].map(name => nodeKey(name).replace(/ /g, ""));

    // "Chapter 1" and "Chapter 2" are meant to be different.
    const digits = (text: string) => text.replace(/\D/g, "");
    if (digits(x) !== digits(y)) return false;

    if (x === y) return true;
    if ([`${x}s`, `${x}es`].includes(y) || [`${y}s`, `${y}es`].includes(x)) return true;

    const shortest = Math.min(x.length, y.length);
    const allowed = shortest >= 8 ? 2 : shortest >= 4 ? 1 : 0;

    return allowed > 0 && editDistance(x, y) <= allowed;
}

// 2026-11-29: the node that [[title]] in one block points at, taken
// from what was recorded when the block was saved.
export function mentionedNode(
    blockId: string,
    title: string,
    mentions: KnowledgeMention[],
    nodes: KnowledgeNode[],
): KnowledgeNode | undefined {
    const ids = new Set(mentions
        .filter(item => item.blockId === blockId)
        .map(item => item.nodeId));
    const key = nodeKey(title);

    return nodes.find(node => ids.has(node.id) && !node.deletedAt &&
        [node.title, ...node.aliases].some(name => nodeKey(name) === key));
}

    /* ---------- Deletion and recovery ---------- */

// Changes only this node. Links, children and pages are left alone.
export function deleteNode(node: KnowledgeNode, viewerId: string | null, now: string): KnowledgeNode {
    if (!canModify(node, viewerId) || node.deletedAt) return node;
    return { ...node, deletedAt: now, updatedAt: now };
}

export function restoreNode(node: KnowledgeNode, viewerId: string | null, now: string): KnowledgeNode {
    if (!canModify(node, viewerId) || !node.deletedAt) return node;
    const { deletedAt: _removed, ...rest } = node;
    return { ...rest, updatedAt: now };
}

export function removeLink(
    links: KnowledgeLink[],
    linkId: string,
    viewerId: string | null,
): KnowledgeLink[] {
    return links.filter(link => !(link.id === linkId && canModify(link, viewerId)));
}
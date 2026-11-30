// ======================================================
// knowledgeStorage.ts            (added 2026-11-28)
// ------------------------------------------------------
// Saving and loading for the Knowledge Graph.
//
// Two separate stores:
//   - Your own records (private and public). You edit these.
//     They sync through your personal Snapshot.
//   - The community cache: a copy of the shared space, replaced
//     on every sync. Community views read only from this.
//     (2026-11-29: see community/storage/communityStorage.ts)
//
// After calling anything here that changes data, reload the
// notes page state (reloadData) so old state isn't saved over it.
// ======================================================

import type {
    Block,
    KnowledgeLink,
    KnowledgeLinkKind,
    KnowledgeMention,
    KnowledgeNode,
    KnowledgeNodePage,
    KnowledgeRecord,
    PageBundle,
    Visibility,
} from "../types";
import {
    canModify,
    canView,
    deleteNode,
    nodeIdsOnPages,
    // 2026-11-29
    isSimilarName,
    nodeKey,
    parentsOf,
    relatedTo,
    publishPage,
    restoreNode,
    setVisibility,
    visibleGraph,
    type KnowledgeGraph,
} from "../utils/knowledgeRules";
import {
    loadBlocks,
    loadNotebooks,
    loadPages,
    saveNotebooks,
    savePages,
} from "./notebookStorage";
import { loadTasks } from "../../../Data/taskStorage";
// 2026-11-29
import { loadJourneys } from "../../journey/Storage/journeyStorage";
// 2026-11-29: the community copy now lives in the Community feature.
import { loadCommunity } from "../../community/storage/communityStorage";

    //storage keys
const NODES_KEY = "knowledge.nodes";
const LINKS_KEY = "knowledge.links";
const NODE_PAGES_KEY = "knowledge.nodePages";
const MENTIONS_KEY = "knowledge.mentions";

function loadList<T>(key: string): T[] {
    const data = localStorage.getItem(key);
    return data ? (JSON.parse(data) as T[]) : [];
}

function saveList<T>(key: string, items: T[]): void {
    localStorage.setItem(key, JSON.stringify(items));
}

export const loadNodes = () => loadList<KnowledgeNode>(NODES_KEY);
export const saveNodes = (items: KnowledgeNode[]) => saveList(NODES_KEY, items);

export const loadLinks = () => loadList<KnowledgeLink>(LINKS_KEY);
export const saveLinks = (items: KnowledgeLink[]) => saveList(LINKS_KEY, items);

export const loadNodePages = () => loadList<KnowledgeNodePage>(NODE_PAGES_KEY);
export const saveNodePages = (items: KnowledgeNodePage[]) => saveList(NODE_PAGES_KEY, items);

export const loadMentions = () => loadList<KnowledgeMention>(MENTIONS_KEY);
export const saveMentions = (items: KnowledgeMention[]) => saveList(MENTIONS_KEY, items);

    /* ---------- Your own page, with everything it shows ---------- */

// 2026-11-29: guests (null) can read their own pages too.
export function loadPageBundle(pageId: string, userId: string | null): PageBundle | null {
    const page = loadPages().find(item => item.id === pageId);

    if (!page || page.userId !== userId) return null;

    const blocksById = new Map(loadBlocks()
        .filter(block => block.pageId === pageId)
        .map(block => [block.id, block] as const));

    const blocks = page.blockIds.flatMap(id => blocksById.get(id) ?? []);

    // Only your own tasks that a task block on this page points at.
    const taskIds = new Set(blocks.flatMap(block =>
        block.type === "task" ? [block.content.taskId] : []));

    const tasks = loadTasks().filter(
        task => taskIds.has(task.id) && task.userId === userId);

    return { id: page.id, userId: userId ?? "", page, blocks, tasks };
}

    /* ---------- Reading your nodes plus public ones ---------- */

// Your own records win over the cached copy of the same record.
function mergeById<T extends { id: string }>(shared: T[], own: T[]): T[] {
    const byId = new Map(shared.map(item => [item.id, item] as const));
    for (const item of own) byId.set(item.id, item);
    return [...byId.values()];
}

export function loadGraph(viewerId: string | null): KnowledgeGraph {
    const community = loadCommunity();

    return visibleGraph({
        nodes: mergeById(community.nodes, loadNodes()),
        links: mergeById(community.links, loadLinks()),
    }, viewerId);
}

    /* ---------- Notebook index ---------- */

// Keeps Notebook.nodeIds matching the records on its pages.
export function refreshNotebookNodes(pageId: string): void {
    const notebookId = loadPages().find(page => page.id === pageId)?.notebookId;
    const nodePages = loadNodePages();
    const mentions = loadMentions();
    const now = new Date().toISOString();

    saveNotebooks(loadNotebooks().map(notebook => {
        if (notebook.id !== notebookId) return notebook;

        const nodeIds = nodeIdsOnPages(notebook.pageIds, nodePages, mentions);

        return JSON.stringify(nodeIds) === JSON.stringify(notebook.nodeIds ?? [])
            ? notebook
            : { ...notebook, nodeIds, updatedAt: now };
    }));
}

    /* ---------- Creating (everything starts private) ---------- */

function newRecord(userId: string | null, visibility: Visibility = "private"): KnowledgeRecord {
    const now = new Date().toISOString();

    return { id: crypto.randomUUID(), userId, visibility, createdAt: now, updatedAt: now };
}

export function createKnowledgeNode(title: string, userId: string | null): KnowledgeNode {
    const node: KnowledgeNode = { ...newRecord(userId), title: title.trim(), aliases: [] };
    saveNodes([...loadNodes(), node]);
    return node;
}

// Puts one of your pages on a node. The node can be someone else's.
export function attachPageToNode(
    pageId: string,
    nodeId: string,
    userId: string | null,
): KnowledgeNodePage | null {
    const page = loadPages().find(item => item.id === pageId);
    const node = loadGraph(userId).nodes.find(item => item.id === nodeId);

    if (!page || !canModify(page, userId) || !node || node.deletedAt) return null;

    const existing = loadNodePages().find(
        item => item.pageId === pageId && item.nodeId === nodeId && item.userId === userId);

    if (existing) return existing;

    const nodePage: KnowledgeNodePage = { ...newRecord(userId), nodeId, pageId };
    saveNodePages([...loadNodePages(), nodePage]);
    refreshNotebookNodes(pageId);
    return nodePage;
}

// Records that a block on your page mentions a node. It is written as
// "public" only if the page and the node are both already public.
export function addMention(
    pageId: string,
    blockId: string,
    nodeId: string,
    userId: string | null,
): KnowledgeMention | null {
    const page = loadPages().find(item => item.id === pageId);
    const node = loadGraph(userId).nodes.find(item => item.id === nodeId);

    if (!page || !canModify(page, userId) || !page.blockIds.includes(blockId)) return null;
    if (!node || node.deletedAt) return null;

    const existing = loadMentions().find(
        item => item.blockId === blockId && item.nodeId === nodeId && item.userId === userId);

    if (existing) return existing;

    const visibility: Visibility =
        page.visibility === "public" && node.visibility === "public" ? "public" : "private";

    const mention: KnowledgeMention =
        { ...newRecord(userId, visibility), nodeId, pageId, blockId };

    saveMentions([...loadMentions(), mention]);
    refreshNotebookNodes(pageId);
    return mention;
}

export function addLink(
    kind: KnowledgeLinkKind,
    fromNodeId: string,
    toNodeId: string,
    userId: string | null,
): KnowledgeLink | null {
    const ids = new Set(loadGraph(userId).nodes
        .filter(node => !node.deletedAt)
        .map(node => node.id));

    if (fromNodeId === toNodeId || !ids.has(fromNodeId) || !ids.has(toNodeId)) return null;

    const existing = loadLinks().find(link =>
        link.kind === kind && link.userId === userId &&
        link.fromNodeId === fromNodeId && link.toNodeId === toNodeId);

    if (existing) return existing;

    const link: KnowledgeLink = { ...newRecord(userId), kind, fromNodeId, toNodeId };
    saveLinks([...loadLinks(), link]);
    return link;
}

    /* ---------- Removing and deleting ---------- */

export function deleteLink(linkId: string, userId: string | null): void {
    saveLinks(loadLinks().filter(
        link => !(link.id === linkId && canModify(link, userId))));
}

// The node is marked, never removed, so the nodes around it stay linked.
export function deleteKnowledgeNode(nodeId: string, userId: string | null): void {
    const now = new Date().toISOString();

    saveNodes(loadNodes().map(
        node => node.id === nodeId ? deleteNode(node, userId, now) : node));
}

export function restoreKnowledgeNode(nodeId: string, userId: string | null): void {
    const now = new Date().toISOString();

    saveNodes(loadNodes().map(
        node => node.id === nodeId ? restoreNode(node, userId, now) : node));
}

    /* ---------- Publishing ---------- */

function replaceById<T extends { id: string }>(items: T[], changed: T[]): T[] {
    const byId = new Map(changed.map(item => [item.id, item] as const));
    return items.map(item => byId.get(item.id) ?? item);
}

// Publishes your page on a node. The shared copy is written at next sync.
export function publishNodePage(pageId: string, nodeId: string, userId: string): boolean {
    const page = loadPages().find(item => item.id === pageId);
    const nodePage = loadNodePages().find(
        item => item.pageId === pageId && item.nodeId === nodeId && item.userId === userId);
    const graph = loadGraph(userId);
    const node = graph.nodes.find(item => item.id === nodeId);

    if (!page || !nodePage || !node || !canView(node, userId)) return false;

    const result = publishPage({
        page, nodePage, node, graph,
        mentions: loadMentions(),
        viewerId: userId,
        now: new Date().toISOString(),
    });

    if (!result) return false;

    savePages(replaceById(loadPages(), [result.page]));
    saveNodePages(replaceById(loadNodePages(), [result.nodePage]));
    // replaceById only changes records you already store, so someone
    // else's node is never saved as yours.
    saveNodes(replaceById(loadNodes(), [result.node]));
    saveLinks(replaceById(loadLinks(), result.links));
    saveMentions(replaceById(loadMentions(), result.mentions));
    showPublicMentions(userId);
    return true;
}

// A mention is public once its page and its node are both public, so a
// newly published node also shows up on your other public pages.
function showPublicMentions(userId: string): void {
    const now = new Date().toISOString();
    const publicPages = new Set(loadPages()
        .filter(page => page.visibility === "public")
        .map(page => page.id));
    const publicNodes = new Set(loadGraph(userId).nodes
        .filter(node => node.visibility === "public")
        .map(node => node.id));

    saveMentions(loadMentions().map(item =>
        publicPages.has(item.pageId) && publicNodes.has(item.nodeId)
            ? setVisibility(item, "public", userId, now)
            : item));
}

// 2026-11-29: the node a page is on. If it isn't on one, the page title
// is used as the node title. Returns a message if the page has no name.
export function ensurePageNode(
    pageId: string,
    userId: string | null,
): KnowledgeNode | string {
    const current = pageNodes(pageId, userId)[0];

    if (current) return current;

    const title = loadPages().find(page => page.id === pageId)?.title.trim() ?? "";

    if (title === "" || title === "Untitled Page") {
        return "Name the page";
    }

    const node = findOrCreateNode(title, userId);
    attachPageToNode(pageId, node.id, userId);
    return node;
}

// The publish button. The page goes on the nodes it is already attached
// to. If there are none, the page title is used as the node title.
export function publishPageFromEditor(pageId: string, userId: string): string | null {
    const page = loadPages().find(item => item.id === pageId);

    if (!page) return "Page not found.";

    if (page.userId !== userId) {
        return "This page has no owner on your account yet.";
    }

    syncPageMentions(pageId, userId);

    const attached = () => loadNodePages().filter(
        item => item.pageId === pageId && item.userId === userId);

    // 2026-11-29: a deleted node doesn't count, so the page can get a new one.
    if (pageNodes(pageId, userId).length === 0) {
        const node = ensurePageNode(pageId, userId);

        if (typeof node === "string") {
            return `${node} before publishing it.`;
        }
    }

    const results = attached().map(
        item => publishNodePage(pageId, item.nodeId, userId));

    return results.some(Boolean)
        ? null
        : "This page's node isn't available to publish on.";
}

    /* ---------- Subnodes (2026-11-29) ---------- */

// The nodes one of your pages is on, leaving out deleted ones.
export function pageNodes(pageId: string, userId: string | null): KnowledgeNode[] {
    const ids = new Set(loadNodePages()
        .filter(item => item.pageId === pageId && item.userId === userId)
        .map(item => item.nodeId));

    return loadGraph(userId).nodes.filter(
        node => ids.has(node.id) && !node.deletedAt);
}

// The nodes this page mentions with [[ ]].
export function listLinkedNodes(pageId: string, userId: string | null): KnowledgeNode[] {
    const ids = new Set(loadMentions()
        .filter(item => item.pageId === pageId && item.userId === userId)
        .map(item => item.nodeId));

    return loadGraph(userId).nodes.filter(
        node => ids.has(node.id) && !node.deletedAt);
}

// The subnodes you set under this page's node, each with its link.
export function listSubnodes(pageId: string, userId: string | null) {
    const parentIds = new Set(pageNodes(pageId, userId).map(node => node.id));
    const nodesById = new Map(
        loadGraph(userId).nodes.map(node => [node.id, node] as const));

    return loadLinks().flatMap(link => {
        const node = nodesById.get(link.fromNodeId);

        return link.kind === "child-of" && link.userId === userId &&
            parentIds.has(link.toNodeId) && node && !node.deletedAt
            ? [{ link, node }]
            : [];
    });
}

// Makes the named node a subnode of this page's node. The name works
// like [[ ]]: an existing node is reused, otherwise a new private one
// is made. Returns a message if it couldn't be done.
export function addSubnode(
    pageId: string,
    title: string,
    userId: string | null,
): string | null {
    const page = loadPages().find(item => item.id === pageId);
    const name = title.replace(/^\s*\[\[|\]\]\s*$/g, "").trim();

    if (!page || !canModify(page, userId)) return "This page isn't yours to change.";
    if (name === "") return "Type a node name.";

    const parent = ensurePageNode(pageId, userId);

    if (typeof parent === "string") return `${parent} before adding subnodes.`;
    if (isNamed(parent, name)) return "A node can't be its own subnode.";

    const child = findOrCreateNode(name, userId);

    // 2026-11-29
    if (wouldLoop(child.id, parent.id, userId)) {
        return `"${child.title}" is already above this node.`;
    }

    const link = addLink("child-of", child.id, parent.id, userId);

    if (!link) return "That subnode couldn't be added.";

    // Like mentions: on a public page, a link between two public nodes
    // is public. Otherwise it stays private until publishing.
    if (page.visibility === "public") showPublicLink(link.id, userId);

    return null;
}

function showPublicLink(linkId: string, userId: string | null): void {
    const publicNodes = new Set(loadGraph(userId).nodes
        .filter(node => node.visibility === "public")
        .map(node => node.id));
    const now = new Date().toISOString();

    saveLinks(loadLinks().map(link =>
        link.id === linkId &&
        publicNodes.has(link.fromNodeId) && publicNodes.has(link.toNodeId)
            ? setVisibility(link, "public", userId, now)
            : link));
}

    /* ---------- Managing one node (2026-11-29) ---------- */

// True if making childId a child of parentId would form a loop.
function wouldLoop(childId: string, parentId: string, userId: string | null): boolean {
    return parentsUpward(loadGraph(userId), parentId).has(childId);
}

function parentsUpward(graph: KnowledgeGraph, nodeId: string): Set<string> {
    const found = new Set<string>();
    const queue = [nodeId];

    while (queue.length > 0) {
        for (const parent of parentsOf(graph, queue.pop()!)) {
            if (found.has(parent.id)) continue;
            found.add(parent.id);
            queue.push(parent.id);
        }
    }

    return found;
}

// Strips [[ ]] if typed. Returns "" for a name that can't be used.
function cleanName(title: string): string {
    const name = title.replace(/^\s*\[\[|\]\]\s*$/g, "").trim();
    return /[\[\]]/.test(name) ? "" : name;
}

function changeOwnNode(
    nodeId: string,
    userId: string | null,
    change: (node: KnowledgeNode) => KnowledgeNode,
): void {
    const now = new Date().toISOString();

    saveNodes(loadNodes().map(node =>
        node.id === nodeId && canModify(node, userId)
            ? { ...change(node), updatedAt: now }
            : node));
}

// The old name is kept as another name, so [[Old name]] still finds the node.
export function renameNode(
    nodeId: string,
    title: string,
    userId: string | null,
): string | null {
    const name = cleanName(title);

    if (name === "") return "Type a name without [ or ].";

    const taken = loadNodes().some(node =>
        node.id !== nodeId && node.userId === userId &&
        !node.deletedAt && isNamed(node, name));

    if (taken) return "You already have a node with that name.";

    changeOwnNode(nodeId, userId, node => node.title === name ? node : {
        ...node,
        title: name,
        aliases: [...node.aliases, node.title].filter((other, index, all) =>
            !sameName(other, name) &&
            all.findIndex(item => sameName(item, other)) === index),
    });

    return null;
}

export function removeAlias(nodeId: string, alias: string, userId: string | null): void {
    changeOwnNode(nodeId, userId, node => ({
        ...node,
        aliases: node.aliases.filter(item => item !== alias),
    }));
}

// null goes back to the generation color.
export function setNodeColor(nodeId: string, hue: number | null, userId: string | null): void {
    changeOwnNode(nodeId, userId, node => {
        const { color: _old, ...rest } = node;
        return hue === null ? rest : { ...rest, color: hue };
    });
}

export type NodeRelation = "parent" | "subnode" | "related";

// Connects your node to a named node. The name works like [[ ]].
export function connectNodes(
    nodeId: string,
    relation: NodeRelation,
    title: string,
    userId: string | null,
): string | null {
    const node = loadNodes().find(item => item.id === nodeId);
    const name = cleanName(title);

    if (!node || node.deletedAt || !canModify(node, userId)) {
        return "This node isn't yours to change.";
    }
    if (name === "") return "Type a node name without [ or ].";
    if (isNamed(node, name)) return "A node can't be connected to itself.";

    const other = findOrCreateNode(name, userId);

    if (relation === "related") {
        if (!relatedTo(loadGraph(userId), nodeId).some(item => item.id === other.id)) {
            const link = addLink("related", nodeId, other.id, userId);
            if (link) showPublicLink(link.id, userId);
        }
        return null;
    }

    const child = relation === "parent" ? node : other;
    const parent = relation === "parent" ? other : node;

    if (wouldLoop(child.id, parent.id, userId)) {
        return "That would make the nodes loop back on each other.";
    }

    const link = addLink("child-of", child.id, parent.id, userId);

    if (!link) return "Those nodes couldn't be connected.";

    // A link between two public nodes is public, as when publishing.
    showPublicLink(link.id, userId);
    return null;
}

// Publishes the node on its own. No page is published by this.
export function publishNode(nodeId: string, userId: string): void {
    const now = new Date().toISOString();

    saveNodes(loadNodes().map(node =>
        node.id === nodeId && !node.deletedAt
            ? setVisibility(node, "public", userId, now)
            : node));

    for (const link of loadLinks()) {
        if (link.fromNodeId === nodeId || link.toNodeId === nodeId) {
            showPublicLink(link.id, userId);
        }
    }

    // Your pages on this node that are already public.
    const publicPages = new Set(loadPages()
        .filter(page => page.visibility === "public")
        .map(page => page.id));

    saveNodePages(loadNodePages().map(item =>
        item.nodeId === nodeId && publicPages.has(item.pageId)
            ? setVisibility(item, "public", userId, now)
            : item));

    showPublicMentions(userId);
}

// Makes your node private, with your links, attachments and mentions that
// point at it. A public page of yours that has no other public node is
// unpublished too. Returns how many pages that was.
export function makeNodePrivate(nodeId: string, userId: string): number {
    const now = new Date().toISOString();
    const nodePages = loadNodePages().filter(item => item.userId === userId);
    const publicNodes = new Set(loadGraph(userId).nodes
        .filter(node => node.visibility === "public" && !node.deletedAt && node.id !== nodeId)
        .map(node => node.id));

    const stranded = loadPages().filter(page => {
        const on = nodePages.filter(item => item.pageId === page.id);

        return page.userId === userId && page.visibility === "public" &&
            on.some(item => item.nodeId === nodeId) &&
            !on.some(item => publicNodes.has(item.nodeId));
    });

    for (const page of stranded) unpublishPage(page.id, userId);

    saveNodes(loadNodes().map(node =>
        node.id === nodeId ? setVisibility(node, "private", userId, now) : node));
    saveLinks(loadLinks().map(link =>
        link.fromNodeId === nodeId || link.toNodeId === nodeId
            ? setVisibility(link, "private", userId, now)
            : link));
    saveNodePages(loadNodePages().map(item =>
        item.nodeId === nodeId ? setVisibility(item, "private", userId, now) : item));
    saveMentions(loadMentions().map(item =>
        item.nodeId === nodeId ? setVisibility(item, "private", userId, now) : item));

    return stranded.length;
}

    /* ---------- Pages and backlinks (2026-11-29) ---------- */

// One line in a list of pages. path opens the page for reading.
export interface PageEntry {
    pageId: string;
    title: string;
    own: boolean;
    detail: string;
    path: string;
}

// Your pages are read from your own records (private ones included).
// Other people's come only from the shared community copy.
function sharedFromOthers(userId: string | null) {
    const community = loadCommunity();
    const theirs = <T extends { userId: string | null }>(items: T[]) =>
        items.filter(item => item.userId !== userId);

    return {
        pages: theirs(community.pages),
        mentions: theirs(community.mentions),
        nodePages: theirs(community.nodePages),
    };
}

// Which nodes each page is on: the nodes it is attached to, plus your
// own node that has the same name as one of your pages. The second part
// gives a page backlinks before it is ever published.
export function nodeIdsByPage(userId: string | null): Map<string, Set<string>> {
    const found = new Map<string, Set<string>>();
    const put = (pageId: string, nodeId: string) => {
        if (!found.has(pageId)) found.set(pageId, new Set());
        found.get(pageId)!.add(nodeId);
    };

    const nodePages = [
        ...loadNodePages().filter(item => item.userId === userId),
        ...sharedFromOthers(userId).nodePages,
    ];
    for (const item of nodePages) put(item.pageId, item.nodeId);

    const named = new Map<string, string[]>();
    for (const node of loadNodes()) {
        if (node.userId !== userId || node.deletedAt) continue;

        for (const key of new Set(namesOf(node).map(nodeKey))) {
            named.set(key, [...(named.get(key) ?? []), node.id]);
        }
    }

    for (const page of loadPages()) {
        const title = page.title.trim();

        if (page.userId !== userId || title === "" || title === "Untitled Page") continue;

        for (const nodeId of named.get(nodeKey(title)) ?? []) put(page.id, nodeId);
    }

    return found;
}

// Every mention you can see: all of yours, and other people's public ones.
export function visibleMentions(userId: string | null): KnowledgeMention[] {
    return [
        ...loadMentions().filter(item => item.userId === userId),
        ...sharedFromOthers(userId).mentions,
    ];
}

// 2026-11-29: where one of your pages is written: its journey if its
// notebook belongs to one, otherwise Notebook.
export function editorLink(page: { id: string; notebookId: string }) {
    const journey = loadJourneys().find(
        item => item.notebookId === page.notebookId);

    return journey
        ? { place: "Journey", path: `/journey?journeyId=${journey.journeyId}&pageId=${page.id}` }
        : { place: "Notebook", path: `/notebook?pageId=${page.id}` };
}

function pageEntries(pageIds: Set<string>, userId: string | null): PageEntry[] {
    const notebooks = new Map(loadNotebooks()
        .map(notebook => [notebook.id, notebook.title] as const));

    // 2026-11-29: public pages open in Community.
    const inCommunity = new Set(loadCommunity().pages.map(bundle => bundle.id));

    const own: PageEntry[] = loadPages()
        .filter(page => pageIds.has(page.id) && page.userId === userId)
        .map(page => ({
            pageId: page.id,
            title: page.title || "Untitled Page",
            own: true,
            detail: [
                notebooks.get(page.notebookId),
                page.visibility === "public" ? "Public" : "Private",
            ].filter(Boolean).join(" · "),
            // 2026-11-29: a private page opens where you write it. So does
            // a public one that Community doesn't have yet.
            path: page.visibility === "public" && inCommunity.has(page.id)
                ? `/community/pages/${page.id}`
                : editorLink(page).path,
        }));

    const theirs: PageEntry[] = sharedFromOthers(userId).pages
        .filter(bundle => pageIds.has(bundle.id))
        .map(bundle => ({
            pageId: bundle.id,
            title: bundle.page.title || "Untitled Page",
            own: false,
            detail: "Someone else's public page",
            path: `/community/pages/${bundle.id}`,
        }));

    return [...own, ...theirs].sort((a, b) => a.title.localeCompare(b.title));
}

// The pages on one node.
export function pagesOnNodeList(nodeId: string, userId: string | null): PageEntry[] {
    return pageEntries(new Set([...nodeIdsByPage(userId)]
        .filter(([, nodeIds]) => nodeIds.has(nodeId))
        .map(([pageId]) => pageId)), userId);
}

// 2026-11-29: every page that uses a node: pages attached to it, named
// after it, or writing [[its name]]. The first one is what opens when you
// click the node: your page named after it, then your other pages on it,
// then your pages that mention it, then other people's.
export function linkedPages(nodeId: string, userId: string | null): PageEntry[] {
    const node = loadNodes().find(item => item.id === nodeId);
    const key = node ? nodeKey(node.title) : "";
    const onNode = pagesOnNodeList(nodeId, userId);
    const mentioning = backlinkPages([nodeId], userId)
        .filter(page => !onNode.some(item => item.pageId === page.pageId));

    const rank = (page: PageEntry, mention: boolean) =>
        !page.own ? 3 : mention ? 2 : nodeKey(page.title) === key ? 0 : 1;

    return [
        ...onNode.map(page => ({ page, order: rank(page, false) })),
        ...mentioning.map(page => ({ page, order: rank(page, true) })),
    ]
        .sort((a, b) => a.order - b.order)
        .map(item => item.page);
}

// Pages that write [[ ]] for any of these nodes.
export function backlinkPages(
    nodeIds: string[],
    userId: string | null,
    excludePageId?: string,
): PageEntry[] {
    const wanted = new Set(nodeIds);

    return pageEntries(new Set(visibleMentions(userId)
        .filter(item => wanted.has(item.nodeId) && item.pageId !== excludePageId)
        .map(item => item.pageId)), userId);
}

    /* ---------- [[ ]] ---------- */

const BRACKETS = /\[\[([^\[\]\n]+)\]\]/g;

// Everything between the brackets is the title.
export function bracketTitles(block: Block): string[] {
    const texts =
        block.type === "checklist"
            ? block.content.map(item => item.text)
            : typeof block.content === "string" ? [block.content] : [];

    return texts.flatMap(text =>
        [...text.matchAll(BRACKETS)]
            .map(match => match[1].trim())
            .filter(title => title !== ""));
}

// 2026-11-29: every name comparison uses nodeKey.
const sameName = (a: string, b: string) => nodeKey(a) === nodeKey(b);

const namesOf = (node: KnowledgeNode) => [node.title, ...node.aliases];

const isNamed = (node: KnowledgeNode, title: string) =>
    namesOf(node).some(name => sameName(name, title));

// 2026-11-29: the existing node a name refers to. Your own nodes come
// first, then public ones. Within each, a name typed the same way wins
// over one that only differs in formatting, then the oldest.
export function findNode(title: string, userId: string | null): KnowledgeNode | null {
    const typed = title.trim().toLowerCase();
    const rank = (node: KnowledgeNode) =>
        (node.userId === userId ? 0 : 2) +
        (namesOf(node).some(name => name.trim().toLowerCase() === typed) ? 0 : 1);

    const matches = loadGraph(userId).nodes
        .filter(node => !node.deletedAt && isNamed(node, title))
        .sort((a, b) => rank(a) - rank(b) || a.createdAt.localeCompare(b.createdAt));

    return matches[0] ?? null;
}

// 2026-11-29: nodes with a look-alike name, to offer before making one.
export function similarNodes(title: string, userId: string | null): KnowledgeNode[] {
    if (nodeKey(title).length < 3) return [];

    return loadGraph(userId).nodes
        .filter(node => !node.deletedAt && !isNamed(node, title) &&
            namesOf(node).some(name => isSimilarName(name, title)))
        .slice(0, 5);
}

// The existing node, or else a new private node owned by you.
export function findOrCreateNode(title: string, userId: string | null): KnowledgeNode {
    return findNode(title, userId) ?? createKnowledgeNode(title, userId);
}

// Makes the page's mentions match the [[ ]] written on it.
// Returns true if anything changed.
export function syncPageMentions(pageId: string, userId: string | null): boolean {
    const page = loadPages().find(item => item.id === pageId);

    if (!page || !canModify(page, userId)) return false;

    const blocks = loadBlocks().filter(
        block => block.pageId === pageId && page.blockIds.includes(block.id));
    const titlesByBlock = new Map(
        blocks.map(block => [block.id, bracketTitles(block)] as const));

    // Includes deleted nodes, so text that still names a deleted node
    // doesn't create a replacement for it.
    const nodesById = new Map(
        loadGraph(userId).nodes.map(node => [node.id, node] as const));

    const stored = loadMentions();
    const covered = new Set<string>();
    // 2026-11-29: two spellings of one name in a block count once.
    const covers = (blockId: string, title: string) =>
        `${blockId}\n${nodeKey(title)}`;

    const kept = stored.filter(mention => {
        if (mention.pageId !== pageId || mention.userId !== userId) return true;

        const node = nodesById.get(mention.nodeId);
        const used = node
            ? (titlesByBlock.get(mention.blockId) ?? [])
                .filter(title => isNamed(node, title))
            : [];

        for (const title of used) covered.add(covers(mention.blockId, title));
        return used.length > 0;
    });

    let changed = kept.length !== stored.length;

    if (changed) {
        saveMentions(kept);
        refreshNotebookNodes(pageId);
    }

    for (const [blockId, titles] of titlesByBlock) {
        for (const title of titles) {
            const key = covers(blockId, title);

            if (covered.has(key)) continue;
            covered.add(key);

            const before = loadMentions().length;
            addMention(pageId, blockId, findOrCreateNode(title, userId).id, userId);
            changed = changed || loadMentions().length !== before;
        }
    }

    return changed;
}

// Makes your page private again, along with its attachments and mentions.
// The node and links keep their visibility.
export function unpublishPage(pageId: string, userId: string): void {
    const now = new Date().toISOString();
    const hide = <T extends KnowledgeRecord & { pageId: string }>(item: T): T =>
        item.pageId === pageId ? setVisibility(item, "private", userId, now) : item;

    savePages(loadPages().map(page =>
        page.id === pageId ? setVisibility(page, "private", userId, now) : page));
    saveNodePages(loadNodePages().map(hide));
    saveMentions(loadMentions().map(hide));
}

    /* ---------- Guest to account ---------- */

export function claimGuestKnowledge(userId: string): void {
    const claim = <T extends { userId: string | null }>(item: T): T =>
        item.userId === null ? { ...item, userId } : item;

    saveNodes(loadNodes().map(claim));
    saveLinks(loadLinks().map(claim));
    saveNodePages(loadNodePages().map(claim));
    saveMentions(loadMentions().map(claim));
}
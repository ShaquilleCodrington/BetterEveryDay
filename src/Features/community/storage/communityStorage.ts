// ======================================================
// communityStorage.ts          (added 2026-11-29)
// ------------------------------------------------------
// Storage for the Community feature.
//
// This device's copy of the shared community space. It holds
// public content only, is replaced on every sync
// (knowledgeSync.ts), and is the only thing community screens
// read. Nothing here reads your private notes.
// ======================================================

import type {
    KnowledgeLink,
    KnowledgeMention,
    KnowledgeNode,
    KnowledgeNodePage,
    PageBundle,
} from "../../notes/types";
import { visibleGraph } from "../../notes/utils/knowledgeRules";

    //storage key
const COMMUNITY_KEY = "knowledge.community";

export interface CommunityData {
    nodes: KnowledgeNode[];
    links: KnowledgeLink[];
    nodePages: KnowledgeNodePage[];
    mentions: KnowledgeMention[];
    pages: PageBundle[];
}

export function loadCommunity(): CommunityData {
    const data = localStorage.getItem(COMMUNITY_KEY);

    return data
        ? (JSON.parse(data) as CommunityData)
        : { nodes: [], links: [], nodePages: [], mentions: [], pages: [] };
}

export function saveCommunity(data: CommunityData): void {
    localStorage.setItem(COMMUNITY_KEY, JSON.stringify(data));
}

// The pages attached to, or mentioning, one node.
function bundlesFor(
    community: CommunityData,
    items: { nodeId: string; pageId: string }[],
    nodeId: string,
): PageBundle[] {
    const ids = new Set(items
        .filter(item => item.nodeId === nodeId)
        .map(item => item.pageId));

    return community.pages
        .filter(bundle => ids.has(bundle.id))
        .sort((a, b) => a.page.createdAt.localeCompare(b.page.createdAt));
}

// 2026-11-30: where clicking a public node goes, in the list and
// the graph. A node with exactly one public page opens that page;
// otherwise its node screen, which shows all of its pages.
export function communityNodePath(
    nodeId: string,
    community: CommunityData = loadCommunity(),
): string {
    const pages = bundlesFor(community, community.nodePages, nodeId);

    return pages.length === 1
        ? `/community/pages/${pages[0].id}`
        : `/community/nodes/${nodeId}`;
}

// Every node that isn't deleted, by title, with its number of pages.
export function listCommunityNodes() {
    const community = loadCommunity();

    return community.nodes
        .filter(node => !node.deletedAt)
        .map(node => ({
            node,
            pageCount: bundlesFor(community, community.nodePages, node.id).length,
        }))
        .sort((a, b) => a.node.title.localeCompare(b.node.title));
}

// 2026-11-29: one public page, with the nodes it is on and the public
// pages that link to it.
export function loadCommunityPage(pageId: string) {
    const community = loadCommunity();
    const bundle = community.pages.find(item => item.id === pageId);

    if (!bundle) return null;

    const nodeIds = new Set(community.nodePages
        .filter(item => item.pageId === pageId)
        .map(item => item.nodeId));
    const backlinkIds = new Set(community.mentions
        .filter(item => nodeIds.has(item.nodeId) && item.pageId !== pageId)
        .map(item => item.pageId));

    return {
        bundle,
        nodes: community.nodes.filter(
            node => nodeIds.has(node.id) && !node.deletedAt),
        backlinks: community.pages.filter(item => backlinkIds.has(item.id)),
    };
}

// Everything on one node's screen, loaded by the node's ID.
export function loadCommunityNode(nodeId: string) {
    const community = loadCommunity();
    const node = community.nodes.find(item => item.id === nodeId);

    if (!node) return null;

    const pages = bundlesFor(community, community.nodePages, nodeId);
    const mentionedOn = bundlesFor(community, community.mentions, nodeId);

    // Other nodes only, and never deleted ones.
    const nodesWithIds = (ids: string[]) => {
        const wanted = new Set(ids);
        return community.nodes.filter(
            item => item.id !== nodeId && !item.deletedAt && wanted.has(item.id));
    };

    const pageIds = new Set(pages.map(bundle => bundle.id));
    const mentioningIds = new Set(mentionedOn.map(bundle => bundle.id));

    return {
        node,
        pages,
        mentionedOn,
        // Nodes mentioned by the pages on this node.
        linksTo: nodesWithIds(community.mentions
            .filter(item => pageIds.has(item.pageId))
            .map(item => item.nodeId)),
        // Nodes whose pages mention this one.
        backlinkNodes: nodesWithIds(community.nodePages
            .filter(item => mentioningIds.has(item.pageId))
            .map(item => item.nodeId)),
        // Pass to parentsOf, childrenOf and relatedTo.
        graph: visibleGraph(
            { nodes: community.nodes, links: community.links }, null),
    };
}
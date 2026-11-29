// ======================================================
// knowledgeSync.ts             (added 2026-11-28)
// ------------------------------------------------------
// The shared community space, in global Firestore collections
// separate from each user's personal Snapshot:
//
//   communityNodes, communityLinks, communityNodePages,
//   communityMentions
//   communityPages/{pageId} — one public page with its blocks
//                             and the tasks it shows
//
// Your private original is the source. Each sync writes your
// public content here when it differs, then pulls everything.
// Each user only writes and removes their own documents.
//
// A shared copy is removed only when this device KNOWS it
// should be: the original is "private" or is in the deleted
// record. Content that is merely missing locally is left alone,
// so an empty or new device can't wipe the shared space.
// ======================================================

import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    setDoc,
} from "firebase/firestore";

import { database } from "../firebase/config";

import {
    loadLinks,
    loadMentions,
    loadNodePages,
    loadNodes,
    loadPageBundle,
} from "../../Features/notes/storage/knowledgeStorage";
// 2026-11-29
import {
    loadCommunity,
    saveCommunity,
    type CommunityData,
} from "../../Features/community/storage/communityStorage";
import { loadBlocks, loadPages } from "../../Features/notes/storage/notebookStorage";

import {
    emptyDeleted,
    normalizeDeleted,
    type DeletedItems,
} from "./snapshot";

const COLLECTIONS: Record<keyof CommunityData, string> = {
    nodes: "communityNodes",
    pages: "communityPages",
    nodePages: "communityNodePages",
    links: "communityLinks",
    mentions: "communityMentions",
};

// Fired on window after the community cache is replaced.
export const KNOWLEDGE_SYNCED_EVENT = "knowledge-synced";

type SharedItem = { id: string; userId: string | null };

// Same text for the same data, whatever order the keys come back in.
function stableText(value: unknown): string {
    return JSON.stringify(value, (_key, item) =>
        item && typeof item === "object" && !Array.isArray(item)
            ? Object.fromEntries(Object.entries(item)
                .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
            : item);
}

// Brings one shared collection up to date and returns what it now holds.
async function syncCollection<T extends SharedItem>(
    name: string,
    userId: string,
    publicItems: T[],
    shouldRemove: (shared: T) => boolean
): Promise<T[]> {
    const result = await getDocs(collection(database, name));

    const byId = new Map(
        result.docs.map(item => [item.id, item.data() as T] as const)
    );

    // Removals first.
    for (const [id, shared] of byId) {
        if (shared.userId === userId && shouldRemove(shared)) {
            await deleteDoc(doc(database, name, id));
            byId.delete(id);
        }
    }

    for (const item of publicItems) {
        // Firestore rejects undefined fields.
        const clean = JSON.parse(JSON.stringify(item)) as T;
        const shared = byId.get(item.id);

        if (shared && stableText(shared) === stableText(clean)) {
            continue;
        }

        await setDoc(doc(database, name, item.id), clean);
        byId.set(item.id, clean);
    }

    return [...byId.values()];
}

export async function syncKnowledge(
    userId: string,
    deletedRecord?: Partial<DeletedItems> | null
): Promise<void> {
    const deleted =
        deletedRecord
            ? normalizeDeleted(deletedRecord)
            : emptyDeleted();

    const nodes = loadNodes().filter(item => item.userId === userId);
    const links = loadLinks().filter(item => item.userId === userId);
    const nodePages = loadNodePages().filter(item => item.userId === userId);
    const mentions = loadMentions().filter(item => item.userId === userId);

    const pages = loadPages().filter(page => page.userId === userId);
    const pagesById = new Map(pages.map(page => [page.id, page] as const));
    const blockIds = new Set(loadBlocks().map(block => block.id));

    const isPublicPage = (pageId: string) =>
        pagesById.get(pageId)?.visibility === "public" &&
        deleted.pages[pageId] === undefined;

    const isHiddenPage = (pageId: string) =>
        pagesById.get(pageId)?.visibility === "private" ||
        deleted.pages[pageId] !== undefined;

    const isPublic = (item: { visibility: string }) =>
        item.visibility === "public";

    // True when the original is now private or was deleted.
    function removed(
        local: { id: string; visibility: string }[],
        deletedIds: Record<string, string>
    ) {
        const hidden = new Set(
            local.filter(item => !isPublic(item)).map(item => item.id));

        return (shared: { id: string }) =>
            hidden.has(shared.id) || deletedIds[shared.id] !== undefined;
    }

    const nodePageRemoved = removed(nodePages, deleted.knowledgeNodePages);
    const mentionRemoved = removed(mentions, deleted.knowledgeMentions);

    // A mention goes once its block has been taken off the page.
    const isGoneBlock = (pageId: string, blockId: string) => {
        const page = pagesById.get(pageId);

        return deleted.blocks[blockId] !== undefined ||
            (page !== undefined && !page.blockIds.includes(blockId));
    };

    // Pages first, so content made private comes down before anything else.
    const sharedPages = await syncCollection(
        COLLECTIONS.pages,
        userId,
        pages
            .filter(page => isPublicPage(page.id))
            .flatMap(page => loadPageBundle(page.id, userId) ?? []),
        shared => isHiddenPage(shared.id)
    );

    const community: CommunityData = {
        pages: sharedPages,

        nodes: await syncCollection(
            COLLECTIONS.nodes,
            userId,
            // 2026-11-29: other names stay private. An old or draft
            // name must not appear just because the node is public.
            nodes.filter(isPublic).map(node => ({ ...node, aliases: [] })),
            removed(nodes, deleted.knowledgeNodes)
        ),

        nodePages: await syncCollection(
            COLLECTIONS.nodePages,
            userId,
            nodePages.filter(item => isPublic(item) && isPublicPage(item.pageId)),
            shared => nodePageRemoved(shared) || isHiddenPage(shared.pageId)
        ),

        links: await syncCollection(
            COLLECTIONS.links,
            userId,
            links.filter(isPublic),
            removed(links, deleted.knowledgeLinks)
        ),

        mentions: await syncCollection(
            COLLECTIONS.mentions,
            userId,
            mentions.filter(item =>
                isPublic(item) &&
                isPublicPage(item.pageId) &&
                blockIds.has(item.blockId) &&
                !isGoneBlock(item.pageId, item.blockId)),
            shared =>
                mentionRemoved(shared) ||
                isHiddenPage(shared.pageId) ||
                isGoneBlock(shared.pageId, shared.blockId)
        ),
    };

    // A full pull replaces the cache, so removed content disappears.
    if (stableText(community) !== stableText(loadCommunity())) {
        saveCommunity(community);
        window.dispatchEvent(new Event(KNOWLEDGE_SYNCED_EVENT));
    }
}
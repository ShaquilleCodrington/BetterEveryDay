// ======================================================
// previewSource.ts              (added 2026-11-30)
// ------------------------------------------------------
// Finds what a page link points at, for the hover preview.
//
// Community links read only the shared community copy
// (public pages). Every other link is one of your own
// pages on this device. Nothing else is read, so a
// preview never shows more than the link already could.
//
// 2026-12-03: node links preview too (loadNodePreviewSources),
// showing every page that uses the node, read the same way.
// ======================================================

// 2026-12-03: loadCommunityNode and linkedPages for node previews.
import { loadCommunity, loadCommunityNode } from "../community/storage/communityStorage";
import { linkedPages, loadPageBundle } from "../notes/storage/knowledgeStorage";
import type { KnowledgeNode } from "../notes/types";
import { loadPages } from "../notes/storage/notebookStorage";
import type { PageSource } from "./documentModel";

export function loadPreviewSource(pageId: string, path: string): PageSource | null {
    if (path.startsWith("/community/")) {
        return loadCommunity().pages.find(bundle => bundle.id === pageId) ?? null;
    }

    const page = loadPages().find(item => item.id === pageId);

    return page ? loadPageBundle(pageId, page.userId) : null;
}

// 2026-12-03: what a node link previews: every page that uses the node,
// first page first (the card's arrows step through them). Your own node
// shows your own pages; someone else's node shows only its public pages.
// Empty when no page uses the node.
export function loadNodePreviewSources(node: KnowledgeNode, userId: string | null): PageSource[] {
    if (node.userId === userId) {
        return linkedPages(node.id, userId)
            .map(page => loadPreviewSource(page.pageId, page.path))
            .filter((page): page is PageSource => page !== null);
    }

    return loadCommunityNode(node.id)?.pages ?? [];
}

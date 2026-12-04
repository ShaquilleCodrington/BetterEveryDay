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
// 2026-12-03: node links preview too (loadNodePreviewSource),
// showing the first page that uses the node, read the same way.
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

// 2026-12-03: what a node link previews. Your own node shows your own
// first page on it; someone else's node shows only its first public
// page. null (nothing to show) when no page uses the node.
export function loadNodePreviewSource(node: KnowledgeNode, userId: string | null): PageSource | null {
    if (node.userId === userId) {
        const first = linkedPages(node.id, userId)[0];
        return first ? loadPreviewSource(first.pageId, first.path) : null;
    }

    return loadCommunityNode(node.id)?.pages[0] ?? null;
}

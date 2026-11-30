// ======================================================
// previewSource.ts              (added 2026-11-30)
// ------------------------------------------------------
// Finds what a page link points at, for the hover preview.
//
// Community links read only the shared community copy
// (public pages). Every other link is one of your own
// pages on this device. Nothing else is read, so a
// preview never shows more than the link already could.
// ======================================================

import { loadCommunity } from "../community/storage/communityStorage";
import { loadPageBundle } from "../notes/storage/knowledgeStorage";
import { loadPages } from "../notes/storage/notebookStorage";
import type { PageSource } from "./documentModel";

export function loadPreviewSource(pageId: string, path: string): PageSource | null {
    if (path.startsWith("/community/")) {
        return loadCommunity().pages.find(bundle => bundle.id === pageId) ?? null;
    }

    const page = loadPages().find(item => item.id === pageId);

    return page ? loadPageBundle(pageId, page.userId) : null;
}

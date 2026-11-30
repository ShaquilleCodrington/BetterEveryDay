// ======================================================
// PageLinks.tsx                 (added 2026-11-29)
// ------------------------------------------------------
// A list of pages. Each name opens that page for reading.
// Used for "Pages on this node" and for backlinks.
//
// 2026-11-30: each name has a hover preview of the page
// (HoverPreview). Community links preview the public copy
// only; others preview your own page.
// ======================================================

import { Link } from "react-router-dom";
import type { PageEntry } from "../storage/knowledgeStorage";
// 2026-11-30
import HoverPreview from "../../document/HoverPreview";
import { loadPreviewSource } from "../../document/previewSource";

export default function PageLinks({ pages, empty }: {
    pages: Pick<PageEntry, "pageId" | "title" | "detail" | "path">[];
    // Shown when there are no pages.
    empty: string;
}) {
    if (pages.length === 0) {
        return <p style={{ opacity: 0.65 }}>{empty}</p>;
    }

    return (
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {pages.map(page => (
                <li key={page.pageId} style={{ padding: "4px 0", overflowWrap: "anywhere" }}>
                    {/* 2026-11-30 */}
                    <HoverPreview
                        path={page.path}
                        load={() => loadPreviewSource(page.pageId, page.path)}
                    >
                        <Link to={page.path} style={{ color: "rgba(160,190,255,0.9)" }}>
                            {page.title}
                        </Link>
                    </HoverPreview>
                    {page.detail && (
                        <span style={{ opacity: 0.65 }}> · {page.detail}</span>
                    )}
                </li>
            ))}
        </ul>
    );
}
// ======================================================
// PageReader.tsx                (added 2026-11-29)
// ------------------------------------------------------
// One page opened for reading: its nodes, its content and
// the pages that link to it. Nothing here can edit.
//
// My Nodes passes in your own copy. Community passes in
// the shared public copy. This file loads nothing itself.
// ======================================================

import { Link, useNavigate } from "react-router-dom";

import PublicPageView, { type LinkFor } from "../../community/editor/PublicPageView";
import type { KnowledgeNode, PageBundle } from "../types";
import type { KnowledgeGraph } from "../utils/knowledgeRules";
import type { PageEntry } from "../storage/knowledgeStorage";
import NodeMark from "./NodeMark";
import PageLinks from "./PageLinks";

interface PageReaderProps {
    bundle: PageBundle | null;
    missing: string;
    status: string;
    nodes: { node: KnowledgeNode; path: string }[];
    graph: KnowledgeGraph;
    linkFor: LinkFor;
    backlinks: Pick<PageEntry, "pageId" | "title" | "detail" | "path">[];
    // 2026-11-29: for your own page, where you can edit it.
    edit?: { place: string; path: string } | null;
    // 2026-12-16: the BetterEveryDay guide's checklists can be ticked.
    tickable?: boolean;
}

export default function PageReader({
    bundle, missing, status, nodes, graph, linkFor, backlinks, edit, tickable,
}: PageReaderProps) {
    const navigate = useNavigate();

    return (
        <>
            {/* 2026-11-29 */}
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
                <button type="button" onClick={() => navigate(-1)}>‹ Back</button>
                {edit && (
                    <button type="button" onClick={() => navigate(edit.path)}>
                        Edit in {edit.place}
                    </button>
                )}
            </div>

            {!bundle ? (
                <p style={{ opacity: 0.65 }}>{missing}</p>
            ) : (
                <article>
                    <h1 style={{ marginBottom: "4px", overflowWrap: "anywhere" }}>
                        {bundle.page.title || "Untitled Page"}
                    </h1>
                    <p style={{ opacity: 0.65, marginTop: 0 }}>{status}</p>

                    {nodes.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
                            {nodes.map(({ node, path }) => (
                                <span key={node.id} className="task-chip">
                                    <NodeMark node={node} graph={graph} />
                                    <Link to={path} style={{ color: "rgba(160,190,255,0.9)" }}>
                                        {node.title}
                                    </Link>
                                </span>
                            ))}
                        </div>
                    )}

                    <hr style={{ margin: "24px 0" }} />

                    <PublicPageView bundle={bundle} linkFor={linkFor} tickable={tickable} />

                    <hr style={{ margin: "24px 0" }} />

                    <h3>Backlinks</h3>
                    <PageLinks pages={backlinks} empty="No backlinks yet." />
                </article>
            )}
        </>
    );
}
// ======================================================
// ShowcaseSection.tsx           (added 2026-12-10)
// ------------------------------------------------------
// Help > BetterEveryDay guide (showcase.ts). 2026-12-16 (Shaq): moved
// from Community; the checklists are real and can be ticked.
// /help/guide          overview, list or graph
// /help/guide/<slug>   one guide page
// Same page reader and graph as the rest of Community, fed
// from the tour's own data instead of the synced copy.
// ======================================================

import { lazy, Suspense } from "react";
import { Link, useSearchParams } from "react-router-dom";

import ListGraphHeader from "../../Components/ListGraphHeader";
import PageReader from "../notes/editor/PageReader";
import NodeMark from "../notes/editor/NodeMark";
import { mentionedNode, visibleGraph } from "../notes/utils/knowledgeRules";
import type { LinkFor } from "./editor/PublicPageView";
import {
    SHOWCASE,
    SHOWCASE_LIST,
    SHOWCASE_PATH,
    showcaseBundle,
    showcasePagePath,
    showcaseSlug,
} from "./showcase";

const NodeGraph = lazy(() => import("../notes/graph/NodeGraph"));

const graph = visibleGraph({ nodes: SHOWCASE.nodes, links: SHOWCASE.links }, null);
const nodeFor = (slug: string) => SHOWCASE.nodes.find(node => showcaseSlug(node.id) === slug);

const linkFor: LinkFor = (blockId, title) => {
    const node = mentionedNode(blockId, title, SHOWCASE.mentions, SHOWCASE.nodes);
    return node ? showcasePagePath(showcaseSlug(node.id) ?? "") : null;
};

function Overview({ userId }: { userId: string }) {
    const [search, setSearch] = useSearchParams();
    const showGraph = search.get("view") === "graph";

    return (
        <>
            <ListGraphHeader
                title="BetterEveryDay"
                graph={showGraph}
                onView={value => setSearch(value ? { view: "graph" } : {}, { replace: true })}
            />
            <p className="showcase-intro">
                A short guide, built from BetterEveryDay's own pages, blocks and nodes. Each page is a
                node, and the graph shows them as trees: BetterEveryDay, then Features and Community,
                then each piece. Your own pages work the same way.
            </p>

            {showGraph ? (
                <div className="showcase-graph">
                    <Suspense fallback={null}>
                        <NodeGraph userId={userId} version={0} showcase />
                    </Suspense>
                </div>
            ) : (
                <ul className="showcase-list">
                    {SHOWCASE_LIST.map(item => {
                        const node = nodeFor(item.slug);
                        return (
                            <li key={item.slug}>
                                <Link to={showcasePagePath(item.slug)} className="showcase-item">
                                    <span className="showcase-item__title">
                                        {node && <NodeMark node={node} graph={graph} />}
                                        {item.title}
                                    </span>
                                    <span className="showcase-item__blurb">{item.blurb}</span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}

function TourPage({ slug }: { slug: string }) {
    const bundle = showcaseBundle(slug);
    const node = nodeFor(slug);
    const backlinkIds = new Set(SHOWCASE.mentions
        .filter(item => item.nodeId === node?.id && item.pageId !== bundle?.id)
        .map(item => item.pageId));

    return (
        <>
            <nav style={{ marginBottom: "12px" }}>
                <Link to="/help" className="showcase-crumb">Help</Link>{" › "}
                <Link to={SHOWCASE_PATH} className="showcase-crumb">BetterEveryDay guide</Link>
            </nav>
            <PageReader
                bundle={bundle}
                missing="This guide page doesn't exist."
                tickable
                status="From BetterEveryDay"
                nodes={node ? [{ node, path: showcasePagePath(slug) }] : []}
                graph={graph}
                linkFor={linkFor}
                backlinks={SHOWCASE.pages
                    .filter(item => backlinkIds.has(item.id))
                    .map(item => ({
                        pageId: item.id,
                        title: item.page.title,
                        detail: "",
                        path: showcasePagePath(showcaseSlug(item.id) ?? ""),
                    }))}
            />
        </>
    );
}

export default function ShowcaseSection({ slug, userId }: { slug?: string; userId: string }) {
    const [search] = useSearchParams();
    const showGraph = !slug && search.get("view") === "graph";

    return (
        <div style={{ height: "100%", overflowY: "auto", overflowX: "hidden", background: "var(--bg-panel)" }}>
            <main style={{ display: "flex", justifyContent: "center", padding: "clamp(12px, 4vw, 40px)" }}>
                <div
                    className="glass-panel"
                    style={{
                        width: "95%", maxWidth: "100%", boxSizing: "border-box",
                        padding: "clamp(16px, 4vw, 48px)",
                        ...(showGraph
                            ? { display: "flex", flexDirection: "column" as const, minHeight: "560px" }
                            : null),
                    }}
                >
                    {slug ? <TourPage slug={slug} /> : <Overview userId={userId} />}
                </div>
            </main>
        </div>
    );
}

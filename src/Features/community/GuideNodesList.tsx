// ======================================================
// GuideNodesList.tsx            (moved 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): BetterEveryDay's own nodes live in Community >
// Knowledge Nodes, with everything shared. My Nodes holds only the nodes
// you made or added. "Add to my nodes" brings one into your own.
// ======================================================
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ColorDot } from "../notes/editor/NodeMark";
import { GUIDE_NODES, adoptGuideNode, guideNodeLooks, myGuideCopy, refreshGuideCopies, removeGuideNode } from "./guideNodes";
import { autoSync } from "../../Services/Snapshot/syncManager";

const muted = { opacity: 0.65 } as const;
const linkStyle = { color: "rgba(160,190,255,0.9)" } as const;

// 2026-12-21 (Shaq): BetterEveryDay's own nodes, there for everyone.
// "Add to my nodes" makes one yours (with its parent), to put on your
// own pages and build on.
export default function GuideNodesList({ userId, onChanged }: { userId: string | null; onChanged?: () => void }) {
    const [, setVersion] = useState(0);
    // The same colours the graph gives them (generation colours).
    const guideLooks = new Map(guideNodeLooks().map(look => [look.title, look] as const));
    // Copies you added follow the original's latest name.
    useEffect(() => {
        if (refreshGuideCopies(userId)) void Promise.resolve().then(() => setVersion(v => v + 1));
    }, [userId]);
    function changed() {
        setVersion(v => v + 1);
        onChanged?.();
        if (userId) void autoSync(userId);
    }
    function adopt(title: string) {
        adoptGuideNode(title, userId);
        changed();
    }
    // 2026-12-22 (Shaq): take it back out of My Nodes; it stays here.
    // Your pages on it are kept, and adding it again brings it back.
    function remove(title: string) {
        removeGuideNode(title, userId);
        changed();
    }
    return (
        <section>
            <h3 style={{ marginBottom: "4px" }}>
                <ColorDot color={guideLooks.get(GUIDE_NODES[0]?.title ?? "")?.color ?? "var(--accent)"} />
                BetterEveryDay nodes
                <span style={muted}> · shared by BetterEveryDay, kept up to date for everyone</span>
            </h3>
            <p style={muted}>
                What each part of the app does and how they connect. Open one to read it.
                Add one to your nodes to put it on your own pages and build on it. It stays
                tied to BetterEveryDay's, so our updates reach it. Remove it any time and it
                stays here; your pages are kept.
            </p>
            {GUIDE_NODES.map(guide => {
                const mine = myGuideCopy(guide.title, userId);
                const look = guideLooks.get(guide.title);
                return (
                    <div key={guide.slug} style={{ padding: "5px 0", paddingLeft: `${Math.min(guide.depth, 4) * 20}px` }}>
                        {look && <ColorDot color={look.color} ring={look.ringColor} />}
                        <Link to={guide.path} style={linkStyle}>{guide.title}</Link>
                        <span style={muted}> · {guide.blurb}</span>{" "}
                        {mine ? (
                            <>
                                <Link to={`/nodes/${mine.id}`} style={linkStyle}>In your nodes</Link>{" "}
                                <button type="button" style={{ width: "auto", padding: "2px 10px", fontSize: "0.8rem" }} onClick={() => remove(guide.title)}>
                                    Remove from my nodes
                                </button>
                            </>
                        ) : (
                            <button type="button" style={{ width: "auto", padding: "2px 10px", fontSize: "0.8rem" }} onClick={() => adopt(guide.title)}>
                                + Add to my nodes
                            </button>
                        )}
                    </div>
                );
            })}
        </section>
    );
}


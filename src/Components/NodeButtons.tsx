// ======================================================
// NodeButtons.tsx              (added 2026-11-29)
// ------------------------------------------------------
// "+ Create New Node" and "+ Add Node", shown beside
// the task buttons on notebook and journey pages. Both put
// [[Name]] on the page, so they work like typing it.
// 2026-12-03: "+ Add Subnode" too. It opens the same node
// popup and links the node under this page's node; the
// subnode then shows in the strip at the top of the page.
// ======================================================

import { useCallback, useRef, useState } from "react";
import { useClickAway } from "./useClickAway";
import Tooltip from "./Tooltip";
import NodeTitlePopup from "./NodeTitlePopup";
import { loadGraph } from "../Features/notes/storage/knowledgeStorage";

interface NodeButtonsProps {
    userId: string | null;
    // Returns a message if the node couldn't be added.
    onAddNode: (title: string) => string | null;
    // 2026-12-03: adds a subnode of the page's node. Returns a message
    // if it couldn't be added.
    onAddSubnode: (title: string) => string | null;
}

export default function NodeButtons({ userId, onAddNode, onAddSubnode }: NodeButtonsProps) {
    const [showCreate, setShowCreate] = useState(false);
    // 2026-12-03
    const [showSubnode, setShowSubnode] = useState(false);
    const [showPicker, setShowPicker] = useState(false);
    // 2026-12-20 (Shaq): clicking anywhere else closes the node list.
    const pickerRef = useRef<HTMLDivElement>(null);
    const closePicker = useCallback(() => setShowPicker(false), []);
    useClickAway(pickerRef, showPicker, closePicker);
    const [message, setMessage] = useState<string | null>(null);

    // Your nodes and public ones, read only while the list is open.
    const nodes = showPicker
        ? loadGraph(userId).nodes
            .filter(node => !node.deletedAt)
            .sort((a, b) => a.title.localeCompare(b.title))
        : [];

    // Picking a node that already exists.
    function add(name: string) {
        const result = onAddNode(name);
        setMessage(result);
        if (result === null) setShowPicker(false);
    }

    return (
        // Its own row, directly under the task buttons. 2026-12-09: the
        // shared page-actions row, so every page button is the same size.
        <div className="page-actions__row">
            <Tooltip text="Make a node and put it on this page">
                <button
                    onClick={() => setShowCreate(true)}
                    className="page-actions__button"
                >
                    + Create New Node
                </button>
            </Tooltip>

            <div className="page-actions__picker" ref={pickerRef}>
                <Tooltip text="Put an existing node on this page">
                    <button onClick={() => setShowPicker(!showPicker)} className="page-actions__button">
                        {/* 2026-12-03: was "+ Add Node Block" */}
                        + Add Node
                    </button>
                </Tooltip>

                {showPicker && (
                    <div
                        className="popover-panel"
                        style={{
                            width: "min(360px, 100%)", minWidth: "240px",
                            boxSizing: "border-box", marginTop: "8px",
                            background: "#1a1a2e", borderRadius: 8, padding: 12,
                            maxHeight: "320px", overflowY: "auto",
                            boxShadow: "0 8px 24px rgba(0,0,0,.35)",
                        }}
                    >
                        <h4 style={{ marginTop: 0, marginBottom: 8 }}>Select Node</h4>

                        {nodes.length === 0 ? (
                            <div style={{ padding: "10px 0", opacity: 0.7 }}>
                                No nodes yet.
                            </div>
                        ) : (
                            nodes.map(node => (
                                <div
                                    key={node.id}
                                    onClick={() => add(node.title)}
                                    style={{
                                        padding: "10px", cursor: "pointer",
                                        overflowWrap: "anywhere",
                                        borderBottom: "1px solid rgba(255,255,255,.15)",
                                    }}
                                >
                                    {node.title}
                                    <span style={{ opacity: 0.6 }}>
                                        {" "}· {node.visibility === "public" ? "Public" : "Private"}
                                    </span>
                                </div>
                            ))
                        )}

                        {message && <p role="status">{message}</p>}

                        <button onClick={() => setShowPicker(false)} style={{ marginTop: 12 }}>
                            Close
                        </button>
                    </div>
                )}
            </div>

            {/* 2026-12-03: replaces the subnode field at the top of the page. */}
            <Tooltip text="Add a node under this page's node">
                <button
                    onClick={() => setShowSubnode(true)}
                    className="page-actions__button"
                >
                    + Add Subnode
                </button>
            </Tooltip>

            {showSubnode && (
                <NodeTitlePopup
                    userId={userId}
                    heading="Add Subnode"
                    onCreate={onAddSubnode}
                    onClose={() => setShowSubnode(false)}
                />
            )}

            {showCreate && (
                <NodeTitlePopup
                    // 2026-11-29
                    userId={userId}
                    onCreate={onAddNode}
                    onClose={() => setShowCreate(false)}
                />
            )}
        </div>
    );
}
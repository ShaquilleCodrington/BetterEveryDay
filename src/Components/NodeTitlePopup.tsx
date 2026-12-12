import { createPortal } from "react-dom";
// ======================================================
// NodeTitlePopup.tsx             (added 2026-11-29)
// ------------------------------------------------------
// The "Create New Node" popup. Used beside the task
// buttons and on the Nodes screen.
// 2026-12-03: also "Add Subnode" (heading), from the same
// row of node buttons.
// ======================================================

import { useState } from "react";
// 2026-11-29
import { findNode, similarNodes } from "../Features/notes/storage/knowledgeStorage";

interface NodeTitlePopupProps {
    // 2026-11-29: whose nodes to look through for a matching name.
    userId: string | null;
    // Returns a message if the node couldn't be made.
    onCreate: (title: string) => string | null;
    onClose: () => void;
    // 2026-12-03: the popup's title. Missing = "Create New Node".
    heading?: string;
}

export default function NodeTitlePopup({ userId, onCreate, onClose, heading = "Create New Node" }: NodeTitlePopupProps) {
    const [title, setTitle] = useState("");
    const [message, setMessage] = useState<string | null>(null);

    // 2026-11-29: shown while you type, before anything is made.
    const name = title.trim();
    const existing = name ? findNode(name, userId) : null;
    const similar = name && !existing ? similarNodes(name, userId) : [];

    function use(nodeName: string) {
        const result = onCreate(nodeName);
        setMessage(result);
        if (result === null) onClose();
    }

    // 2026-12-12 (Shaq): drawn on top of the whole window, so it is always
    // in view, wherever the page is scrolled to.
    return createPortal((
        <div className="popup-overlay">
            <form
                className="glass-panel popup-window"
                onSubmit={(event) => {
                    event.preventDefault();
                    use(title);
                }}
            >
                <h2>{heading}</h2>

                <div className="form-field">
                    <label>Title</label>
                    <input
                        autoFocus
                        aria-label="Node title"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                    />
                </div>

                {/* 2026-11-29 */}
                {existing && (
                    <p>This node already exists, so “{existing.title}” will be used.</p>
                )}

                {similar.length > 0 && (
                    <div>
                        <p>Did you mean one of these?</p>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                            {similar.map(node => (
                                <button key={node.id} type="button" onClick={() => use(node.title)}>
                                    Use “{node.title}”
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {message && <p role="status">{message}</p>}

                <div className="popup-actions">
                    <button type="submit" className="btn-primary">
                        {existing ? "Use Node" : "Create Node"}
                    </button>
                    <button type="button" onClick={onClose}>Cancel</button>
                </div>
            </form>
        </div>
    ), document.body);
}
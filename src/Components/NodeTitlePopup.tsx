// ======================================================
// NodeTitlePopup.tsx             (added 2026-11-29)
// ------------------------------------------------------
// The "Create New Node" popup. Used beside the task
// buttons and on the Nodes screen.
// ======================================================

import { useState } from "react";

interface NodeTitlePopupProps {
    // Returns a message if the node couldn't be made.
    onCreate: (title: string) => string | null;
    onClose: () => void;
}

export default function NodeTitlePopup({ onCreate, onClose }: NodeTitlePopupProps) {
    const [title, setTitle] = useState("");
    const [message, setMessage] = useState<string | null>(null);

    return (
        <div className="popup-overlay">
            <form
                className="glass-panel popup-window"
                onSubmit={(event) => {
                    event.preventDefault();
                    const result = onCreate(title);
                    setMessage(result);
                    if (result === null) onClose();
                }}
            >
                <h2>Create New Node</h2>

                <div className="form-field">
                    <label>Title</label>
                    <input
                        autoFocus
                        aria-label="Node title"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                    />
                </div>

                {message && <p role="status">{message}</p>}

                <div className="popup-actions">
                    <button type="submit" className="btn-primary">Create Node</button>
                    <button type="button" onClick={onClose}>Cancel</button>
                </div>
            </form>
        </div>
    );
}
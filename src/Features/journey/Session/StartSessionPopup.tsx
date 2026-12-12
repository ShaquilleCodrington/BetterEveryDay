import { createPortal } from "react-dom";
import { useState } from "react";

// 2026-12-04: Edit Session only. A page's session starts from a preset
// (the journey's name, 45 minutes), so there is no separate Plan step:
// this popup edits what's shown. Mood and Session Goal were removed
// from the form (they are still kept on the session).
interface StartSessionPopupProps
{
    onClose: () => void;

    onStart: (sessionData: {
        type: string;
        plannedDuration: number;
    }) => void;

    // The values shown on the page (the preset, or the session's).
    initialData: {
        type: string;
        plannedDuration: number;
    };
}

export default function StartSessionPopup(
{
    onClose,
    onStart,
    initialData,
}: StartSessionPopupProps)
{
    const [type, setType] = useState(initialData.type);
    // 2026-12-04: kept as text so the box can be emptied and 45 typed,
    // without a 0 that can't be removed.
    const [duration, setDuration] = useState(String(initialData.plannedDuration));

    function handleSave()
    {
        const minutes = Number(duration);

        onStart({
            type: type.trim() || initialData.type,
            plannedDuration:
                Number.isFinite(minutes) && minutes > 0
                    ? Math.round(minutes)
                    : initialData.plannedDuration,
        });
    }

    // 2026-12-12 (Shaq): drawn on top of the whole window, so it is always
    // in view, wherever the page is scrolled to.
    return createPortal((
         <div
        style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            pointerEvents: "auto",
        }}
    >
        <div
            style={{
                width: "400px",
                background: "#1a1a2e",
                padding: "20px",
                borderRadius: "10px",
                zIndex: 10000,
            }}
            onClick={(e) =>
                e.stopPropagation()
            }
        >
                <h2>Edit Session</h2>

                {/* NAME */}
                <label>Name</label>
                <input
                    autoFocus
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    style={{ width: "100%", marginBottom: "10px" }}
                />

                {/* DURATION */}
                <label>Duration (minutes)</label>
                <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={duration}
                    onChange={(e) =>
                        setDuration(e.target.value)
                    }
                    onKeyDown={(e) => {
                        if (e.key === "Enter") handleSave();
                    }}
                    style={{ width: "100%", marginBottom: "20px" }}
                />

                <button
                    onClick={handleSave}
                    style={{ marginRight: "10px" }}
                >
                    Save
                </button>

                <button onClick={onClose}>Cancel</button>
            </div>
        </div>
    ), document.body);
}
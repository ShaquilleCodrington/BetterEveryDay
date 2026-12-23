// ======================================================
// LikeButton.tsx           (added 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): one heart for every comment in the app (Chat,
// team talk, shared pages, the Feedback Board). Click it and it fills
// up, pops and stays a purple heart. Click again to take the like back.
// ======================================================
import { useState } from "react";
import { Heart } from "lucide-react";

export default function LikeButton({ liked, count, onToggle, disabled = false }: {
    liked: boolean;
    count: number;
    onToggle: () => void;
    disabled?: boolean;
}) {
    // Plays the fill and pop once, only when you like it (not on load).
    const [popping, setPopping] = useState(false);
    const label = liked ? "Remove your like" : "Like";
    return (
        <button
            type="button"
            className={`like-button${liked ? " like-button--on" : ""}${popping ? " like-button--pop" : ""}`}
            aria-pressed={liked}
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={() => { if (!liked) setPopping(true); onToggle(); }}
            onAnimationEnd={() => setPopping(false)}
        >
            <Heart size={15} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
            {count > 0 && <span>{count}</span>}
        </button>
    );
}

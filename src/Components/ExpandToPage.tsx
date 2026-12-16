// ======================================================
// ExpandToPage.tsx
// ------------------------------------------------------
// 2026-12-16 (Shaq, round 18): a block that has its own page gets an
// Expand icon in its top-right corner. Clicking it opens that page.
//   <ExpandToPage to="/business/shared" what="Shared" />
// The block needs the class "has-expand" (position: relative); the CSS
// lives at the end of layout.css.
// ======================================================

import { Maximize2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function ExpandToPage({ to, what }: { to: string; what: string }) {
    const navigate = useNavigate();
    return (
        <button
            type="button"
            className="expand-to-page"
            title="Expand"
            aria-label={`Expand: open ${what}`}
            onClick={() => navigate(to)}
        >
            <Maximize2 size={15} aria-hidden="true" />
        </button>
    );
}

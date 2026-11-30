// ======================================================
// CollapsibleDivider.tsx        (added 2026-11-30)
// ------------------------------------------------------
// A divider line that collapses the section above it.
// Click anywhere on the line (or its arrow) to hide the
// section; the line stays as a slim bar with the arrow
// and the section's name, and clicking it brings the
// section back. Used on Journey pages.
// ======================================================

import { ChevronDown, ChevronUp } from "lucide-react";
// 2026-11-30: styles live with the other CSS files.
import "../Css/CollapsibleDivider.css";

export default function CollapsibleDivider({ label, collapsed, onToggle }: {
    // The section above, e.g. "Session".
    label: string;
    collapsed: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            className={`collapsible-divider${collapsed ? " collapsible-divider--collapsed" : ""}`}
            aria-expanded={!collapsed}
            aria-label={`${collapsed ? "Show" : "Hide"} ${label}`}
            title={`${collapsed ? "Show" : "Hide"} ${label}`}
            onClick={onToggle}
        >
            <span className="collapsible-divider-mark">
                {collapsed ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
                {collapsed && <span>{label}</span>}
            </span>
        </button>
    );
}

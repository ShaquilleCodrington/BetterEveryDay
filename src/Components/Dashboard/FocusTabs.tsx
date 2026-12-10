// ======================================================
// FocusTabs.tsx
// ------------------------------------------------------
// 2026-12-08: the page tabs, reworked into folder tabs that
// stand in for the Sidebar while it's hidden.
//
// They work like the Research shortcuts: a thin strip at
// the top of the page brings them in when the pointer
// reaches it, and clicking back in the page puts them away.
// The tabs sit behind each other like folder tabs; the
// open page's tab is in front, and a hovered tab lifts.
//
// The pages come from the same list as the Sidebar
// (Data/workspaceMode.ts), so the two always match.
//
// 2026-12-09: shaped like real folder tabs, all leaning
// the same way, each set a little behind the one before
// it. "inline" keeps them on show at the top of the
// Dashboard, where the open tab runs into the page.
// ======================================================

import { useEffect, useRef, useState } from "react";

// True on phone-width screens, kept up to date as the window changes.
function useNarrow(query = "(max-width: 600px)"): boolean {
    const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
    useEffect(() => {
        const list = window.matchMedia(query);
        const onChange = () => setNarrow(list.matches);
        list.addEventListener("change", onChange);
        return () => list.removeEventListener("change", onChange);
    }, [query]);
    return narrow;
}
import { useLocation, useNavigate } from "react-router-dom";
import { tabsForMode, useWorkspaceMode } from "../../Data/workspaceMode";
import { toggleResearch } from "../../Features/research/researchStorage";

interface FocusTabsProps {
    // "reveal": tucked away until the pointer reaches the top strip.
    // "inline": always on show (the Dashboard).
    variant?: "reveal" | "inline";
}

// Shorter tab names for phones, where two rows of four share the width.
const SHORT_LABELS: Record<string, string> = {
    "Business Hub": "Hub",
    "Task List": "Tasks",
    "My Nodes": "Nodes",
};

export default function FocusTabs({ variant = "reveal" }: FocusTabsProps) {
    const navigate = useNavigate();
    const location = useLocation();
    const [mode] = useWorkspaceMode();
    const [revealed, setRevealed] = useState(false);
    const inline = variant === "inline";
    const open = inline || revealed;
    const tabsRef = useRef<HTMLDivElement>(null);

    // Clicking anywhere outside the tabs puts them away.
    useEffect(() => {
        if (!revealed) return;
        const onPointerDown = (event: PointerEvent) => {
            if (!tabsRef.current?.contains(event.target as Node)) setRevealed(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [revealed]);

    const tabs = tabsForMode(mode);
    const path = location.pathname.toLowerCase();
    const narrow = useNarrow();

    // Business Hub is only "open" on /business itself.
    const isActiveTab = (tab: (typeof tabs)[number]) => tab.path !== undefined &&
        (tab.id === "business" ? path === tab.path : path.startsWith(tab.path));

    // 2026-12-09 (Shaq): on a phone the tabs don't fit on one line, so they
    // split into two rows, like a second row of folders standing behind the
    // first. The row with the open page is always in front, touching the
    // page; the other row sits behind, slightly higher. Each tab gets an equal
    // share of the width, so every one has a clear place to tap.
    const half = Math.ceil(tabs.length / 2);
    const rows = narrow && tabs.length > 4 ? [tabs.slice(0, half), tabs.slice(half)] : [tabs];
    const frontIndex = Math.max(0, rows.findIndex((row) => row.some(isActiveTab)));
    const ordered = rows.length === 1 ? rows : [rows[1 - frontIndex], rows[frontIndex]];

    const renderTab = (tab: (typeof tabs)[number], index: number, count: number) => {
        const isActive = isActiveTab(tab);
        return (
            <button
                key={tab.id}
                type="button"
                className={`focus-tabs__tab${isActive ? " focus-tabs__tab--active" : ""}`}
                // Earlier tabs sit in front of later ones, like a stack of folders.
                style={{ zIndex: isActive ? count + 1 : count - index }}
                tabIndex={open ? 0 : -1}
                onClick={() => {
                    if (tab.path) navigate(tab.path);
                    else toggleResearch();
                    setRevealed(false);
                }}
            >
                {/* 2026-12-09: on a phone long names were cut ("Busines...",
                    "My N..."); the tabs use short names there. */}
                <span className="focus-tabs__label">{narrow ? (SHORT_LABELS[tab.label] ?? tab.label) : tab.label}</span>
            </button>
        );
    };

    return (
        <div
            ref={tabsRef}
            className={`focus-tabs focus-tabs--${variant}${open ? " focus-tabs--open" : ""}${ordered.length > 1 ? " focus-tabs--two-rows" : ""}`}
            onPointerEnter={inline ? undefined : () => setRevealed(true)}
        >
            {ordered.map((row, rowIndex) => {
                const back = ordered.length > 1 && rowIndex === 0;
                return (
                    <nav
                        key={back ? "back" : "front"}
                        className={`focus-tabs__row${back ? " focus-tabs__row--back" : ""}`}
                        aria-label={back ? "More pages" : "Pages"}
                    >
                        {row.map((tab, index) => renderTab(tab, index, row.length))}
                    </nav>
                );
            })}
            {/* The strip that brings the tabs in. */}
            {!inline && <div className="focus-tabs__reveal" aria-hidden="true" />}
        </div>
    );
}

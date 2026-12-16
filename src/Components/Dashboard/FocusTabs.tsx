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

import { useEffect, useLayoutEffect, useRef, useState } from "react";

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
import { useBusiness } from "../../Features/business/businessStorage";
import { toggleResearch } from "../../Features/research/researchStorage";
import { createPortal } from "react-dom";
import { makeScrollUpTimer } from "../../Data/scrollReveal";
import { saveXAnswer, savedXAnswer, setPageTabsOff, usePageTabsOff } from "../../Data/pageTabsSetting";

interface FocusTabsProps {
    // "reveal": tucked away until the pointer reaches the top strip.
    // "inline": always on show (the Dashboard).
    variant?: "reveal" | "inline";
}

// Shorter tab names for phones, where two rows of four share the width.
const SHORT_LABELS: Record<string, string> = {
    "Business Hub": "Hub",
    "Group Hub": "Hub",
    "Task List": "Tasks",
    "My Nodes": "Nodes",
};

// 2026-12-16 (Shaq): the page the tabs were put away on (see below).
let dismissedOnPath: string | null = null;

// 2026-12-16 (Shaq, round 18): coming back over the page, the tabs leave on
// their own after this long unless you're pointing at them or using them.
const FLOAT_STAY_MS = 4000;
// Phones (touch): about 3.5 seconds of steady scrolling up, so they're very
// hard to bring up by accident. Computers keep 2 seconds (scrollReveal.ts).
const PHONE_HOLD_MS = 3500;
const isTouch = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

export default function FocusTabs({ variant = "reveal" }: FocusTabsProps) {
    const navigate = useNavigate();
    const location = useLocation();
    const [mode] = useWorkspaceMode();
    const { business } = useBusiness();
    const [revealed, setRevealed] = useState(false);
    // 2026-12-12 (Shaq, round 9): switched off for good from the X or Settings.
    const tabsOff = usePageTabsOff();
    const [askingX, setAskingX] = useState(false);
    const [dontAsk, setDontAsk] = useState(false);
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

    const tabs = tabsForMode(mode, business);
    const path = location.pathname.toLowerCase();
    const narrow = useNarrow();

    // 2026-12-10 (Shaq): on any screen, tabs that don't fit on one line
    // stack into two rows instead of running off the edge. `needed` is the
    // width one row took the last time it overflowed; the tabs go back to one
    // row once there is that much room again.
    const [needed, setNeeded] = useState(0);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const node = tabsRef.current;
        if (!node) return;
        const observer = new ResizeObserver(() => setWidth(node.clientWidth));
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    // 2026-12-10: pages with a side drawer (the Notebook and Journey browser)
    // start it under the tabs, so the tabs are never covered. The page reads
    // the tabs' height from --focus-tabs-height (0 while they're folded away).
    useEffect(() => {
        const node = tabsRef.current;
        const page = node?.parentElement;
        if (!node || !page || !inline) return;
        const apply = () => page.style.setProperty("--focus-tabs-height", `${node.offsetHeight}px`);
        apply();
        const observer = new ResizeObserver(apply);
        observer.observe(node);
        return () => {
            observer.disconnect();
            page.style.removeProperty("--focus-tabs-height");
        };
    }, [inline]);

    // A new set of tabs (the other mode) is measured afresh.
    const tabKey = tabs.map((tab) => tab.id).join();
    useEffect(() => setNeeded(0), [tabKey]);
    const tooWide = needed > 0 && width < needed;

    // 2026-12-10 (Shaq): the tabs get out of the way while you read. Scrolling
    // down a page hides them; scrolling up, reaching the top, or moving the
    // pointer up to the top edge brings them back.
    const [hidden, setHidden] = useState(() => dismissedOnPath === path);
    const hiddenRef = useRef(hidden);
    hiddenRef.current = hidden;
    // 2026-12-10 (Shaq): the X puts the tabs away. 2026-12-15 (Shaq): they're
    // gone from this page until you open another page; neither scrolling up
    // nor the pointer at the top edge brings them back.
    // 2026-12-16 (Shaq): they kept coming back on the same page when the
    // page redrew its tabs. Which page they were put away on is now kept
    // outside the tabs, so a redraw doesn't bring them back; leaving the
    // page clears it, so coming back to it shows them again.
    const [dismissed, setDismissedState] = useState(() => dismissedOnPath === path);
    const setDismissed = (next: boolean) => {
        dismissedOnPath = next ? path : null;
        setDismissedState(next);
    };
    const dismissedRef = useRef(dismissed);
    dismissedRef.current = dismissed;
    // 2026-12-16 (Shaq, round 18): "floating" = the page under the tabs is
    // scrolled down. Then the tabs are see-through (you can read the page
    // under them, no blur), with a line along their top, and they slide in
    // over the text. At the top of the page they sit above it as usual and
    // the page starts below them. "folded" = the page scrolls inside its own
    // box (Notebook, Journey), so the tabs' space is given back to the page
    // while it's scrolled, instead of staying an empty band.
    const [floating, setFloating] = useState(false);
    const leaveTimer = useRef<number | undefined>(undefined);
    const holdingRef = useRef(false);
    const [height, setHeight] = useState(0);
    useLayoutEffect(() => {
        const el = tabsRef.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
        ro.observe(el, { box: "border-box" });
        return () => ro.disconnect();
    }, []);
    useEffect(() => {
        if (!inline) return;
        const last = new WeakMap<EventTarget, number>();
        let travel = 0;
        // 2026-12-12 (Shaq, round 9): the tabs now slide over the page
        // instead of folding (the page never moves), so there's no jump to
        // ignore. A short flick up doesn't bring them back; a long, steady
        // scroll up does (about half a screen).
        // 2026-12-14 (Shaq): measured in time instead: about 2 seconds of
        // scrolling up (scrollReveal.ts, the same rule as the toolbar).
        const upTimer = makeScrollUpTimer(isTouch() ? PHONE_HOLD_MS : undefined);
        const clearLeave = () => { window.clearTimeout(leaveTimer.current); leaveTimer.current = undefined; };
        const set = (next: boolean) => {
            if (hiddenRef.current === next) return;
            travel = 0;
            upTimer.reset();
            clearLeave();
            setHidden(next);
        };
        // Back over the page: they go away again on their own after a while.
        const leaveLater = () => {
            clearLeave();
            leaveTimer.current = window.setTimeout(function tryLeave() {
                if (holdingRef.current) { leaveTimer.current = window.setTimeout(tryLeave, 1000); return; }
                set(true);
            }, FLOAT_STAY_MS);
        };
        const onScroll = (event: Event) => {
            const target = event.target;
            const element = target instanceof Document ? target.scrollingElement : target instanceof Element ? target : null;
            if (!element || tabsRef.current?.contains(element)) return;
            // Sideways scrollers (a tab row, a table) don't count.
            const top = element.scrollTop;
            const before = last.get(element) ?? 0;
            last.set(element, top);
            // Smooth scrolling arrives in small steps: add them up per direction.
            const step = top - before;
            travel = Math.sign(step) === Math.sign(travel) ? travel + step : step;
            // 2026-12-12 (Shaq): after the X, scrolling never brings them back
            // on this page (2026-12-15: nor does the pointer at the top edge).
            const heldUp = upTimer.step(step);
            setFloating(top > 48);
            if (dismissedRef.current) return;
            if (top <= 4) { set(false); clearLeave(); }
            else if (travel > 24 && top > 48) set(true);
            else if (heldUp) { set(false); leaveLater(); }
        };
        const onPointerMove = (event: PointerEvent) => {
            if (!hiddenRef.current) return;
            // 2026-12-16 (Shaq, round 18): only a mouse pointer at the top
            // edge brings them back. Taps (phones, touch screens) never do.
            if (event.pointerType !== "mouse") return;
            // 2026-12-15 (Shaq): after the X the tabs are gone from this page;
            // the top edge doesn't bring them back. Another page does.
            if (dismissedRef.current) return;
            // The strip along the top of the page (under the toolbar), a
            // little deeper than the page's own padding so it's easy to hit.
            const page = tabsRef.current?.closest(".page-container") ?? tabsRef.current?.parentElement;
            const area = page?.getBoundingClientRect();
            if (area && event.clientY >= area.top - 4 && event.clientY <= area.top + 44 &&
                event.clientX >= area.left && event.clientX <= area.right) {
                setDismissed(false);
                set(false);
                leaveLater();
            }
        };
        document.addEventListener("scroll", onScroll, true);
        document.addEventListener("pointermove", onPointerMove);
        // 2026-12-16 (Shaq, round 18): no tap on the top strip any more.
        return () => {
            clearLeave();
            document.removeEventListener("scroll", onScroll, true);
            document.removeEventListener("pointermove", onPointerMove);
        };
    }, [inline]);
    // A new page starts with the tabs on show.
    useEffect(() => {
        if (dismissedOnPath === path) return;
        dismissedOnPath = null;
        setHidden(false);
        setDismissedState(false);
        setFloating(false);
    }, [path]);

    // Away while the page is scrolled: their space folds so the page uses
    // it. Coming back, they unfold and push the page down a little, slowly.
    const folded = inline && floating && hidden && !dismissed;

    // Business Hub is only "open" on /business itself.
    const isActiveTab = (tab: (typeof tabs)[number]) => tab.path !== undefined &&
        (tab.id === "business" ? path === tab.path : path.startsWith(tab.path));

    // 2026-12-09 (Shaq): on a phone the tabs don't fit on one line, so they
    // split into two rows, like a second row of folders standing behind the
    // first. The row with the open page is always in front, touching the
    // page; the other row sits behind, slightly higher. Each tab gets an equal
    // share of the width, so every one has a clear place to tap.
    const half = Math.ceil(tabs.length / 2);
    const stacked = (narrow || tooWide) && tabs.length > 4;
    const rows = stacked ? [tabs.slice(0, half), tabs.slice(half)] : [tabs];
    const frontIndex = Math.max(0, rows.findIndex((row) => row.some(isActiveTab)));
    const ordered = rows.length === 1 ? rows : [rows[1 - frontIndex], rows[frontIndex]];

    // One row that runs past the edge: note how wide it needs to be and stack.
    const rowRef = useRef<HTMLElement>(null);
    useLayoutEffect(() => {
        const row = rowRef.current;
        if (stacked || !row) return;
        if (row.scrollWidth > row.clientWidth + 1) setNeeded(row.scrollWidth);
    });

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

    // Switched off: the page shows no tabs (the Sidebar still has every page).
    if (inline && tabsOff && !askingX) return null;

    return (
        <div
            ref={tabsRef}
            className={`focus-tabs focus-tabs--${variant}${open ? " focus-tabs--open" : ""}${ordered.length > 1 ? " focus-tabs--two-rows" : ""}${hidden ? " focus-tabs--hidden" : ""}${dismissed ? " focus-tabs--dismissed" : ""}${inline && floating ? " focus-tabs--floating" : ""}${inline && folded ? " focus-tabs--folded" : ""}`}
            style={inline && height ? { ["--tabs-height" as string]: `${height}px` } : undefined}
            onPointerEnter={inline ? () => { holdingRef.current = true; } : () => setRevealed(true)}
            onPointerLeave={inline ? () => { holdingRef.current = false; } : undefined}
            onFocus={inline ? () => { holdingRef.current = true; } : undefined}
            onBlur={inline ? () => { holdingRef.current = false; } : undefined}
        >
            {ordered.map((row, rowIndex) => {
                const back = ordered.length > 1 && rowIndex === 0;
                return (
                    <nav
                        key={back ? "back" : "front"}
                        ref={ordered.length === 1 ? rowRef : undefined}
                        className={`focus-tabs__row${back ? " focus-tabs__row--back" : ""}`}
                        aria-label={back ? "More pages" : "Pages"}
                    >
                        {row.map((tab, index) => renderTab(tab, index, row.length))}
                    </nav>
                );
            })}
            {/* 2026-12-10: put the tabs away. */}
            {inline && (
                <button
                    type="button"
                    className="focus-tabs__close"
                    aria-label="Hide the tabs"
                    title="Hide the tabs on this page"
                    data-no-fit
                    onClick={() => {
                        const answer = savedXAnswer();
                        if (answer === "everywhere") { setPageTabsOff(true); return; }
                        setDismissed(true);
                        setHidden(true);
                        // 2026-12-12 (Shaq): ask once whether they should stay
                        // away on every page, unless "Don't ask again" was ticked.
                        if (answer === "") setAskingX(true);
                    }}
                >
                    ×
                </button>
            )}
            {askingX && createPortal(
                <div className="popup-overlay" onPointerDown={(e) => e.stopPropagation()}>
                    <div className="glass-panel popup-window tabs-x-ask" role="dialog" aria-label="Hide the tabs">
                        <h2>Hide the tabs on every page?</h2>
                        <p>
                            They're hidden on this page now. You can also keep them off everywhere.
                            To bring them back later, go to <b>Settings &gt; Appearance &gt; Page tabs</b>.
                        </p>
                        <label className="tabs-x-ask__check">
                            <input type="checkbox" checked={dontAsk} onChange={(e) => setDontAsk(e.target.checked)} />
                            Don't ask again
                        </label>
                        <div className="popup-actions">
                            <button
                                className="btn-primary"
                                onClick={() => {
                                    if (dontAsk) saveXAnswer("everywhere");
                                    setAskingX(false);
                                    setPageTabsOff(true);
                                }}
                            >
                                Hide on every page
                            </button>
                            <button
                                onClick={() => {
                                    if (dontAsk) saveXAnswer("thisPage");
                                    setAskingX(false);
                                }}
                            >
                                Just this page
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
            {/* The strip that brings the tabs in. */}
            {!inline && <div className="focus-tabs__reveal" aria-hidden="true" />}
        </div>
    );
}

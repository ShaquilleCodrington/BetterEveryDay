// ======================================================
// HoverPreview.tsx              (added 2026-11-30)
// ------------------------------------------------------
// Hover -> Preview -> Interact -> Open, for any link to a
// page. Wrap the link and say how to load the page.
//
// Desktop: resting on the link for a moment opens a small
// card with the real page, drawn by DocumentPreview (the
// same one the export uses) at reduced size. You can move
// into the card and scroll it; Open goes to the page. It
// closes shortly after the pointer leaves both, or on
// Escape.
//
// Touch screens have no hover, so a small preview button
// sits after the link instead. Tapping the link itself
// still opens the page as before.
//
// 2026-12-03: `load` can return several pages (a node used
// by more than one page); arrows in the card step through
// them. `render` previews something that isn't a page (an
// invoice), and `onOpen` replaces going to `path`.
// ======================================================

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
// 2026-12-03: arrows for stepping through several pages.
import { ChevronLeft, ChevronRight, Eye, X } from "lucide-react";

import DocumentPreview from "./DocumentPreview";
// 2026-11-30: styles live with the other CSS files.
import { buildDocPage, type PageSource } from "./documentModel";

const OPEN_DELAY = 400;    // ms resting on the link before it opens
const CLOSE_DELAY = 250;   // ms after leaving before it closes
// 2026-12-09 (Shaq): bigger and closer, so the page can be read: the
// card is wider and the sheet is shown at about twice the old size
// (0.42 -> up to 0.84), scrolling for the rest.
const CARD = { width: 720, height: 560 };
const SHEET_PX = 816;      // a letter-size sheet at full size
const MAX_ZOOM = 0.84;

// Devices whose main pointer can hover (a mouse or trackpad).
const canHover = () =>
    typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;

// 2026-12-03: one thing the card can show: a title and its content.
interface Shown {
    title: string;
    body: ReactNode;
}

export default function HoverPreview({ path, load, render, onOpen, children }: {
    // Where Open goes.
    path?: string;
    // Reads the page when the preview opens. null = nothing to show.
    // 2026-12-03: or several pages, stepped through with arrows.
    load?: () => PageSource | PageSource[] | null;
    // 2026-12-03: for something that isn't a page (e.g. an invoice).
    render?: () => Shown | null;
    // 2026-12-03: what Open does instead of going to `path`.
    onOpen?: () => void;
    children: ReactNode;
}) {
    const navigate = useNavigate();
    const anchor = useRef<HTMLSpanElement>(null);
    const card = useRef<HTMLDivElement>(null);
    const timer = useRef<number | undefined>(undefined);

    // 2026-12-03: what the card shows (one or more), and which one.
    const [shown, setShown] = useState<Shown[] | null>(null);
    const [index, setIndex] = useState(0);
    const source = shown?.[Math.min(index, shown.length - 1)] ?? null;
    const [position, setPosition] = useState(
        { left: 0, top: 0, width: CARD.width, height: CARD.height });
    const hover = canHover();

    const clearTimer = () => window.clearTimeout(timer.current);

    // 2026-12-03: pages become document previews; render is used as is.
    function collect(): Shown[] | null {
        if (render) {
            const item = render();
            return item ? [item] : null;
        }

        const result = load?.() ?? null;
        const pages = result === null ? [] : Array.isArray(result) ? result : [result];

        return pages.length > 0
            ? pages.map(page => ({
                title: page.page.title || "Untitled Page",
                body: <DocumentPreview pages={[buildDocPage(page)]} compact />,
            }))
            : null;
    }

    function open() {
        clearTimer();
        setIndex(0);
        setShown(collect());
    }

    function close() {
        clearTimer();
        setShown(null);
    }

    function openSoon() {
        clearTimer();
        timer.current = window.setTimeout(open, OPEN_DELAY);
    }

    function closeSoon() {
        clearTimer();
        timer.current = window.setTimeout(close, CLOSE_DELAY);
    }

    // Below the link, or above it if there's no room; kept on screen.
    // Smaller on small screens.
    useLayoutEffect(() => {
        const rect = anchor.current?.getBoundingClientRect();
        if (!source || !rect) return;

        const width = Math.min(CARD.width, window.innerWidth - 16);
        const height = Math.min(CARD.height, window.innerHeight - 16);
        const below = rect.bottom + 8;
        const top = below + height <= window.innerHeight - 8
            ? below
            : Math.max(8, rect.top - 8 - height);

        setPosition({
            left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
            top,
            width,
            height,
        });
    }, [source]);

    // Escape or a tap elsewhere closes it.
    useEffect(() => {
        if (!source) return;

        const shut = () => {
            window.clearTimeout(timer.current);
            setShown(null);
        };
        const key = (event: KeyboardEvent) => {
            if (event.key === "Escape") shut();
        };
        const outside = (event: PointerEvent) => {
            const target = event.target as Node;
            if (!card.current?.contains(target) && !anchor.current?.contains(target)) shut();
        };

        document.addEventListener("keydown", key);
        document.addEventListener("pointerdown", outside, true);

        return () => {
            document.removeEventListener("keydown", key);
            document.removeEventListener("pointerdown", outside, true);
        };
    }, [source]);

    // No timer is left running after the link goes away.
    useEffect(() => clearTimer, []);

    return (
        <>
            <span
                ref={anchor}
                className="hover-preview-anchor"
                onPointerEnter={hover ? openSoon : undefined}
                onPointerLeave={hover ? closeSoon : undefined}
            >
                {children}

                {!hover && (
                    <button
                        type="button"
                        className="hover-preview-touch"
                        aria-label="Preview page"
                        title="Preview page"
                        onClick={() => (source ? close() : open())}
                    >
                        <Eye size={14} aria-hidden="true" />
                    </button>
                )}
            </span>

            {source && createPortal(
                <div
                    ref={card}
                    className="hover-preview-card"
                    role="dialog"
                    aria-label={`Preview of ${source.title}`}
                    // Up to this size; a short page gets a shorter card.
                    style={{
                        left: position.left, top: position.top,
                        width: position.width, maxHeight: position.height,
                        // The sheet fills the card's width, up to MAX_ZOOM.
                        ["--preview-zoom" as string]: String(Math.min(MAX_ZOOM, (position.width - 22) / SHEET_PX)),
                    }}
                    onPointerEnter={hover ? clearTimer : undefined}
                    onPointerLeave={hover ? closeSoon : undefined}
                >
                    <div className="hover-preview-bar">
                        <strong>{source.title}</strong>
                        {/* 2026-12-03: step through several pages. */}
                        {shown && shown.length > 1 && (
                            <span className="hover-preview-steps">
                                <button
                                    type="button"
                                    aria-label="Previous page"
                                    disabled={index === 0}
                                    onClick={() => setIndex(index - 1)}
                                >
                                    <ChevronLeft size={14} aria-hidden="true" />
                                </button>
                                <span aria-live="polite">{index + 1} / {shown.length}</span>
                                <button
                                    type="button"
                                    aria-label="Next page"
                                    disabled={index === shown.length - 1}
                                    onClick={() => setIndex(index + 1)}
                                >
                                    <ChevronRight size={14} aria-hidden="true" />
                                </button>
                            </span>
                        )}
                        <button
                            type="button"
                            className="btn-primary"
                            onClick={() => {
                                close();
                                if (onOpen) onOpen();
                                else if (path) navigate(path);
                            }}
                        >
                            Open
                        </button>
                        <button type="button" aria-label="Close preview" onClick={close}>
                            <X size={14} aria-hidden="true" />
                        </button>
                    </div>

                    <div className="hover-preview-body">
                        {source.body}
                    </div>
                </div>,
                document.body,
            )}
        </>
    );
}

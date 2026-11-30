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
// ======================================================

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Eye, X } from "lucide-react";

import DocumentPreview from "./DocumentPreview";
// 2026-11-30: styles live with the other CSS files.
import "../../Css/HoverPreview.css";
import { buildDocPage, type PageSource } from "./documentModel";

const OPEN_DELAY = 400;    // ms resting on the link before it opens
const CLOSE_DELAY = 250;   // ms after leaving before it closes
const CARD = { width: 380, height: 460 };

// Devices whose main pointer can hover (a mouse or trackpad).
const canHover = () =>
    typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;

export default function HoverPreview({ path, load, children }: {
    // Where Open goes.
    path: string;
    // Reads the page when the preview opens. null = nothing to show.
    load: () => PageSource | null;
    children: ReactNode;
}) {
    const navigate = useNavigate();
    const anchor = useRef<HTMLSpanElement>(null);
    const card = useRef<HTMLDivElement>(null);
    const timer = useRef<number | undefined>(undefined);

    const [source, setSource] = useState<PageSource | null>(null);
    const [position, setPosition] = useState(
        { left: 0, top: 0, width: CARD.width, height: CARD.height });
    const hover = canHover();

    const clearTimer = () => window.clearTimeout(timer.current);

    function open() {
        clearTimer();
        setSource(load());
    }

    function close() {
        clearTimer();
        setSource(null);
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
            setSource(null);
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
                    aria-label={`Preview of ${source.page.title || "Untitled Page"}`}
                    // Up to this size; a short page gets a shorter card.
                    style={{
                        left: position.left, top: position.top,
                        width: position.width, maxHeight: position.height,
                    }}
                    onPointerEnter={hover ? clearTimer : undefined}
                    onPointerLeave={hover ? closeSoon : undefined}
                >
                    <div className="hover-preview-bar">
                        <strong>{source.page.title || "Untitled Page"}</strong>
                        <button type="button" className="btn-primary" onClick={() => { close(); navigate(path); }}>
                            Open
                        </button>
                        <button type="button" aria-label="Close preview" onClick={close}>
                            <X size={14} aria-hidden="true" />
                        </button>
                    </div>

                    <div className="hover-preview-body">
                        <DocumentPreview pages={[buildDocPage(source)]} compact />
                    </div>
                </div>,
                document.body,
            )}
        </>
    );
}

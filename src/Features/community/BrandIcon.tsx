// ======================================================
// BrandIcon.tsx                 (added 2026-12-11)
// ------------------------------------------------------
// Small logos for an open group's links (Shaq: "redraw
// the logos"). Drawn here as simple SVG shapes in each
// site's own colours, so there's no icon package to add
// (lucide no longer ships brand logos). Anything that
// isn't a known site gets a globe; email gets an envelope.
// ======================================================

import type { LinkKind } from "../business/openGroups";

export default function BrandIcon({ kind, size = 18 }: { kind: LinkKind; size?: number }) {
    return (
        <svg className="brand-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false">
            {SHAPES[kind]}
        </svg>
    );
}

const SHAPES: Record<LinkKind, React.ReactNode> = {
    // Red rounded screen with a white play triangle.
    youtube: (
        <>
            <rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#FF0000" />
            <path d="M9.6 8.6v6.8l6-3.4z" fill="#fff" />
        </>
    ),
    // Rounded camera square in the purple-orange gradient.
    instagram: (
        <>
            <defs>
                <linearGradient id="bed-ig" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0" stopColor="#FEDA75" />
                    <stop offset="0.35" stopColor="#FA7E1E" />
                    <stop offset="0.6" stopColor="#D62976" />
                    <stop offset="1" stopColor="#4F5BD5" />
                </linearGradient>
            </defs>
            <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#bed-ig)" />
            <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
            <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.8" />
            <circle cx="16.1" cy="7.9" r="1" fill="#fff" />
        </>
    ),
    // Black square with the music note, shadowed cyan and pink.
    tiktok: (
        <>
            <rect x="1" y="1" width="22" height="22" rx="5" fill="#000" stroke="#777" strokeWidth="0.8" />
            <path d="M13.2 5.5v8.6a2.6 2.6 0 1 1-2.2-2.6" fill="none" stroke="#25F4EE" strokeWidth="2" strokeLinecap="round" transform="translate(-0.7 -0.5)" />
            <path d="M13.2 5.5v8.6a2.6 2.6 0 1 1-2.2-2.6" fill="none" stroke="#FE2C55" strokeWidth="2" strokeLinecap="round" transform="translate(0.7 0.5)" />
            <path d="M13.2 5.5v8.6a2.6 2.6 0 1 1-2.2-2.6M13.2 5.5c.3 1.8 1.6 3 3.4 3.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </>
    ),
    // Green speech bubble with a white phone handset.
    whatsapp: (
        <>
            <path d="M12 1.8a10 10 0 0 0-8.7 15l-1.4 5.1 5.3-1.4A10 10 0 1 0 12 1.8z" fill="#25D366" />
            <path d="M12 3.9a8 8 0 0 0-6.8 12.3l-.9 3.2 3.3-.9A8 8 0 1 0 12 3.9z" fill="none" stroke="#fff" strokeWidth="1.4" />
            <path d="M9.3 7.8c.3 0 .5 0 .7.5l.7 1.6c.1.2 0 .4-.1.6l-.5.6c.6 1.2 1.6 2.2 2.9 2.8l.6-.7c.2-.2.4-.2.6-.1l1.6.8c.3.1.4.3.3.6-.2.9-1 1.6-1.9 1.6-2.9-.2-6-3.2-6.2-6.2 0-1 .6-1.8 1.3-2.1z" fill="#fff" />
        </>
    ),
    // Blurple tile with the round game-pad face.
    discord: (
        <>
            <rect x="1" y="1" width="22" height="22" rx="6" fill="#5865F2" />
            <path d="M7 8.2c1.4-.8 2.8-1.2 3.4-1.2l.4.8h2.4l.4-.8c.6 0 2 .4 3.4 1.2 1 2 1.5 4.2 1.3 6.6-1.2.9-2.4 1.4-3.5 1.7l-.8-1.2c.5-.2 1-.4 1.4-.7-2.4 1.1-5.4 1.1-7.8 0 .4.3.9.5 1.4.7l-.8 1.2c-1.1-.3-2.3-.8-3.5-1.7-.2-2.4.3-4.6 1.3-6.6z" fill="#fff" />
            <circle cx="9.6" cy="12.2" r="1.25" fill="#5865F2" />
            <circle cx="14.4" cy="12.2" r="1.25" fill="#5865F2" />
        </>
    ),
    // Blue square, white "in".
    linkedin: (
        <>
            <rect x="1" y="1" width="22" height="22" rx="4" fill="#0A66C2" />
            <rect x="5.3" y="9.5" width="2.8" height="8.5" fill="#fff" />
            <circle cx="6.7" cy="6.6" r="1.6" fill="#fff" />
            <path d="M10.3 9.5h2.7v1.3c.5-.9 1.5-1.5 2.8-1.5 2.1 0 3.1 1.3 3.1 3.8V18h-2.8v-4.5c0-1.2-.4-1.9-1.4-1.9s-1.6.7-1.6 1.9V18h-2.8z" fill="#fff" />
        </>
    ),
    // Black square with the crossed X.
    x: (
        <>
            <rect x="1" y="1" width="22" height="22" rx="5" fill="#000" stroke="#777" strokeWidth="0.8" />
            <path d="M6 6h3.6l8.4 12h-3.6z" fill="#fff" />
            <path d="M17.2 6h-1.7l-4.1 4.7.9 1.2zM6.8 18h1.7l4.2-4.8-.9-1.2z" fill="#fff" />
        </>
    ),
    // Blue circle, white "f".
    facebook: (
        <>
            <circle cx="12" cy="12" r="11" fill="#1877F2" />
            <path d="M13.3 23v-8h2.6l.4-3h-3V10c0-.9.3-1.5 1.6-1.5h1.6V5.8c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9V12H7.8v3h2.6v8z" fill="#fff" />
        </>
    ),
    // Dark circle with the cat silhouette.
    github: (
        <>
            <circle cx="12" cy="12" r="11" fill="#181717" stroke="#777" strokeWidth="0.8" />
            <path d="M8.2 19.6c0-.6 0-1.4 0-2.2-2.6.5-3.1-1.2-3.1-1.2-.4-1.1-1-1.4-1-1.4-.9-.6.1-.6.1-.6.9.1 1.4 1 1.4 1 .8 1.4 2.2 1 2.7.8.1-.6.3-1 .6-1.2-2.1-.2-4.2-1-4.2-4.6 0-1 .4-1.9 1-2.5-.1-.2-.4-1.2.1-2.5 0 0 .8-.3 2.6 1a8.900 8.900 0 0 1 4.7 0c1.8-1.2 2.6-1 2.6-1 .5 1.3.2 2.3.1 2.5.6.7 1 1.5 1 2.5 0 3.6-2.2 4.4-4.2 4.6.3.3.6.9.6 1.7v2.6" fill="#fff" />
        </>
    ),
    // Envelope.
    email: (
        <>
            <rect x="2" y="5" width="20" height="14" rx="2.5" fill="#6C8EBF" />
            <path d="M3 6.5l9 6.5 9-6.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
        </>
    ),
    // A globe for any other site, in the app's blue.
    web: (
        <>
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <ellipse cx="12" cy="12" rx="4.2" ry="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M2.5 9h19M2.5 15h19" stroke="currentColor" strokeWidth="1.6" />
        </>
    ),
};

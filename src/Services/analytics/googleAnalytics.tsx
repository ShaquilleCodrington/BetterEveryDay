// ======================================================
// googleAnalytics.tsx           (added 2026-12-03)
// ------------------------------------------------------
// Sends a Google Analytics page view every time the app's
// route changes.
//
// Why this exists: the Google tag itself is installed once,
// in index.html. But the app uses HashRouter, so every page
// lives after the "#" (…/#/notebook, …/#/journey). Google
// Analytics ignores everything after "#", so on its own it
// would record every screen as the same page and miss the
// in-app navigation entirely.
//
// So index.html turns off the tag's automatic page view
// (send_page_view: false) and this component sends one page
// view per route instead, with the route written as a normal
// path: …/#/notebook is reported as /notebook. One page view
// per screen, never two.
//
// Only the route path is sent. Query strings (?pageId=…) are
// left out, and nothing about the user or their content is
// added.
//
// send_to keeps these page views on the Google tag's ID only.
// Firebase Analytics (Services/firebase/config.ts) shares the
// same gtag, and without send_to it would receive them too.
// ======================================================

import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { titleForPath } from "./features";

// The Google Analytics measurement ID (same as in index.html).
export const GA_MEASUREMENT_ID = "G-1RNMPXMW2Z";

declare global {
    interface Window {
        gtag?: (...args: unknown[]) => void;
    }
}

// Rendered once inside HashRouter (main.tsx). Renders nothing.
export default function GooglePageViews() {
    const location = useLocation();

    useEffect(() => {
        // 2026-12-12: one tab title per feature ("Budget | BetterEveryDay"),
        // so reports show a row per feature instead of one title for all.
        document.title = titleForPath(location.pathname);

        // Missing when the tag is blocked or couldn't load.
        if (typeof window.gtag !== "function") return;

        window.gtag("event", "page_view", {
            send_to: GA_MEASUREMENT_ID,
            // e.g. https://bettereveryday.study/notebook
            page_location: window.location.origin + location.pathname,
            page_title: document.title,
        });
    }, [location.pathname]);

    return null;
}

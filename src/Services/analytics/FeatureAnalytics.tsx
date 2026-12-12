// ======================================================
// FeatureAnalytics.tsx          (added 2026-12-12)
// ------------------------------------------------------
// Rendered once inside HashRouter (main.tsx), next to
// GooglePageViews. Renders nothing.
//
// On every route change it closes the timer for the
// feature you were on (feature_time) and opens one for the
// new feature (feature_opened). Only *active* time counts:
//   - the clock pauses while the tab is hidden, and
//   - pauses after 2 minutes with no key, pointer, scroll
//     or touch input, then resumes on the next input.
// A hidden tab or a closing app sends the time so far.
//
// Does nothing when PostHog is off (no VITE_POSTHOG_KEY).
// See posthog.ts for what is and isn't sent.
// ======================================================

import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { subscribeToAuthState } from "../firebase/auth";
import { getWorkspaceMode } from "../../Data/workspaceMode";
import { captureFeature, identifyUser, initPostHog } from "./posthog";
import { FEATURE_LABELS, featureForPath } from "./features";

const IDLE_MS = 2 * 60 * 1000;
// Shorter visits are noise (passing through a page).
const MIN_SECONDS = 2;

type Visit = {
    feature: string;
    label: string;
    mode: string;
    activeMs: number;
    // When the current active stretch started, or null while paused.
    since: number | null;
};

export default function FeatureAnalytics() {
    const location = useLocation();
    const visit = useRef<Visit | null>(null);
    const lastInput = useRef(0); // set when tracking starts
    const on = useRef(false);

    // Close the current visit's active stretch.
    const pause = (at = Date.now()) => {
        const v = visit.current;
        if (v && v.since !== null) {
            // Never count past the moment input stopped + the idle limit.
            const end = Math.min(at, lastInput.current + IDLE_MS);
            v.activeMs += Math.max(0, end - v.since);
            v.since = null;
        }
    };

    const resume = () => {
        const v = visit.current;
        if (v && v.since === null && document.visibilityState === "visible") {
            v.since = Date.now();
        }
    };

    // Send the time so far and zero it (the visit itself goes on).
    const flush = (leaving: boolean) => {
        const v = visit.current;
        if (!v) return;
        pause();
        const seconds = Math.round(v.activeMs / 1000);
        if (seconds >= MIN_SECONDS) {
            captureFeature("feature_time", { feature: v.feature, label: v.label, mode: v.mode, seconds }, leaving);
        }
        v.activeMs = 0;
    };

    // Start once, and follow sign-in / sign-out.
    useEffect(() => {
        on.current = initPostHog();
        if (!on.current) return;
        const stopAuth = subscribeToAuthState((user) => identifyUser(user?.uid ?? null));

        const onInput = () => {
            lastInput.current = Date.now();
            const v = visit.current;
            if (v && v.since === null) resume();
        };
        const onVisibility = () => {
            if (document.visibilityState === "hidden") {
                flush(true);
            } else {
                lastInput.current = Date.now();
                resume();
            }
        };
        const onPageHide = () => flush(true);
        // Notices idle time even without a route change.
        const idleCheck = window.setInterval(() => {
            if (Date.now() - lastInput.current > IDLE_MS) pause();
        }, 30 * 1000);

        const inputs = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
        inputs.forEach((e) => window.addEventListener(e, onInput, { passive: true, capture: true }));
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", onPageHide);

        return () => {
            stopAuth();
            window.clearInterval(idleCheck);
            inputs.forEach((e) => window.removeEventListener(e, onInput, { capture: true }));
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pagehide", onPageHide);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // One visit per feature. Moving inside the same feature
    // (another notebook page, another business tab of the same
    // name) keeps the same visit.
    useEffect(() => {
        if (!on.current) return;
        const feature = featureForPath(location.pathname);
        if (visit.current && visit.current.feature === feature) return;

        flush(false);
        visit.current = null;
        if (!feature) return;

        const mode = getWorkspaceMode();
        lastInput.current = Date.now();
        const label = FEATURE_LABELS[feature] ?? feature;
        visit.current = { feature, label, mode, activeMs: 0, since: null };
        resume();
        captureFeature("feature_opened", { feature, label, mode });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname]);

    return null;
}

// ======================================================
// posthog.ts                    (added 2026-12-12)
// ------------------------------------------------------
// Feature analytics with PostHog: which features people
// use (Congruence, Task List, Notebook, Business pages…)
// and how long they actively spend in each one.
//
// Events only. No session recordings, no autocapture of
// clicks, no heatmaps, no surveys. We never send titles,
// note text, task content, emails or names: only a feature
// name, the workspace mode, a duration, and the Firebase
// uid of a signed-in user so "who uses what" can be counted.
//
// Turned off when VITE_POSTHOG_KEY is not set, so local dev
// and forks of the open-source code send nothing.
//
// Two events:
//   feature_opened  { feature, mode }        a feature page was opened
//   feature_time    { feature, mode, seconds } active time spent there,
//                   sent when leaving the page, hiding the tab or
//                   closing the app. Idle time (no input for 2 min)
//                   and time in a hidden tab are not counted.
// ======================================================

// Loaded on demand, so visitors only download PostHog when
// a key is set (and never in dev or forks).
import type { PostHog } from "posthog-js";
import { isLiveSite } from "./features";

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST =
    (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ||
    "https://us.i.posthog.com";

let posthog: PostHog | null = null;
let ready = false;
let identifiedUid: string | null = null;
// Calls made while PostHog is still downloading run once it's in.
let waiting: ((ph: PostHog) => void)[] = [];

function withPostHog(fn: (ph: PostHog) => void): void {
    if (!ready) return;
    if (posthog) fn(posthog);
    else waiting.push(fn);
}

// Only the live site counts. Previews, the test site and localhost
// stay out of the numbers, unless you turn testing on in that
// browser: localStorage.setItem("bed:analytics-test", "on")
function shouldSend(): boolean {
    if (isLiveSite()) return true;
    try {
        return localStorage.getItem("bed:analytics-test") === "on";
    } catch {
        return false;
    }
}

export function initPostHog(): boolean {
    if (ready) return true;
    if (!KEY || !shouldSend()) return false;
    ready = true;
    import("posthog-js")
        .then(({ default: ph }) => {
            start(ph);
            posthog = ph;
            waiting.forEach((fn) => fn(ph));
            waiting = [];
        })
        .catch(() => {
            // Blocked or offline: analytics just stays off.
            ready = false;
            waiting = [];
        });
    return true;
}

function start(posthog: PostHog): void {
    posthog.init(KEY!, {
        api_host: HOST,
        // We send our own feature events per HashRouter route.
        capture_pageview: false,
        capture_pageleave: false,
        // Events only: nothing captured automatically.
        autocapture: false,
        rageclick: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_exceptions: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_web_experiments: true,
        // No feature flags in use: skip that request.
        advanced_disable_flags: true,
        // Profiles only for signed-in users (by uid).
        person_profiles: "identified_only",
        persistence: "localStorage",
        respect_dnt: true,
    });
    posthog.register({
        // "live", or the test/preview address when testing is on.
        site: isLiveSite() ? "live" : window.location.hostname,
    });
}


// Signed-in users are counted by Firebase uid only.
export function identifyUser(uid: string | null): void {
    withPostHog((ph) => {
        if (uid) {
            if (ph.get_distinct_id() !== uid) ph.identify(uid);
            identifiedUid = uid;
        } else if (identifiedUid) {
            // Signed out: start a fresh anonymous id on this device.
            ph.reset();
            identifiedUid = null;
        }
    });
}

export function captureFeature(
    event: "feature_opened" | "feature_time",
    props: Record<string, string | number>,
    leaving = false,
): void {
    // sendBeacon still delivers while the tab is closing.
    withPostHog((ph) => ph.capture(event, props, leaving ? { transport: "sendBeacon" } : undefined));
}

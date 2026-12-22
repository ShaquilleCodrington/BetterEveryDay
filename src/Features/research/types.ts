// ======================================================
// research/types.ts
// ------------------------------------------------------
// Definition of the Research object: constants, state,
// preferences, search provider, shortcuts, and component
// props.
//
// Research is an embedded web workspace. The Research
// object owns one iframe, the active destination, and the
// split between the app and the web pane.
//
// Pop-out is reserved as a mode but is not built yet.
// ======================================================

// 2026-12-04: the Timer shortcut's address.
import { getTimerUrl } from "../../Components/Timer/openTimer";
import type { ReactNode } from "react";

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

/** Dedicated localStorage key. Only Research preferences live here. */
export const RESEARCH_STORAGE_KEY = "bettereveryday.research";

/**
 * Page shown under the Research homepage header (search bar + shortcuts).
 * Going "home" returns to this page with the header visible.
 */
export const RESEARCH_HOME_URL = "https://en.wikipedia.org/wiki/Main_Page";

/** Initial split: main BetterEveryDay pane percentage (Research gets the rest). */
// 2026-12-04: 58 (Research opens at 42%); half the screen was
// overwhelming and 30% too small.
export const DEFAULT_SPLIT_PERCENT = 58;

/** Open/close transition. Matches the sidebar's 0.2s ease. */
export const RESEARCH_TRANSITION_MS = 200;

/** At or below this width Research is not a split: one side fills the screen at a time. */
export const RESEARCH_MOBILE_QUERY = "(max-width: 768px)";

/**
 * Iframe sandbox. Deliberately NOT granted: allow-top-navigation (an embedded
 * site must not be able to navigate the whole BetterEveryDay app away).
 * allow-same-origin is required so sites keep their own cookies/storage
 * (without it every site gets an opaque origin and logins break).
 */
export const RESEARCH_IFRAME_SANDBOX = [
  "allow-scripts",
  "allow-same-origin",
  "allow-forms",
  "allow-popups",
  "allow-popups-to-escape-sandbox",
  "allow-modals",
  "allow-downloads",
].join(" ");

/** Permissions delegated to the embedded site (permissions policy). */
export const RESEARCH_IFRAME_ALLOW = "fullscreen; clipboard-write";

/* ------------------------------------------------------------------ */
/* Search provider (the ONE place the search engine is chosen)         */
/* ------------------------------------------------------------------ */

export interface ResearchSearchProvider {
  id: string;
  /** Shown in the search placeholder, e.g. "Search Wikipedia or enter a URL". */
  label: string;
  /** Builds the results URL for a query. It must be embeddable in the iframe. */
  buildUrl: (query: string) => string;
}

/**
 * Wikipedia is the provider for now: the big web engines (DuckDuckGo, Google,
 * Bing) refuse to be framed by other sites. To change engines later, replace
 * this one object; nothing else references a search URL.
 */
export const RESEARCH_SEARCH_PROVIDER: ResearchSearchProvider = {
  id: "wikipedia",
  label: "Wikipedia",
  buildUrl: (query) => "https://en.wikipedia.org/w/index.php?search=" + encodeURIComponent(query),
};

/* ------------------------------------------------------------------ */
/* Object definition                                                   */
/* ------------------------------------------------------------------ */

/** `popout` is reserved for a future phase and is not implemented. */
export type ResearchMode = "closed" | "split" | "popout";

/**
 * "home": the homepage header (search bar + shortcuts) is shown above RESEARCH_HOME_URL.
 * "page": the header is replaced by the compact toolbar and the page fills the pane.
 */
export type ResearchView = "home" | "page";

/**
 * Which side has the screen on mobile. "app" is the left side (BetterEveryDay),
 * "research" is the right side. Both stay mounted; only one is visible.
 * Ignored on desktop, where both sides are always visible.
 */
export type ResearchFocus = "app" | "research";

/** Runtime state of the Research object. */
export interface ResearchState {
  mode: ResearchMode;
  view: ResearchView;
  focus: ResearchFocus;
  /** Single source of truth for the iframe destination. */
  url: string;
  /** Percentage (0-100) of the workspace given to the main pane. Research gets the rest. */
  splitPercent: number;
  /** 2026-12-22 (Shaq): which side the Research pane sits on (desktop). */
  paneSide: ResearchPaneSide;
}

export type ResearchPaneSide = "left" | "right";

/** The only things persisted to localStorage. */
export interface ResearchPreferences {
  splitPercent: number;
  rememberLastUrl: boolean;
  /** Only ever set while rememberLastUrl is true. */
  lastUrl: string | null;
  paneSide: ResearchPaneSide;
}

/* ------------------------------------------------------------------ */
/* Shortcuts                                                           */
/* ------------------------------------------------------------------ */

// 2026-12-03: "archive" (Internet Archive) added.
// 2026-12-04: "github" replaced by "timer".
// 2026-12-22 (Shaq): "app" (a second BetterEveryDay) added, "wolfram" removed
// (WolframAlpha wouldn't load in the pane).
export type ResearchShortcutId = "app" | "web" | "wiki" | "timer" | "desmos" | "khan" | "archive";

export interface ResearchShortcut {
  id: ResearchShortcutId;
  label: string;
  url: string;
  /**
   * true  -> opens inside the Research pane.
   * false -> opens in a new tab (the site refuses to be framed, or has not been tested).
   * Flip a flag to true once the site is confirmed to load in the iframe.
   */
  embeddable: boolean;
}

// 2026-12-03: every shortcut is tried inside the pane first. A site that
// refuses to load there can be popped out with the toolbar's "Open in a
// new tab" button. (Web was DuckDuckGo; it is Google now.)
// 2026-12-22 (Shaq): a second BetterEveryDay in the pane, opened on Home,
// so you can look through your notes beside the page you're on.
export function getAppUrl(): string {
  return window.location.href.split("#")[0] + "#/dashboard";
}

export const RESEARCH_SHORTCUTS: readonly ResearchShortcut[] = [
  // 2026-12-22 (Shaq): BetterEveryDay first; everything else moves right.
  // 2026-12-22 (Shaq): Wiki first (where Research starts), BetterEveryDay
  // right behind it.
  { id: "wiki", label: "Wiki", url: RESEARCH_HOME_URL, embeddable: true },
  { id: "app", label: "BetterEveryDay", url: getAppUrl(), embeddable: true },
  // 2026-12-04: the app's own timer, in the panel (was GitHub).
  { id: "timer", label: "Timer", url: getTimerUrl(), embeddable: true },
  // Desmos publishes embedding for its calculator.
  { id: "desmos", label: "Desmos", url: "https://www.desmos.com/calculator", embeddable: true },
  { id: "khan", label: "Khan Academy", url: "https://www.khanacademy.org", embeddable: true },
  // 2026-12-03: Internet Archive.
  { id: "archive", label: "Internet Archive", url: "https://archive.org", embeddable: true },
  // 2026-12-04: Web moved to last. Google won't load inside the pane, so
  // it shouldn't be the first thing people try.
  { id: "web", label: "Web", url: "https://www.google.com", embeddable: true },
];

/* ------------------------------------------------------------------ */
/* URL / search resolution                                             */
/* ------------------------------------------------------------------ */

export type ResearchResolveResult =
  | { ok: true; kind: "url" | "search"; url: string }
  | { ok: false; reason: "empty" | "unsupported-scheme" | "invalid" };

/* ------------------------------------------------------------------ */
/* Component props                                                     */
/* ------------------------------------------------------------------ */

export interface ResearchWorkspaceProps {
  /** The existing page area (toolbar + page). Always rendered, never remounted. */
  children: ReactNode;
  /** The Research page (pages/ResearchPage). Rendered only while Research is open. */
  pane: ReactNode;
}
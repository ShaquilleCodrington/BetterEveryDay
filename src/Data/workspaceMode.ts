// ======================================================
// workspaceMode.ts              (added 2026-12-08)
// ------------------------------------------------------
// Two modes: Student/Personal, and Business. Same account
// and name in both; only the features differ. The mode
// decides which sidebar items show and how the app looks
// (Business has a black and white gradient, Css/business.css).
//
// Notebooks, task lists, journeys and the rest are in both.
// Business adds the Business hub (budget, invoices, payroll,
// bills, team) on top.
//
// After signing in you pick a side on the chooser screen
// (Components/ModeChooser.tsx), once per visit.
//
// Kept on this device for now. Once accounts can belong
// to a business, the business side will come from the
// account's role (Features/business/roles.ts).
// ======================================================

import { useEffect, useState } from "react";
import type { BusinessData } from "../Features/business/types";
import { hiddenPageIds, hubLabel } from "../Features/business/features";
import type { LucideIcon } from "lucide-react";
import {
    Briefcase, CalendarDays, FileText, ListTodo, Network, NotebookTabs,
    PanelsTopLeft, PiggyBank, Receipt, Globe, MessagesSquare, Road, Signpost, Sticker, Users, Wallet,
} from "lucide-react";

export type WorkspaceMode = "personal" | "business";

export const WORKSPACE_MODES: { id: WorkspaceMode; label: string; short: string }[] = [
    { id: "personal", label: "Student / Personal", short: "Personal" },
    // 2026-12-19 (Shaq): the second mode is called Teams. A team can be a
    // business (with the money pages). The stored id stays "business".
    { id: "business", label: "Teams", short: "Teams" },
];

const STORAGE_KEY = "bettereveryday:workspaceMode";
const CHANGE_EVENT = "bettereveryday:workspaceModeChange";
// Set once a side is picked on the chooser; cleared when the app closes.
const CHOSEN_KEY = "bettereveryday:workspaceModeChosen";

function isWorkspaceMode(value: unknown): value is WorkspaceMode {
    return value === "personal" || value === "business";
}

export function getWorkspaceMode(): WorkspaceMode {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return isWorkspaceMode(stored) ? stored : "personal";
    } catch {
        return "personal";
    }
}

// The mode is put on <html data-mode="..."> so CSS can restyle
// the whole app from one place.
export function applyWorkspaceMode(mode: WorkspaceMode): void {
    document.documentElement.dataset.mode = mode;
}

// For a moment after a change, colours ease across instead of jumping
// (Css/business.css, .mode-switching).
function easeLookChange(): void {
    const root = document.documentElement;
    root.classList.add("mode-switching");
    window.setTimeout(() => root.classList.remove("mode-switching"), 600);
}

export function setWorkspaceMode(mode: WorkspaceMode): void {
    easeLookChange();
    try {
        localStorage.setItem(STORAGE_KEY, mode);
    } catch {
        // Storage unavailable: the mode still applies for this visit.
    }
    applyWorkspaceMode(mode);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: mode }));
}

export function hasChosenModeThisVisit(): boolean {
    try {
        return sessionStorage.getItem(CHOSEN_KEY) === "true";
    } catch {
        return true;
    }
}

export function chooseWorkspaceMode(mode: WorkspaceMode): void {
    try {
        sessionStorage.setItem(CHOSEN_KEY, "true");
    } catch {
        // No session storage: the chooser just won't come back this visit.
    }
    setWorkspaceMode(mode);
}

export function useWorkspaceMode() {
    const [mode, setMode] = useState<WorkspaceMode>(getWorkspaceMode);

    useEffect(() => {
        applyWorkspaceMode(mode);
    }, [mode]);

    useEffect(() => {
        const onChange = () => setMode(getWorkspaceMode());
        window.addEventListener(CHANGE_EVENT, onChange);
        // Another window (Electron, a second tab) changed it.
        window.addEventListener("storage", onChange);
        return () => {
            window.removeEventListener(CHANGE_EVENT, onChange);
            window.removeEventListener("storage", onChange);
        };
    }, []);

    return [mode, setWorkspaceMode] as const;
}

// ── Pages for each mode ─────────────────────────────────────────────────
// One list for the Sidebar and the folder tabs (FocusTabs), so both always
// show the same pages in the same order. Research opens the side panel
// instead of a page, so it has no path.
//
// Business swaps Dashboard and Task List for its own pages and drops
// Research. Community, Help and Settings sit at the bottom of the Sidebar
// in both modes.
export interface ModePage {
    id: string;
    label: string;
    icon: LucideIcon;
    path?: string;
    // 2026-12-09: false = in the Sidebar but not in the folder tabs.
    tab?: boolean;
}

const PERSONAL_PAGES: ModePage[] = [
    { id: "dashboard", label: "Dashboard", icon: Signpost, path: "/dashboard" },
    { id: "task", label: "Task List", icon: ListTodo, path: "/task" },
    { id: "calendar", label: "Calendar", icon: CalendarDays, path: "/calendar" },
    { id: "congruence", label: "Congruence", icon: Sticker, path: "/congruence" },
    { id: "notebook", label: "Notebook", icon: NotebookTabs, path: "/notebook" },
    { id: "journey", label: "Journey", icon: Road, path: "/journey" },
    { id: "nodes", label: "My Nodes", icon: Network, path: "/nodes" },
    { id: "research", label: "Research", icon: PanelsTopLeft },
    // 2026-12-19 (Shaq): Teams is its own mode now, so your teams and
    // invites are on Team in Teams mode, not in the Personal sidebar.
];

// 2026-12-21 (Shaq), a building rule: pages that Teams shares with Personal
// keep their Personal order and come first, so they sit where you already
// expect them. A Personal page that isn't in Teams (Task List, Congruence,
// Research) is skipped and the next one moves up. The Hub takes the
// Dashboard's place at the top. Pages only Teams has come after them.
const SHARED_WITH_PERSONAL = new Set(["calendar", "notebook", "journey", "nodes"]);
const TEAMS_ONLY_PAGES: ModePage[] = [
    // 2026-12-20 (Shaq): the page is called Teams.
    { id: "team", label: "Teams", icon: Users, path: "/business/team" },
    // 2026-12-19 (Shaq): Chat, its own page, right after Team.
    { id: "chat", label: "Chat", icon: MessagesSquare, path: "/business/chat" },
    // 2026-12-19 (Shaq): everything the business has made public, on its
    // own page (was the Public page box on the Hub). Shaq named it
    // "Published works".
    { id: "public", label: "Published works", icon: Globe, path: "/business/public" },
    // 2026-12-16 (Shaq, round 18): Shared keeps its own page
    // (/business/shared) but isn't in the sidebar or tabs. You get there
    // with the Expand icon on the Shared block.
    // 2026-12-12 (Shaq, round 9): Bills below Budget; Invoices second to
    // last; Payroll last.
    { id: "budget", label: "Budget", icon: PiggyBank, path: "/business/budget" },
    { id: "bills", label: "Bills", icon: Receipt, path: "/business/bills" },
    { id: "invoice", label: "Invoices", icon: FileText, path: "/invoice" },
    { id: "payroll", label: "Payroll", icon: Wallet, path: "/business/payroll" },
];
const BUSINESS_PAGES: ModePage[] = [
    { id: "business", label: "Business Hub", icon: Briefcase, path: "/business" },
    // 2026-12-09 (Shaq): Congruence is a personal page, so it isn't here.
    // 2026-12-14 (Shaq): Notebook, Journey and My Nodes are in Teams too.
    ...PERSONAL_PAGES.filter((page) => SHARED_WITH_PERSONAL.has(page.id)),
    ...TEAMS_ONLY_PAGES,
];

// 2026-12-10: pass the open business so money pages it has switched off
// (a group, usually) drop out, and the hub gets the right name.
export function pagesForMode(mode: WorkspaceMode, business?: BusinessData | null): ModePage[] {
    if (mode !== "business") return PERSONAL_PAGES;
    const hidden = hiddenPageIds(business);
    return BUSINESS_PAGES
        .filter((page) => !hidden.has(page.id))
        .map((page) => (page.id === "business" ? { ...page, label: hubLabel(business) } : page));
}

// The folder tabs: the same pages, minus the Sidebar-only ones.
export function tabsForMode(mode: WorkspaceMode, business?: BusinessData | null): ModePage[] {
    return pagesForMode(mode, business).filter((page) => page.tab !== false);
}

// Where the toolbar's Dashboard button goes.
export function homeForMode(mode: WorkspaceMode): string {
    return mode === "business" ? "/business" : "/dashboard";
}

// ── Light and dark ──────────────────────────────────────────────────────
// 2026-12-08: a light theme for the whole app, in both modes. Business
// dark is black with white text; Business light is the reverse. Set on
// <html data-theme="..."> (tokens in Css/base.css and Css/business.css).
export type Theme = "dark" | "light";

const THEME_KEY = "bettereveryday:theme";
const THEME_EVENT = "bettereveryday:themeChange";

function getTheme(): Theme {
    try {
        return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
    } catch {
        return "dark";
    }
}

function setTheme(theme: Theme): void {
    easeLookChange();
    try {
        localStorage.setItem(THEME_KEY, theme);
    } catch {
        // Storage unavailable: the theme still applies for this visit.
    }
    document.documentElement.dataset.theme = theme;
    window.dispatchEvent(new Event(THEME_EVENT));
}

export function useTheme() {
    const [theme, setThemeState] = useState<Theme>(getTheme);

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
    }, [theme]);

    useEffect(() => {
        const onChange = () => setThemeState(getTheme());
        window.addEventListener(THEME_EVENT, onChange);
        window.addEventListener("storage", onChange);
        return () => {
            window.removeEventListener(THEME_EVENT, onChange);
            window.removeEventListener("storage", onChange);
        };
    }, []);

    return [theme, setTheme] as const;
}

// ======================================================
// features.ts                   (added 2026-12-12)
// ------------------------------------------------------
// One name per feature, shared by every analytics tool:
//   featureForPath("/business/budget") -> "business_budget"
//   FEATURE_LABELS.business_budget     -> "Budget"
// The label is also the browser tab title ("Budget |
// BetterEveryDay"), so Google Analytics shows one row per
// feature instead of every page as "Better Every Day".
// ======================================================

export function isLiveSite(): boolean {
    return /^(www\.)?bettereveryday\.study$/.test(window.location.hostname);
}

// ── Route → feature name ────────────────────────────────
// One stable name per feature, so a renamed route or a
// node id never splits the numbers. Unknown routes return
// null and are not counted.
export function featureForPath(pathname: string): string | null {
    const parts = pathname.toLowerCase().split("/").filter(Boolean);
    const [first, second] = parts;
    switch (first) {
        case undefined: return "website";
        case "dashboard": return "dashboard";
        case "task": return "task_list";
        case "calendar": return "calendar";
        case "notebook": return "notebook";
        case "journey":
        case "journeypreview": return "journey";
        case "nodes": return "nodes";
        // Focus, Planning and Recharge are the three Congruence states.
        case "congruence": return "congruence";
        case "focus": return "congruence_focus";
        case "planning": return "congruence_planning";
        case "recharge": return "congruence_recharge";
        case "timer": return "timer";
        case "teams":
        case "join": return "teams";
        case "invoice": return "business_invoices";
        case "business": return second ? `business_${second}` : "business_hub";
        case "community":
            // 2026-12-16: Open groups are Community's first page now.
            if (!second || second === "groups") return "community_groups";
            if (second === "bettereveryday") return "community_tour";
            if (second === "feedback") return "community_feedback";
            if (second === "nodes") return "community_nodes";
            return "community";
        case "settings": return "settings";
        case "profile": return "profile";
        // 2026-12-16: the guide moved to Help; same name as before.
        case "help": return second === "guide" ? "community_tour" : "help";
        default: return null;
    }
}

export const FEATURE_LABELS: Record<string, string> = {
    website: "Home",
    dashboard: "Dashboard",
    task_list: "Task List",
    calendar: "Calendar",
    notebook: "Notebook",
    journey: "Journey",
    nodes: "My Nodes",
    congruence: "Congruence",
    congruence_focus: "Focus",
    congruence_planning: "Planning",
    congruence_recharge: "Recharge",
    timer: "Timer",
    teams: "Teams",
    business_hub: "Business Hub",
    business_team: "Team",
    business_payroll: "Payroll",
    business_bills: "Bills",
    business_budget: "Budget",
    business_invoices: "Invoices",
    community: "Community",
    community_groups: "Open Groups",
    community_tour: "BetterEveryDay Tour",
    community_feedback: "Feedback Board",
    community_nodes: "Knowledge Nodes",
    settings: "Settings",
    profile: "Profile",
    help: "Help",
};

// "Budget | BetterEveryDay"; the home page keeps the full name.
export function titleForPath(pathname: string): string {
    const feature = featureForPath(pathname);
    const label = feature && feature !== "website" ? FEATURE_LABELS[feature] ?? FEATURE_LABELS[feature.split("_")[0]] : null;
    return label ? `${label} | BetterEveryDay` : "BetterEveryDay: task manager and team hub in one free app";
}

// ======================================================
// moods.ts                       (added 2026-12-22)
// ------------------------------------------------------
// 2026-12-22 (Shaq): Congruence moods are no longer only Focused,
// Planning and Recharge. There is a Teams mood for all your team and
// business tasks, you can add your own moods, and you pick the look
// (visuals) each mood gives the app. Any task can go in any mood.
//
// Kept on this device (localStorage). The look of each mood is also
// written to "mood-visuals" so public/starfield.js can read it.
// ======================================================

export interface Mood {
    name: string;
    description: string;
    visual: VisualKey;
    builtIn?: boolean;
}

// The looks a mood can give the app. Each one is a starfield theme
// (public/starfield.js MOOD_THEMES); "Teams" also turns the app into the
// black Teams look in dark mode.
export const VISUALS = {
    Focused: { label: "Night blue", swatch: "#3c6cd8" },
    Planning: { label: "Warm amber", swatch: "#d79a32" },
    Recharge: { label: "Calm green", swatch: "#2fbf8f" },
    default: { label: "Purple night", swatch: "#6a3df0" },
    Teams: { label: "Teams black", swatch: "#2b2b2b" },
} as const;
export type VisualKey = keyof typeof VISUALS;

export const TEAMS_MOOD = "Teams";

const BUILT_IN: Mood[] = [
    { name: "Focused", description: "Ready for deep work that moves the needle.", visual: "Focused", builtIn: true },
    { name: "Planning", description: "Organize ideas and prepare for execution.", visual: "Planning", builtIn: true },
    { name: "Recharge", description: "Recover energy through reflection, learning, or light creative work.", visual: "Recharge", builtIn: true },
    { name: TEAMS_MOOD, description: "All your team and business tasks in one place, in the black Teams look.", visual: "Teams", builtIn: true },
];

const KEY = "bettereveryday:moods";
const VISUALS_KEY = "mood-visuals";   // read by public/starfield.js
export const MOODS_CHANGED = "bettereveryday:moodsChanged";

interface Stored { custom: Mood[]; visuals: Record<string, VisualKey> }

function read(): Stored {
    try {
        const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<Stored>;
        return { custom: Array.isArray(raw.custom) ? raw.custom : [], visuals: raw.visuals ?? {} };
    } catch {
        return { custom: [], visuals: {} };
    }
}

function write(next: Stored): void {
    localStorage.setItem(KEY, JSON.stringify(next));
    const map: Record<string, VisualKey> = {};
    for (const m of allMoods(next)) map[m.name] = m.visual;
    localStorage.setItem(VISUALS_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(MOODS_CHANGED));
    // The starfield picks up a new look for the mood you're in.
    window.dispatchEvent(new CustomEvent("mood-change"));
}

export function allMoods(stored: Stored = read()): Mood[] {
    const builtIn = BUILT_IN.map((m) => ({ ...m, visual: stored.visuals[m.name] ?? m.visual }));
    return [...builtIn, ...stored.custom];
}

export const moodNames = (): string[] => allMoods().map((m) => m.name);

export function findMood(name: string): Mood | undefined {
    return allMoods().find((m) => m.name.toLowerCase() === name.toLowerCase());
}

// A new mood of your own. Returns a message when the name can't be used.
export function addMood(name: string, description: string, visual: VisualKey): string | null {
    const clean = name.trim();
    if (!clean) return "Give the mood a name.";
    if (findMood(clean)) return `There's already a mood called "${clean}".`;
    const stored = read();
    write({ ...stored, custom: [...stored.custom, { name: clean, description: description.trim(), visual }] });
    return null;
}

export function setMoodVisual(name: string, visual: VisualKey): void {
    const stored = read();
    if (stored.custom.some((m) => m.name === name)) {
        write({ ...stored, custom: stored.custom.map((m) => (m.name === name ? { ...m, visual } : m)) });
    } else {
        write({ ...stored, visuals: { ...stored.visuals, [name]: visual } });
    }
}

// Removes one of your own moods. Its tasks are moved by the caller.
export function removeMood(name: string): void {
    const stored = read();
    write({ ...stored, custom: stored.custom.filter((m) => m.name !== name) });
}

export function activeMoodName(): string {
    return localStorage.getItem("active-mood") || "Focused";
}

// The black Teams look shows while the mood you're in uses it.
export function activeMoodLook(): VisualKey {
    return findMood(activeMoodName())?.visual ?? "Focused";
}

// Where a mood's tasks are listed. The first three keep their own pages.
export function moodRoute(name: string): string {
    if (name === "Focused") return "/focus";
    if (name === "Planning") return "/planning";
    if (name === "Recharge") return "/recharge";
    return `/congruence/${encodeURIComponent(name)}`;
}

// Write the looks once at start, so the starfield knows them.
try {
    if (!localStorage.getItem(VISUALS_KEY)) {
        const map: Record<string, VisualKey> = {};
        for (const m of allMoods()) map[m.name] = m.visual;
        localStorage.setItem(VISUALS_KEY, JSON.stringify(map));
    }
} catch { /* storage off */ }

// The black Teams look on <html data-mood-look="teams"> (Css/business.css).
function applyMoodLook(): void {
    const root = document.documentElement;
    if (activeMoodLook() === "Teams") root.dataset.moodLook = "teams";
    else delete root.dataset.moodLook;
}
if (typeof window !== "undefined") {
    applyMoodLook();
    window.addEventListener("mood-change", applyMoodLook);
    window.addEventListener(MOODS_CHANGED, applyMoodLook);
}

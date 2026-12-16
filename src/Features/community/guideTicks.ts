// ======================================================
// guideTicks.ts                 (added 2026-12-16)
// ------------------------------------------------------
// Ticks on the BetterEveryDay guide's checklists (Help).
// The guide ships with the app and is never written into
// your own pages or synced, so its ticks live here, on
// this device, by checklist item id.
// ======================================================

import { useCallback, useEffect, useState } from "react";

const KEY = "bettereveryday:guideTicks";
const EVENT = "bettereveryday:guideTicksChange";

function load(): Record<string, boolean> {
    try {
        return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, boolean>;
    } catch {
        return {};
    }
}

export function useGuideTicks() {
    const [ticks, setTicks] = useState(load);
    useEffect(() => {
        const reload = () => setTicks(load());
        window.addEventListener(EVENT, reload);
        return () => window.removeEventListener(EVENT, reload);
    }, []);
    const setTick = useCallback((id: string, checked: boolean) => {
        const next = { ...load(), [id]: checked };
        localStorage.setItem(KEY, JSON.stringify(next));
        window.dispatchEvent(new Event(EVENT));
    }, []);
    return [ticks, setTick] as const;
}

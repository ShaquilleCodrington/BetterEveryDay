// ======================================================
// useStoredFlag.ts              (added 2026-11-30)
// ------------------------------------------------------
// A true/false setting remembered on this device, e.g.
// whether a collapsible section is collapsed.
// ======================================================

import { useState } from "react";

export function useStoredFlag(storageKey: string, initial = false) {
    const [value, setValue] = useState<boolean>(() => {
        try {
            const stored = localStorage.getItem(storageKey);
            return stored === null ? initial : stored === "true";
        } catch {
            return initial;
        }
    });

    function toggle() {
        setValue(current => {
            const next = !current;
            try {
                localStorage.setItem(storageKey, String(next));
            } catch {
                // Storage unavailable: the setting still applies for this visit.
            }
            return next;
        });
    }

    return [value, toggle] as const;
}

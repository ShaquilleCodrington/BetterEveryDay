// ======================================================
// CollapsibleSection.tsx        (added 2026-12-12)
// ------------------------------------------------------
// Shaq: long lists get collapsible dividers instead of one
// huge list. Wraps a section and puts the same divider the
// Journey pages use (CollapsibleDivider) under it. Hidden
// or shown is remembered on this device.
//
//   <CollapsibleSection label="Timer Sound" storageKey="settings.timerSound">
//       ...the panel...
//   </CollapsibleSection>
// ======================================================

import type { ReactNode } from "react";
import CollapsibleDivider from "./CollapsibleDivider";
import { useStoredFlag } from "../Data/useStoredFlag";

export default function CollapsibleSection({ label, storageKey, children }: {
    label: string;
    storageKey: string;
    children: ReactNode;
}) {
    const [collapsed, toggle] = useStoredFlag(`bettereveryday:collapsed:${storageKey}`);

    return (
        <div className="collapsible-section">
            {!collapsed && children}
            <CollapsibleDivider label={label} collapsed={collapsed} onToggle={toggle} />
        </div>
    );
}

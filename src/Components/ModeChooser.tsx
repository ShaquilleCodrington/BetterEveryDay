// ======================================================
// ModeChooser.tsx               (added 2026-12-08)
// ------------------------------------------------------
// The screen after signing in: Student / Personal on the
// left, Business on the right. Hovering a side highlights
// it, and the background slides between the two looks as
// the pointer moves from side to side. Clicking a side
// loads the app in that mode. Same account
// and name either way. Shown once per visit; the Sidebar
// switch changes mode after that.
// ======================================================

import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Briefcase } from "lucide-react";
import { getProfile } from "../Data/profileStorage";
import { chooseWorkspaceMode, getWorkspaceMode } from "../Data/workspaceMode";
import type { WorkspaceMode } from "../Data/workspaceMode";

const SIDES: {
    id: WorkspaceMode;
    title: string;
    blurb: string;
    features: string[];
    icon: typeof BookOpen;
}[] = [
    {
        id: "personal",
        title: "Student / Personal",
        blurb: "Your own work and study.",
        features: ["Tasks and calendar", "Notebooks and journeys", "Research"],
        icon: BookOpen,
    },
    {
        id: "business",
        // 2026-12-19 (Shaq): Teams, which holds businesses too.
        title: "Teams",
        blurb: "Work with your team, or run a business.",
        features: ["Chat and channels", "Meetings on one calendar", "Payroll, bills and budget for a business"],
        icon: Briefcase,
    },
];

export default function ModeChooser({ onChosen }: { onChosen: () => void }) {
    const [name, setName] = useState("");
    const lastMode = getWorkspaceMode();
    const rootRef = useRef<HTMLDivElement>(null);

    // 0 at the left edge (Personal), 1 at the right (Business). Set as a
    // CSS variable so the background follows without re-rendering.
    function followPointer(clientX: number) {
        rootRef.current?.style.setProperty("--chooser-side", String(clientX / window.innerWidth));
    }

    useEffect(() => {
        let cancelled = false;
        getProfile()
            .then((profile) => {
                if (!cancelled) setName(profile.name);
            })
            .catch(() => {
                // No profile yet: the greeting just has no name.
            });
        return () => {
            cancelled = true;
        };
    }, []);

    function choose(mode: WorkspaceMode) {
        chooseWorkspaceMode(mode);
        onChosen();
    }

    return (
        <div
            ref={rootRef}
            className="mode-chooser"
            style={{ ["--chooser-side" as string]: lastMode === "business" ? 1 : 0 }}
            onPointerMove={(event) => followPointer(event.clientX)}
        >
            <span className="mode-chooser__brand">BetterEveryDay</span>
            <h1 className="mode-chooser__greeting">{name ? `Welcome back, ${name}` : "Welcome back"}</h1>
            <p className="mode-chooser__question">Where are you working today?</p>
            <div className="mode-chooser__sides">
                {SIDES.map((side) => {
                    const Icon = side.icon;
                    return (
                        <button
                            key={side.id}
                            type="button"
                            className={`mode-chooser__side mode-chooser__side--${side.id}`}
                            onClick={() => choose(side.id)}
                        >
                            <span className="mode-chooser__icon">
                                <Icon size={22} strokeWidth={1.6} />
                            </span>
                            {lastMode === side.id && (
                                <span className="mode-chooser__last">Last used</span>
                            )}
                            <span className="mode-chooser__title">{side.title}</span>
                            <span className="mode-chooser__blurb">{side.blurb}</span>
                            <ul className="mode-chooser__features">
                                {side.features.map((feature) => <li key={feature}>{feature}</li>)}
                            </ul>
                            <span className="mode-chooser__go">
                                Continue <ArrowRight size={16} />
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className="mode-chooser__hint">Same account in both. Switch any time from the sidebar.</p>
        </div>
    );
}

// ======================================================
// TeamSwitcher.tsx
// ------------------------------------------------------
// 2026-12-20 (Shaq): in Teams, the sidebar shows which team or business
// you're in, right under the Personal | Teams switch. Click it for all
// the teams you're in and pick one: you stay on the same page, now for
// that team. As easy as going between Personal and Teams.
// Clicking anywhere else closes the list (useClickAway).
// 2026-12-20 (Shaq): the same switch sits at the top of every team page
// (Hub, Teams, Chat, Files, Published works, money pages), where = "page".
// ======================================================

import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, Plus } from "lucide-react";
import { useMyTeams, openTeam, refreshMyTeams } from "../Features/business/myTeams";
import { useClickAway } from "./useClickAway";
import { DEFAULT_BUSINESS_COLOR } from "../Features/business/paymentSchedule";

export default function TeamSwitcher({ where = "sidebar" }: { where?: "sidebar" | "page" }) {
    const teams = useMyTeams();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState("");
    const ref = useRef<HTMLDivElement>(null);
    const close = useCallback(() => setOpen(false), []);
    useClickAway(ref, open, close);

    const current = teams.find((t) => t.isOpen) ?? null;

    async function pick(id: string) {
        if (id === current?.id) { setOpen(false); return; }
        setBusy(id);
        try {
            await openTeam(id);
        } finally {
            setBusy("");
            setOpen(false);
        }
    }

    return (
        <div className={`team-switcher team-switcher--${where}`} ref={ref}>
            <button type="button" className="team-switcher__btn" aria-haspopup="true" aria-expanded={open}
                onClick={() => { if (!open) void refreshMyTeams(); setOpen(!open); }} title="Switch team">
                <span className="team-switcher__dot" style={{ background: current?.color ?? DEFAULT_BUSINESS_COLOR }} aria-hidden="true" />
                {where === "page" && <span className="team-switcher__label">Switch team</span>}
                {where === "sidebar" && <span className="team-switcher__name">{current?.name ?? "Pick a team"}</span>}
                <ChevronDown size={14} aria-hidden="true" />
            </button>
            {open && (
                <div className="team-switcher__menu glass-panel" role="menu">
                    {teams.map((t) => (
                        <button key={t.id} type="button" role="menuitem" className="team-switcher__item"
                            disabled={!!busy} onClick={() => void pick(t.id)}>
                            <span className="team-switcher__dot" style={{ background: t.color ?? DEFAULT_BUSINESS_COLOR }} aria-hidden="true" />
                            <span className="team-switcher__name">{busy === t.id ? "Opening…" : t.name}</span>
                            {t.isOpen && <Check size={14} aria-hidden="true" />}
                        </button>
                    ))}
                    <button type="button" role="menuitem" className="team-switcher__item team-switcher__more"
                        onClick={() => { setOpen(false); navigate("/teams"); }}>
                        <Plus size={14} aria-hidden="true" /> <span>Start or join a team</span>
                    </button>
                </div>
            )}
        </div>
    );
}

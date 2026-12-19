// ======================================================
// TeamTalkPanel.tsx
// ------------------------------------------------------
// 2026-12-13 (Shaq): the team's comment space. 2026-12-14: on the Team page,
// first, beside the people. People
// in the open business or group talk to each other here: one space for
// everyone, and one for each small team you're in (the owner sees every
// team's). Same comment block as shared pages (CommentThread.tsx).
// ======================================================

import { useEffect, useState } from "react";
import { MessagesSquare } from "lucide-react";
import type { User } from "firebase/auth";
import type { BusinessData } from "./types";
import { can } from "./roles";
import { readMyTeamIds } from "./sharedItems";
import CommentThread from "./CommentThread";
import ExpandToPage from "../../Components/ExpandToPage";

export function myCommentName(business: BusinessData, user: User): string {
    return business.employees.find((e) => e.uid === user.uid)?.name || user.displayName || user.email?.split("@")[0] || "Someone";
}

export function canModerateComments(business: BusinessData, uid: string): boolean {
    if (business.ownerUid === uid) return true;
    const me = business.employees.find((e) => e.uid === uid);
    return can(business.tiers.find((t) => t.id === me?.tierId) ?? null, "team", "edit");
}

export default function TeamTalkPanel({ business, user }: { business: BusinessData; user: User }) {
    const isOwner = business.ownerUid === user.uid;
    const [teamIds, setTeamIds] = useState<string[]>(() => business.employees.find((e) => e.uid === user.uid)?.teamIds ?? []);
    useEffect(() => {
        let live = true;
        readMyTeamIds(business.id, user.uid).then((ids) => live && setTeamIds(ids)).catch(() => {});
        return () => { live = false; };
    }, [business.id, user.uid]);

    const spaces = [
        { id: "", name: "Everyone", icon: "" },
        ...(business.teams ?? []).filter((t) => isOwner || teamIds.includes(t.id)),
    ];
    const [teamId, setTeamId] = useState("");
    const current = spaces.find((s) => s.id === teamId) ?? spaces[0];

    return (
        <section className="glass-panel business-panel team-talk has-expand">
            {/* 2026-12-19 (Shaq): the whole conversation lives on the Chat page. */}
            <ExpandToPage to="/business/chat" what="Chat" />
            <h2 className="teams-section-title"><MessagesSquare size={16} aria-hidden="true" /> Talk in {business.name || "this space"}</h2>
            <p className="business-muted">
                {current.id === "" ? "Everyone here sees these comments." : `Only people in ${current.name} see these comments.`}
            </p>
            {spaces.length > 1 && (
                <div className="team-talk__tabs" role="tablist" aria-label="Which conversation">
                    {spaces.map((s) => (
                        <button
                            key={s.id || "everyone"}
                            type="button"
                            role="tab"
                            aria-selected={s.id === current.id}
                            className={`team-talk__tab${s.id === current.id ? " team-talk__tab--on" : ""}`}
                            onClick={() => setTeamId(s.id)}
                        >
                            {s.icon ? `${s.icon} ` : ""}{s.name || "Unnamed team"}
                        </button>
                    ))}
                </div>
            )}
            <CommentThread
                businessId={business.id}
                place={{ on: "team", teamId: current.id }}
                myUid={user.uid}
                myName={myCommentName(business, user)}
                canModerate={canModerateComments(business, user.uid)}
                placeholder={current.id === "" ? "Write to everyone…" : `Write to ${current.name}…`}
            />
        </section>
    );
}

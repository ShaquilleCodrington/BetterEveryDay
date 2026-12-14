// ======================================================
// TeamsPage.tsx    (was JoinBusinessPage.tsx, 2026-12-09)
// ------------------------------------------------------
// Everything about the teams you're part of, in one page,
// in both modes:
//   - Your teams: each business you belong to, your tier
//     in it, and a button to open it.
//   - Invites waiting: businesses that invited you (by
//     your email or your username), with Join / Decline.
//     An invite email lands here (#/join and #/teams).
//   - Invites you sent: people your business invited who
//     haven't joined yet (if your tier can see the team).
// Joining puts the business on your own profile, so it's
// the same you in both modes.
// ======================================================

import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import type { User } from "firebase/auth";
import { Briefcase, Mail, Users } from "lucide-react";
import { getProfile, saveProfile } from "../Data/profileStorage";
import { setWorkspaceMode } from "../Data/workspaceMode";
import {
    acceptInvite,
    declineInvite,
    findMyBusinessIds,
    findMyInvites,
    listSentInvites,
    readBusinessCard,
    readMyMembership,
} from "../Features/business/businessCloud";
import type { Invite } from "../Features/business/businessCloud";
import { loadBusiness, loadParkedSolo, openSoloBusiness, syncBusinessOnSignIn } from "../Features/business/businessStorage";
import SharedPanel from "../Features/business/SharedPanel";
import { recoverDaysLeft } from "../Features/business/features";
import TeamTalkPanel from "../Features/business/TeamTalkPanel";
import type { Task } from "../Data/tasks";

interface TeamRow {
    id: string;
    name: string;
    color?: string;
    tierName: string;
    isOwner: boolean;
    isOpen: boolean;
    deletedAt?: string | null; // 2026-12-12: the owner deleted it
}

export default function TeamsPage() {
    const { currentUser, tasks } = useOutletContext<{ currentUser: User | null; tasks: Task[] }>();
    const navigate = useNavigate();
    const [teams, setTeams] = useState<TeamRow[] | null>(null);
    const [invites, setInvites] = useState<Invite[] | null>(null);
    const [sent, setSent] = useState<Invite[]>([]);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        if (!currentUser) return;
        let cancelled = false;
        const uid = currentUser.uid;

        findMyInvites(currentUser.emailVerified ? currentUser.email : null, uid)
            .then((found) => !cancelled && setInvites(found))
            .catch((err) => {
                console.error("[teams] couldn't load invites", err);
                if (!cancelled) setError("Couldn't load your invites. Check your connection and try again.");
            });

        (async () => {
            const ids = await findMyBusinessIds(uid).catch(() => [] as string[]);
            const open = loadBusiness()?.id;
            const rows: TeamRow[] = [];
            const waiting: Invite[] = [];
            for (const id of ids) {
                const [card, member] = await Promise.all([readBusinessCard(id), readMyMembership(id, uid).catch(() => null)]);
                if (!card) continue;
                // 2026-12-12 (round 9): a deleted business is gone for its
                // members; only the owner still sees it, to recover it.
                if (card.deletedAt && card.ownerUid !== uid) continue;
                const local = open === id ? loadBusiness() : null;
                const tierName = local?.tiers.find((t) => t.id === member?.tierId)?.name ?? "";
                rows.push({ id, name: card.name, color: card.color, tierName, isOwner: card.ownerUid === uid, isOpen: open === id, deletedAt: card.deletedAt });
                waiting.push(...(await listSentInvites(id)));
            }
            if (!cancelled) {
                setTeams(rows);
                setSent(waiting);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [currentUser, reload]);

    async function openTeam(id: string) {
        if (!currentUser) return;
        setBusy(true);
        try {
            const profile = await getProfile();
            const member = await readMyMembership(id, currentUser.uid);
            await saveProfile({
                ...profile,
                businesses: [
                    { businessId: id, tierId: member?.tierId ?? "" },
                    ...profile.businesses.filter((b) => b.businessId !== id),
                ],
            });
            await syncBusinessOnSignIn(currentUser.uid);
            setWorkspaceMode("business");
            navigate("/business");
        } finally {
            setBusy(false);
        }
    }

    async function join(invite: Invite) {
        if (!currentUser) return;
        setBusy(true);
        setError("");
        try {
            await acceptInvite(invite, currentUser.uid);
            const profile = await getProfile();
            await saveProfile({
                ...profile,
                // New here with no name yet? Use the one the business gave.
                name: profile.name || invite.name || "",
                businesses: [
                    { businessId: invite.businessId, tierId: invite.tierId },
                    ...profile.businesses.filter((b) => b.businessId !== invite.businessId),
                ],
            });
            await syncBusinessOnSignIn(currentUser.uid);
            setWorkspaceMode("business");
            navigate("/business");
        } catch (err) {
            console.error("[teams] accept failed", err);
            setError("Couldn't join. The invite may have been withdrawn.");
        } finally {
            setBusy(false);
        }
    }

    async function decline(invite: Invite) {
        setBusy(true);
        try {
            await declineInvite(invite);
            setInvites((list) => (list ?? []).filter((i) => i !== invite));
        } finally {
            setBusy(false);
        }
    }

    const waitingCount = invites?.length ?? 0;

    return (
        <div className="business-page teams-page">
            <header className="teams-header">
                <span className="teams-header__icon" aria-hidden="true"><Briefcase size={22} /></span>
                <div className="teams-header__text">
                    <h1>Teams</h1>
                    <p className="business-muted">The businesses you're part of, and the ones that invited you.</p>
                </div>
                {waitingCount > 0 && (
                    <span className="teams-header__badge">{waitingCount} invite{waitingCount === 1 ? "" : "s"} waiting</span>
                )}
            </header>

            {!currentUser && (
                <section className="glass-panel business-panel">
                    <p className="business-muted">
                        Sign in to see your teams. Opening an invite email? Sign in with the address it was sent to.
                    </p>
                </section>
            )}

            {currentUser && (
                <>
                    <section className="glass-panel business-panel">
                        <h2 className="teams-section-title"><Mail size={16} aria-hidden="true" /> Invites waiting</h2>
                        {invites === null && !error && <p className="business-muted">Looking for your invites…</p>}
                        {invites?.length === 0 && (
                            <p className="business-muted">
                                Nothing waiting. A business can invite {currentUser.email ?? "your email"} or your username.
                            </p>
                        )}
                        {invites?.map((invite) => (
                            <div key={`${invite.businessId}:${invite.key}`} className="teams-row">
                                <span className="teams-row__icon" aria-hidden="true"><Briefcase size={18} /></span>
                                <div className="teams-row__text">
                                    <strong>{invite.businessName || "A business"}</strong>
                                    <span className="business-muted">Invited you as {invite.tierName || "a team member"}</span>
                                </div>
                                <div className="teams-row__actions">
                                    <button disabled={busy} onClick={() => void decline(invite)}>Decline</button>
                                    <button className="btn-primary" disabled={busy} onClick={() => void join(invite)}>
                                        Join
                                    </button>
                                </div>
                            </div>
                        ))}
                        {error && <p className="login-form-message login-form-error" role="alert">{error}</p>}
                    </section>

                    <section className="glass-panel business-panel">
                        <h2 className="teams-section-title"><Users size={16} aria-hidden="true" /> Your teams</h2>
                        {teams === null && <p className="business-muted">Loading…</p>}
                        {/* 2026-12-09: your solo business (just you) is listed too. */}
                        {(() => {
                            const current = loadBusiness();
                            const solo = current?.solo ? current : loadParkedSolo();
                            if (!solo) return null;
                            const isOpen = current?.id === solo.id;
                            return (
                                <div className="teams-row">
                                    <span className="teams-row__icon" style={solo.color ? { color: solo.color } : undefined} aria-hidden="true">
                                        <Briefcase size={18} />
                                    </span>
                                    <div className="teams-row__text">
                                        <strong>{solo.name || "My business"}</strong>
                                        <span className="business-muted">Just you{isOpen && " · open now"}</span>
                                    </div>
                                    <div className="teams-row__actions">
                                        <button
                                            className={isOpen ? undefined : "btn-primary"}
                                            disabled={busy}
                                            onClick={() => {
                                                if (isOpen) { navigate("/business"); return; }
                                                void openSoloBusiness().then(() => { setWorkspaceMode("business"); navigate("/business"); });
                                            }}
                                        >
                                            {isOpen ? "Go to it" : "Open"}
                                        </button>
                                    </div>
                                </div>
                            );
                        })()}
                        {teams?.length === 0 && !loadBusiness()?.solo && !loadParkedSolo() && <p className="business-muted">You're not on a team yet.</p>}
                        {teams?.map((team) => (
                            <div key={team.id} className="teams-row">
                                <span
                                    className="teams-row__icon"
                                    style={team.color ? { color: team.color } : undefined}
                                    aria-hidden="true"
                                >
                                    <Briefcase size={18} />
                                </span>
                                <div className="teams-row__text">
                                    <strong>{team.name || "Business"}</strong>
                                    <span className="business-muted">
                                        {team.isOwner ? "Owner" : team.tierName || "Member"}
                                        {team.isOpen && " · open now"}
                                        {team.deletedAt && (recoverDaysLeft(team.deletedAt) ?? 0) > 0 &&
                                            ` · Deleted, ${recoverDaysLeft(team.deletedAt)} days left to recover (open it to recover)`}
                                        {team.deletedAt && recoverDaysLeft(team.deletedAt) === 0 && " · Deleted"}
                                    </span>
                                </div>
                                <div className="teams-row__actions">
                                    <button
                                        className={team.isOpen ? undefined : "btn-primary"}
                                        disabled={busy}
                                        onClick={() => (team.isOpen ? navigate("/business") : void openTeam(team.id))}
                                    >
                                        {team.isOpen ? "Go to it" : "Open"}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </section>

                    {/* 2026-12-12: pages and tasks shared in the open business or group. */}
                    {currentUser && (() => {
                        const open = loadBusiness();
                        // 2026-12-13 (Shaq): the team's comment space sits above what's shared.
                        return open && !open.solo && open.ownerUid ? (
                            <>
                                <TeamTalkPanel business={open} user={currentUser} />
                                <SharedPanel business={open} user={currentUser} tasks={tasks} />
                            </>
                        ) : null;
                    })()}

                    {sent.length > 0 && (
                        <section className="glass-panel business-panel">
                            <h2 className="teams-section-title">Invites you sent</h2>
                            <p className="business-muted">People who haven't joined yet.</p>
                            {sent.map((invite) => (
                                <div key={`${invite.businessId}:${invite.key}`} className="teams-row">
                                    <span className="teams-row__icon" aria-hidden="true"><Mail size={18} /></span>
                                    <div className="teams-row__text">
                                        <strong>{invite.name || invite.email || "Someone"}</strong>
                                        <span className="business-muted">
                                            {invite.tierName || "Team member"} at {invite.businessName}
                                            {invite.email && invite.name ? ` · ${invite.email}` : ""}
                                        </span>
                                    </div>
                                    <div className="teams-row__actions">
                                        <button disabled={busy} onClick={() => void declineInvite(invite).catch(() => undefined).then(() => setReload((n) => n + 1))}>
                                            Withdraw
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </section>
                    )}
                </>
            )}
        </div>
    );
}

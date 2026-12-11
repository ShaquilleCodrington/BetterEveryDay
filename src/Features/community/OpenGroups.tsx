// ======================================================
// OpenGroups.tsx                (added 2026-12-11)
// ------------------------------------------------------
// Community > Open groups (Shaq): a directory of groups
// anyone can find and join, with search. Each group has a
// public page, README-style: logo, name, field, tagline,
// links (an emoji for the site + the name they chose),
// upcoming public meetings and its About page. Hovering a
// card previews its About page. Joining is instant, at
// the group's lowest tier. Open to signed-out visitors;
// joining needs an account.
// The data side is Features/business/openGroups.ts.
// ======================================================

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { auth } from "../../Services/firebase/config";
import { getProfile, saveProfile } from "../../Data/profileStorage";
import { setWorkspaceMode } from "../../Data/workspaceMode";
import { readMyMembership } from "../business/businessCloud";
import { syncBusinessOnSignIn } from "../business/businessStorage";
import { clockTime } from "../business/features";
import { joinOpenGroup, linkKind, listOpenGroups, matchesSearch, readOpenGroup, safeUrl } from "../business/openGroups";
import BrandIcon from "./BrandIcon";
import { AboutView } from "./AboutEditor";
import type { OpenGroupCard } from "../business/openGroups";

export const OPEN_GROUPS_PATH = "/community/groups";

// The logo, or the group's first letter in its colour.
export function GroupLogo({ name, logo, color, size = 48 }: { name: string; logo: string | null; color?: string | null; size?: number }) {
    const style = { width: size, height: size, minWidth: size };
    return logo && logo.startsWith("data:image/")
        ? <img className="open-logo" src={logo} alt="" style={style} />
        : (
            <span className="open-logo open-logo--letter" style={{ ...style, background: color ?? undefined, fontSize: size * 0.45 }} aria-hidden>
                {(name.trim()[0] ?? "?").toUpperCase()}
            </span>
        );
}

export function GroupLinks({ links }: { links: { label: string; url: string }[] }) {
    const shown = links.map((link) => ({ ...link, href: safeUrl(link.url) })).filter((link) => link.href);
    if (shown.length === 0) return null;
    return (
        <ul className="open-links">
            {shown.map((link) => (
                <li key={link.href}>
                    <a href={link.href ?? undefined} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()}>
                        <BrandIcon kind={linkKind(link.href ?? "")} /> {link.label || link.href}
                    </a>
                </li>
            ))}
        </ul>
    );
}

function meetingLine(m: OpenGroupCard["meetings"][number]): string {
    const day = new Date(`${m.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    return `${day}, ${clockTime(m.start)}`;
}

// ── The directory ─────────────────────────────────────────────────────────
function Directory() {
    const [groups, setGroups] = useState<OpenGroupCard[] | null>(null);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const navigate = useNavigate();

    useEffect(() => {
        listOpenGroups().then(setGroups).catch((err) => {
            console.error("[open groups] list failed", err);
            setError("Couldn't load the groups. Check your connection and try again.");
            setGroups([]);
        });
    }, []);

    const shown = useMemo(() => (groups ?? []).filter((g) => matchesSearch(g, search)), [groups, search]);

    return (
        <>
            <h1 style={{ marginTop: 0 }}>Open groups</h1>
            <p className="showcase-intro">
                Groups anyone can join: people looking for work, learning a skill or building something together.
                Hover a group to read its About page. Joining is instant, and you can leave any time.
            </p>
            <input
                className="open-search"
                type="search"
                placeholder="Search groups by name, field or what they do"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search open groups"
            />
            {error && <p className="business-sync--error">{error}</p>}
            {groups === null && <p className="business-muted">Loading groups…</p>}
            {groups && shown.length === 0 && !error && (
                <p className="business-muted">
                    {search ? "No group matches that search." : "No open groups yet. Owners can open theirs from the Business Hub."}
                </p>
            )}
            <ul className="open-grid">
                {shown.map((group) => (
                    <li key={group.id}>
                        <div
                            className="open-card"
                            role="link"
                            tabIndex={0}
                            onClick={() => navigate(`${OPEN_GROUPS_PATH}/${group.id}`)}
                            onKeyDown={(e) => { if (e.key === "Enter") navigate(`${OPEN_GROUPS_PATH}/${group.id}`); }}
                        >
                            <div className="open-card__head">
                                <GroupLogo name={group.name} logo={group.logo} color={group.color} size={64} />
                                <div style={{ minWidth: 0 }}>
                                    <div className="open-card__name">{group.name}</div>
                                    {group.field && <span className="open-chip">{group.field}</span>}
                                </div>
                            </div>
                            {group.tagline && <p className="open-card__tagline">{group.tagline}</p>}
                            <p className="open-card__meta">
                                👥 {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
                                {group.meetings[0] && <> · 📅 Next: {meetingLine(group.meetings[0])}</>}
                            </p>
                            <GroupLinks links={group.links} />
                            {/* Hover or focus: a preview of the group's own About page. */}
                            <div className="open-card__preview" aria-hidden>
                                <AboutView text={group.about} spans={group.aboutSpans} limit={600} />
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
        </>
    );
}

// ── One group's public page ─────────────────────────────────────────────
function GroupPage({ id }: { id: string }) {
    const [group, setGroup] = useState<OpenGroupCard | null | undefined>(undefined);
    const [member, setMember] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const navigate = useNavigate();
    const user = auth.currentUser;
    const outlet = useOutletContext<{ onLogin?: () => void } | undefined>();

    useEffect(() => {
        void readOpenGroup(id).then(setGroup);
        if (user) void readMyMembership(id, user.uid).then((m) => setMember(!!m)).catch(() => setMember(false));
    }, [id, user]);

    async function open() {
        if (!user) return;
        const profile = await getProfile();
        await saveProfile({
            ...profile,
            businesses: [
                { businessId: id, tierId: group?.joinTierId ?? "" },
                ...profile.businesses.filter((b) => b.businessId !== id),
            ],
        });
        await syncBusinessOnSignIn(user.uid);
        setWorkspaceMode("business");
        navigate("/business");
    }

    async function join() {
        if (!user || !group) return;
        setBusy(true);
        setError("");
        try {
            const profile = await getProfile();
            await joinOpenGroup(group, { uid: user.uid, name: profile.name || user.displayName || "", email: user.email ?? "" });
            await open();
        } catch (err) {
            console.error("[open groups] join failed", err);
            setError("Couldn't join this group. It may have closed, or the owner may have removed you.");
        } finally {
            setBusy(false);
        }
    }

    if (group === undefined) return <p className="business-muted">Loading…</p>;
    if (group === null) {
        return (
            <>
                <p>This group isn't open right now.</p>
                <Link to={OPEN_GROUPS_PATH}>← All open groups</Link>
            </>
        );
    }

    return (
        <article className="open-page">
            <Link to={OPEN_GROUPS_PATH} className="showcase-crumb">← All open groups</Link>
            <header className="open-page__head">
                <GroupLogo name={group.name} logo={group.logo} color={group.color} size={120} />
                <div style={{ minWidth: 0 }}>
                    <h1>{group.name}</h1>
                    {group.field && <span className="open-chip">{group.field}</span>}
                    {group.tagline && <p className="open-card__tagline">{group.tagline}</p>}
                    <p className="open-card__meta">👥 {group.memberCount} {group.memberCount === 1 ? "member" : "members"}</p>
                </div>
                <div className="open-page__join">
                    {!user ? (
                        <button type="button" className="btn-primary" onClick={() => outlet?.onLogin?.()}>Sign in to join</button>
                    ) : member ? (
                        <button type="button" className="btn-primary" onClick={() => void open()}>You're in · Open it</button>
                    ) : (
                        <button type="button" className="btn-primary" disabled={busy} onClick={() => void join()}>
                            {busy ? "Joining…" : "Join this group"}
                        </button>
                    )}
                    {!member && user && <span className="business-muted">You join as a member. You can leave any time.</span>}
                </div>
            </header>
            {error && <p className="business-sync--error">{error}</p>}
            <GroupLinks links={group.links} />
            {group.meetings.length > 0 && (
                <section>
                    <h2>Upcoming meetings</h2>
                    <ul className="open-meetings">
                        {group.meetings.map((m, i) => (
                            <li key={i}><b>{m.title}</b> <span className="business-muted">{meetingLine(m)}</span></li>
                        ))}
                    </ul>
                    <p className="business-muted">Where each meeting happens shows on your Calendar once you join.</p>
                </section>
            )}
            <section>
                <h2>About</h2>
                <AboutView text={group.about} spans={group.aboutSpans} />
            </section>
        </article>
    );
}

export default function OpenGroupsSection({ groupId }: { groupId?: string }) {
    return (
        <div style={{ height: "100%", overflowY: "auto", overflowX: "hidden", background: "var(--bg-panel)" }}>
            <main style={{ display: "flex", justifyContent: "center", padding: "clamp(12px, 4vw, 40px)" }}>
                <div className="glass-panel" style={{ width: "95%", maxWidth: "100%", boxSizing: "border-box", padding: "clamp(16px, 4vw, 48px)" }}>
                    {groupId ? <GroupPage id={groupId} /> : <Directory />}
                </div>
            </main>
        </div>
    );
}

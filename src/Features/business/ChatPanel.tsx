// ======================================================
// ChatPanel.tsx
// ------------------------------------------------------
// 2026-12-19 (Shaq): Chat, its own page in Teams (/business/chat),
// based on Discord. The left side is laid out like the notebook browser:
//   Channels     Everyone, your small teams, and every channel you made
//                or were added to. Anyone can make a channel and pick
//                who's in it (channels.ts). Only its people see it.
//   Connections  anyone you added: from your teams, or looked up by
//                username or email. For each, the ways to reach them
//                (Email, Phone, Instagram...), saved in your account so
//                they follow you to every device (contacts.ts).
//                Hover a name for more about them and the last message.
// The right side is the conversation, written like a notebook page:
// every message is a block, starting as a comment (CommentThread.tsx).
// A chat with one person is a "direct" comment only the two of you can
// read (firestore.rules).
// 2026-12-20 (Shaq): Chat holds EVERYTHING you're part of. Connections
// list everyone from every team and business you're in, plus anyone you
// added, without adding them by hand. The button at the top cycles what
// the list shows: Everything, Direct messages, then each team by name.
// You talk in any of your teams from here, without switching to it.
// ======================================================

import { useEffect, useMemo, useState } from "react";
import { useMyTeams, type MyTeam } from "./myTeams";
import { Hash, MessagesSquare, Plus, UserRound, X } from "lucide-react";
import type { User } from "firebase/auth";
import type { BusinessData, SmallTeam } from "./types";
import { readMyTeamIds } from "./sharedItems";
import CommentThread from "./CommentThread";
import { canModerateComments, myCommentName } from "./TeamTalkPanel";
import { dmKey, watchComments, type CommentPlace, type TeamComment } from "./teamComments";
import { channelKey, makeChannel, watchMyChannels, type Channel } from "./channels";
import { saveContact, watchContacts, type Contact, type ContactDetail } from "./contacts";
import { findPerson } from "../../Data/personStorage";
import SearchBox, { matchesText } from "../../Components/SearchBox";

type Pick = { kind: "team"; biz: string; id: string } | { kind: "channel"; biz: string; id: string } | { kind: "person"; uid: string };

// Someone you can talk to: from any of your teams, or added by you.
interface Person {
    uid: string;
    name: string;
    username: string;
    email: string;
    teams: { biz: string; bizName: string; tierName: string }[];
    contact: Contact | null;
}

const VIEW_KEY = "bettereveryday:chatView";

// The last message in a chat, for the hover card.
function useLastMessage(businessId: string, place: CommentPlace | null) {
    const [last, setLast] = useState<TeamComment | null>(null);
    useEffect(() => {
        if (!place) return;
        return watchComments(businessId, place, (list) => setLast(list[list.length - 1] ?? null));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [businessId, place?.teamId]);
    return last;
}

function PersonCard({ businessId, place, name, username, tierName, details }: {
    businessId: string; place: CommentPlace | null; name: string; username: string; tierName: string; details: ContactDetail[];
}) {
    const last = useLastMessage(businessId, place);
    return (
        <div className="chat-person__card glass-panel" role="tooltip">
            <strong>{name}</strong>
            {username && <span className="business-muted">@{username}</span>}
            {tierName && <span className="business-muted">{tierName}</span>}
            {details.filter((d) => d.label || d.value).map((d, i) => <span key={i}><b>{d.label}:</b> {d.value}</span>)}
            <span className="chat-person__last">
                {!place ? "Not in this team yet." : last ? `${last.authorName}: ${last.text.slice(0, 90)}` : "No messages yet."}
            </span>
        </div>
    );
}

export default function ChatPanel({ business, user }: {
    business: BusinessData;
    user: User;
}) {
    // Every team you're in (the open one is the live copy).
    const myTeams = useMyTeams();
    const spaces: MyTeam[] = myTeams.length ? myTeams : [{ id: business.id, name: business.name, color: business.color, isOpen: true, business, tier: null, meetings: [] }];
    const spaceOf = (biz: string) => spaces.find((t) => t.id === biz) ?? null;
    const spaceKey = spaces.map((t) => t.id).join(",");

    // Your small teams in each (read from the cloud: a tier that can't see
    // the member list still knows its own).
    const [teamIdsBy, setTeamIdsBy] = useState<Record<string, string[]>>({});
    useEffect(() => {
        let live = true;
        for (const t of spaces) {
            readMyTeamIds(t.id, user.uid)
                .then((ids) => live && setTeamIdsBy((all) => ({ ...all, [t.id]: ids })))
                .catch(() => {});
        }
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [spaceKey, user.uid]);
    const roomsIn = (t: MyTeam): SmallTeam[] => {
        const isOwner = t.business.ownerUid === user.uid;
        const mine = teamIdsBy[t.id] ?? t.business.employees.find((e) => e.uid === user.uid)?.teamIds ?? [];
        return [
            { id: "", name: "Everyone", icon: "" },
            ...(t.business.teams ?? []).filter((x) => isOwner || mine.includes(x.id)),
        ];
    };

    // Channels in every team.
    const [channelsBy, setChannelsBy] = useState<Record<string, Channel[]>>({});
    useEffect(() => {
        const stops = spaces.map((t) => watchMyChannels(t.id, user.uid, (list) => setChannelsBy((all) => ({ ...all, [t.id]: list }))));
        return () => stops.forEach((stop) => stop());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [spaceKey, user.uid]);

    const [contacts, setContacts] = useState<Contact[]>([]);
    useEffect(() => watchContacts(user.uid, setContacts), [user.uid]);

    // Everyone: the people in all your teams, then the ones you added.
    const people: Person[] = useMemo(() => {
        const byUid = new Map<string, Person>();
        for (const t of spaces) {
            for (const e of t.business.employees) {
                if (!e.uid || e.uid === user.uid) continue;
                const tierName = t.business.tiers.find((x) => x.id === e.tierId)?.name ?? "";
                const found = byUid.get(e.uid) ?? { uid: e.uid, name: e.name || "", username: "", email: e.email || "", teams: [], contact: null };
                if (!found.name) found.name = e.name || "";
                found.teams.push({ biz: t.id, bizName: t.name, tierName });
                byUid.set(e.uid, found);
            }
        }
        for (const c of contacts) {
            const found = byUid.get(c.uid) ?? { uid: c.uid, name: "", username: "", email: "", teams: [], contact: null };
            found.contact = c;
            if (c.name) found.name = c.name;
            if (c.username) found.username = c.username;
            byUid.set(c.uid, found);
        }
        return [...byUid.values()].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [myTeams, contacts, user.uid]);

    // What the list shows: everything, direct messages, or one team.
    const [view, setView] = useState<string>(() => localStorage.getItem(VIEW_KEY) ?? "all");
    const views = ["all", "direct", ...spaces.map((t) => t.id)];
    const shownView = views.includes(view) ? view : "all";
    const viewLabel = shownView === "all" ? "Everything" : shownView === "direct" ? "Direct messages" : spaceOf(shownView)?.name ?? "A team";
    const cycleView = () => {
        const next = views[(views.indexOf(shownView) + 1) % views.length];
        setView(next);
        try { localStorage.setItem(VIEW_KEY, next); } catch { /* storage off */ }
    };
    const teamsShown = shownView === "all" ? spaces : shownView === "direct" ? [] : spaces.filter((t) => t.id === shownView);
    // 2026-12-22 (Shaq): the same search box as the other lists; it narrows
    // channels and people by name.
    const [search, setSearch] = useState("");
    const peopleShown = (shownView === "all" || shownView === "direct" ? people : people.filter((p) => p.teams.some((x) => x.biz === shownView)))
        .filter((p) => matchesText(search, nameOf(p), p.username, ...p.teams.map((x) => x.bizName)));

    const [pick, setPick] = useState<Pick>({ kind: "team", biz: business.id, id: "" });
    const [making, setMaking] = useState<{ biz: string; name: string; members: string[] } | null>(null);
    const [adding, setAdding] = useState(false);
    const [lookup, setLookup] = useState({ text: "", note: "" });
    const [editingDetails, setEditingDetails] = useState(false);
    const [error, setError] = useState("");

    const pickSpace = pick.kind !== "person" ? spaceOf(pick.biz) : null;
    const room = pick.kind === "team" && pickSpace ? roomsIn(pickSpace).find((t) => t.id === pick.id) ?? null : null;
    const channel = pick.kind === "channel" ? (channelsBy[pick.biz] ?? []).find((c) => c.id === pick.id) ?? null : null;
    const person = pick.kind === "person" ? people.find((p) => p.uid === pick.uid) ?? null : null;
    // A direct chat lives in a team you're both in: the open one if you can.
    const dmBiz = person ? (person.teams.find((x) => x.biz === business.id) ?? person.teams[0])?.biz ?? null : null;
    const talkBiz = pick.kind === "person" ? dmBiz : pick.biz;
    const talkSpace = talkBiz ? spaceOf(talkBiz) : null;
    const place: CommentPlace | null = room
        ? { on: "team", teamId: room.id }
        : channel ? { on: "channel", teamId: channelKey(channel.id) }
        : person && dmBiz ? { on: "direct", teamId: dmKey(user.uid, person.uid) }
        : null;
    const myName = myCommentName(talkSpace?.business ?? business, user);

    // Who you can put in a new channel: that team's people, then your others.
    const makingSpace = making ? spaceOf(making.biz) : null;
    const pickable = making ? [
        ...people.filter((p) => p.teams.some((x) => x.biz === making.biz)),
        ...people.filter((p) => !p.teams.some((x) => x.biz === making.biz)),
    ].map((p) => {
        const there = p.teams.find((x) => x.biz === making.biz);
        return { uid: p.uid, label: `${nameOf(p)}${there?.tierName ? ` · ${there.tierName}` : ""}` };
    }) : [];

    async function finishChannel() {
        if (!making?.name.trim()) return;
        setError("");
        try {
            const id = await makeChannel(making.biz, user.uid, making.name, making.members);
            setPick({ kind: "channel", biz: making.biz, id });
            setMaking(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't make the channel.");
        }
    }

    async function addContact(c: Contact) {
        setError("");
        try {
            await saveContact(user.uid, c);
            setAdding(false);
            setLookup({ text: "", note: "" });
            setPick({ kind: "person", uid: c.uid });
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't add them.");
        }
    }

    async function lookUp() {
        const found = await findPerson(lookup.text).catch(() => null);
        if (!found) { setLookup({ ...lookup, note: "No one on BetterEveryDay has that username or email." }); return; }
        if (found.uid === user.uid) { setLookup({ ...lookup, note: "That's you." }); return; }
        await addContact({ uid: found.uid, name: found.name, username: found.username, details: [] });
    }

    const details = person?.contact?.details ?? (person?.email ? [{ label: "Email", value: person.email }] : []);
    const setDetails = (next: ContactDetail[]) => {
        if (!person) return;
        // Shown right away; saved to your account (they become a contact).
        const saved: Contact = { uid: person.uid, name: person.name, username: person.username, details: next };
        setContacts((list) => [...list.filter((c) => c.uid !== person.uid), saved]);
        saveContact(user.uid, saved).catch(() => {});
    };

    const title = room ? room.name : channel ? channel.name : person ? nameOf(person) : "";
    const where = (biz: string) => (spaces.length > 1 ? spaceOf(biz)?.name ?? "" : "");

    return (
        <div className="chat-page">
            <aside className="chat-list glass-panel" aria-label="Your chats">
                {(
                    <button type="button" className="chat-view" onClick={cycleView}
                        title="Show everything, your direct messages, or one team">
                        <span className="chat-view__what">Showing</span>
                        <span className="chat-view__name">{viewLabel}</span>
                    </button>
                )}
                <SearchBox value={search} onChange={setSearch} placeholder="Search chats" label="Search channels and people" className="chat-search" />

                {teamsShown.map((t) => (
                    <div key={t.id} className="chat-space">
                        <div className="chat-list__head">
                            <span className="chat-space__name">
                                <span className="team-switcher__dot" style={{ background: t.color ?? "var(--accent)" }} aria-hidden="true" />
                                {teamsShown.length > 1 || shownView !== "all" ? t.name : "Channels"}
                            </span>
                            <button type="button" className="chat-list__add" title={`New channel in ${t.name}`} aria-label={`New channel in ${t.name}`}
                                onClick={() => setMaking({ biz: t.id, name: "", members: [] })}><Plus size={14} aria-hidden="true" /></button>
                        </div>
                        {making && making.biz === t.id && (
                            <div className="chat-make">
                                <input autoFocus value={making.name} placeholder="Channel name, e.g. Trainees" aria-label="Channel name"
                                    onChange={(e) => setMaking({ ...making, name: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === "Enter") void finishChannel(); if (e.key === "Escape") setMaking(null); }} />
                                <span className="business-muted">Who's in it (you are):</span>
                                {pickable.map((who) => (
                                    <label key={who.uid} className="chat-make__who">
                                        <input type="checkbox" checked={making.members.includes(who.uid)}
                                            onChange={(ev) => setMaking({ ...making, members: ev.target.checked ? [...making.members, who.uid] : making.members.filter((x) => x !== who.uid) })} />
                                        {who.label}
                                    </label>
                                ))}
                                {pickable.length === 0 && <span className="business-muted">No one else is in {makingSpace?.name || "this team"} yet.</span>}
                                <div className="chat-make__actions">
                                    <button className="btn-primary" disabled={!making.name.trim()} onClick={() => void finishChannel()}>Make channel</button>
                                    <button onClick={() => setMaking(null)}>Cancel</button>
                                </div>
                            </div>
                        )}
                        {roomsIn(t).filter((r) => matchesText(search, r.name, t.name)).map((r) => (
                            <button key={r.id || "everyone"} type="button"
                                className={`chat-list__item${pick.kind === "team" && pick.biz === t.id && pick.id === r.id ? " chat-list__item--on" : ""}`}
                                onClick={() => setPick({ kind: "team", biz: t.id, id: r.id })}>
                                {r.icon ? <span aria-hidden="true">{r.icon}</span> : <Hash size={14} aria-hidden="true" />}
                                <span>{r.name || "Unnamed team"}</span>
                            </button>
                        ))}
                        {(channelsBy[t.id] ?? []).filter((c) => matchesText(search, c.name, t.name)).map((c) => (
                            <button key={c.id} type="button"
                                className={`chat-list__item${pick.kind === "channel" && pick.biz === t.id && pick.id === c.id ? " chat-list__item--on" : ""}`}
                                onClick={() => setPick({ kind: "channel", biz: t.id, id: c.id })}>
                                <Hash size={14} aria-hidden="true" />
                                <span>{c.name}</span>
                            </button>
                        ))}
                    </div>
                ))}

                <div className="chat-list__head">
                    <span>{shownView === "direct" ? "Direct messages" : "Connections"}</span>
                    <button type="button" className="chat-list__add" title="Add someone by username or email" aria-label="Add someone by username or email"
                        onClick={() => setAdding(!adding)}><Plus size={14} aria-hidden="true" /></button>
                </div>
                {adding && (
                    <div className="chat-make">
                        <input autoFocus value={lookup.text} placeholder="@username or email" aria-label="Find someone by username or email"
                            onChange={(e) => setLookup({ text: e.target.value, note: "" })}
                            onKeyDown={(e) => { if (e.key === "Enter") void lookUp(); if (e.key === "Escape") setAdding(false); }} />
                        {lookup.note && <span className="business-muted">{lookup.note}</span>}
                        <span className="business-muted">Everyone in your teams is already here. Add anyone else by their username or email.</span>
                    </div>
                )}
                {peopleShown.length === 0 && !adding && search.trim() !== "" && (
                    <p className="business-muted chat-list__empty">No one matches that search.</p>
                )}
                {peopleShown.length === 0 && !adding && search.trim() === "" && (
                    <p className="business-muted chat-list__empty">Everyone in your teams shows up here, and anyone you add with +.</p>
                )}
                {peopleShown.map((p) => {
                    const firstTeam = p.teams.find((x) => x.biz === business.id) ?? p.teams[0];
                    return (
                        <div key={p.uid} className="chat-person">
                            <button type="button"
                                className={`chat-list__item${pick.kind === "person" && pick.uid === p.uid ? " chat-list__item--on" : ""}`}
                                onClick={() => setPick({ kind: "person", uid: p.uid })}>
                                <UserRound size={14} aria-hidden="true" />
                                <span>{nameOf(p)}</span>
                                {spaces.length > 1 && p.teams.length > 0 && (
                                    <span className="chat-person__from">{p.teams.map((x) => x.bizName).join(", ")}</span>
                                )}
                            </button>
                            <PersonCard businessId={firstTeam?.biz ?? business.id} place={firstTeam ? { on: "direct", teamId: dmKey(user.uid, p.uid) } : null}
                                name={nameOf(p)} username={p.username} tierName={firstTeam ? [firstTeam.tierName, where(firstTeam.biz)].filter(Boolean).join(" · ") : ""}
                                details={p.contact?.details ?? (p.email ? [{ label: "Email", value: p.email }] : [])} />
                        </div>
                    );
                })}
                {error && <p className="business-error" role="alert">{error}</p>}
            </aside>

            <section className="chat-talk glass-panel business-panel">
                <header className="chat-talk__head">
                    <h2>{person ? <MessagesSquare size={16} aria-hidden="true" /> : <Hash size={16} aria-hidden="true" />} {title}</h2>
                    <span className="business-muted">
                        {room ? (room.id === "" ? `Everyone in ${pickSpace?.name || "this team"}` : `Everyone in this small team · ${pickSpace?.name ?? ""}`)
                            : channel ? `${channel.members.length} in this channel${where(pick.kind === "channel" ? pick.biz : "") ? ` · ${where(pick.kind === "channel" ? pick.biz : "")}` : ""}`
                            : person ? `Just you and ${nameOf(person)}` : ""}
                    </span>
                    {person && (
                        <button type="button" className="chat-talk__about" onClick={() => setEditingDetails(!editingDetails)}>
                            {editingDetails ? "Done" : "Ways to reach them"}
                        </button>
                    )}
                </header>
                {person && editingDetails && (
                    <div className="chat-details">
                        <p className="business-muted">Email, phone, Instagram, anything they gave you: a label and a value per row. Only you see this, on all your devices.</p>
                        {details.map((d, i) => (
                            <div key={i} className="chat-details__row">
                                <input value={d.label} placeholder="Label, e.g. Phone" aria-label="Label"
                                    onChange={(e) => setDetails(details.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                                <input value={d.value} placeholder="Value" aria-label="Value"
                                    onChange={(e) => setDetails(details.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                                <button type="button" aria-label="Remove this row" onClick={() => setDetails(details.filter((_, j) => j !== i))}><X size={14} aria-hidden="true" /></button>
                            </div>
                        ))}
                        <button type="button" onClick={() => setDetails([...details, { label: "", value: "" }])}>+ Add a row</button>
                    </div>
                )}
                {place && talkBiz && talkSpace ? (
                    <CommentThread
                        key={talkBiz + place.on + place.teamId}
                        variant="chat"
                        businessId={talkBiz}
                        place={place}
                        myUid={user.uid}
                        myName={myName}
                        canModerate={place.on === "team" && canModerateComments(talkSpace.business, user.uid)}
                        placeholder={`Message ${title}`}
                    />
                ) : person ? (
                    <p className="business-muted">{nameOf(person)} isn't in any of your teams yet, so there's nowhere to keep your messages. The ways to reach them are saved here.</p>
                ) : null}
            </section>
        </div>
    );
}

function nameOf(p: Person): string {
    return p.name || (p.username ? `@${p.username}` : p.email || "Someone");
}

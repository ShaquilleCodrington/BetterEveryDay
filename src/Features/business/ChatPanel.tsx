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
// ======================================================

import { useEffect, useMemo, useState } from "react";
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

type Pick = { kind: "team"; id: string } | { kind: "channel"; id: string } | { kind: "person"; uid: string };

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
    const isOwner = business.ownerUid === user.uid;
    const me = business.employees.find((e) => e.uid === user.uid);
    const [teamIds, setTeamIds] = useState<string[]>(() => me?.teamIds ?? []);
    useEffect(() => {
        let live = true;
        readMyTeamIds(business.id, user.uid).then((ids) => live && setTeamIds(ids)).catch(() => {});
        return () => { live = false; };
    }, [business.id, user.uid]);

    // Everyone, then your small teams (the owner sees them all).
    const teams: SmallTeam[] = [
        { id: "", name: "Everyone", icon: "" },
        ...(business.teams ?? []).filter((t) => isOwner || teamIds.includes(t.id)),
    ];
    const [channels, setChannels] = useState<Channel[]>([]);
    useEffect(() => watchMyChannels(business.id, user.uid, setChannels), [business.id, user.uid]);
    const [contacts, setContacts] = useState<Contact[]>([]);
    useEffect(() => watchContacts(user.uid, setContacts), [user.uid]);

    const tierName = (tierId: string) => business.tiers.find((t) => t.id === tierId)?.name ?? "";
    const personName = (c: Contact) => c.name || (c.username ? `@${c.username}` : "Someone");
    const others = business.employees.filter((e) => e.uid && e.uid !== user.uid);
    const memberOf = (uid: string) => others.find((e) => e.uid === uid) ?? null;
    const notAdded = others.filter((e) => !contacts.some((c) => c.uid === e.uid));
    // Who you can put in a channel: the members your tier can see, plus
    // your connections (a tier that can't see the member list still can).
    const pickable = [
        ...others.map((e) => ({ uid: e.uid!, label: `${e.name || e.email || "Someone"}${tierName(e.tierId) ? ` · ${tierName(e.tierId)}` : ""}` })),
        ...contacts.filter((c) => !others.some((e) => e.uid === c.uid)).map((c) => ({ uid: c.uid, label: personName(c) })),
    ];

    const [pick, setPick] = useState<Pick>({ kind: "team", id: "" });
    const [making, setMaking] = useState<{ name: string; members: string[] } | null>(null);
    const [adding, setAdding] = useState(false);
    const [lookup, setLookup] = useState({ text: "", note: "" });
    const [editingDetails, setEditingDetails] = useState(false);
    const [error, setError] = useState("");

    const team = pick.kind === "team" ? teams.find((t) => t.id === pick.id) ?? teams[0] : null;
    const channel = pick.kind === "channel" ? channels.find((c) => c.id === pick.id) ?? null : null;
    const contact = pick.kind === "person" ? contacts.find((c) => c.uid === pick.uid) ?? null : null;
    const contactInTeam = contact ? memberOf(contact.uid) : null;
    const place: CommentPlace | null = team
        ? { on: "team", teamId: team.id }
        : channel ? { on: "channel", teamId: channelKey(channel.id) }
        : contact && contactInTeam ? { on: "direct", teamId: dmKey(user.uid, contact.uid) }
        : null;
    const myName = myCommentName(business, user);

    async function finishChannel() {
        if (!making?.name.trim()) return;
        setError("");
        try {
            const id = await makeChannel(business.id, user.uid, making.name, making.members);
            setMaking(null);
            setPick({ kind: "channel", id });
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

    const details = contact?.details ?? [];
    const setDetails = (next: ContactDetail[]) => {
        if (!contact) return;
        // Shown right away; saved to your account.
        setContacts((list) => list.map((c) => (c.uid === contact.uid ? { ...c, details: next } : c)));
        saveContact(user.uid, { ...contact, details: next }).catch(() => {});
    };

    const title = useMemo(() => (team ? team.name : channel ? channel.name : contact ? personName(contact) : ""),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [team?.id, team?.name, channel?.name, contact?.uid, contact?.name]);

    return (
        <div className="chat-page">
            <aside className="chat-list glass-panel" aria-label="Your chats">
                <div className="chat-list__head">
                    <span>Channels</span>
                    <button type="button" className="chat-list__add" title="New channel" aria-label="New channel"
                        onClick={() => setMaking({ name: "", members: [] })}><Plus size={14} aria-hidden="true" /></button>
                </div>
                {making && (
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
                        {pickable.length === 0 && <span className="business-muted">Add people under Connections first, then pick them here.</span>}
                        <div className="chat-make__actions">
                            <button className="btn-primary" disabled={!making.name.trim()} onClick={() => void finishChannel()}>Make channel</button>
                            <button onClick={() => setMaking(null)}>Cancel</button>
                        </div>
                    </div>
                )}
                {teams.map((t) => (
                    <button key={t.id || "everyone"} type="button"
                        className={`chat-list__item${pick.kind === "team" && pick.id === t.id ? " chat-list__item--on" : ""}`}
                        onClick={() => setPick({ kind: "team", id: t.id })}>
                        {t.icon ? <span aria-hidden="true">{t.icon}</span> : <Hash size={14} aria-hidden="true" />}
                        <span>{t.name || "Unnamed team"}</span>
                    </button>
                ))}
                {channels.map((c) => (
                    <button key={c.id} type="button"
                        className={`chat-list__item${pick.kind === "channel" && pick.id === c.id ? " chat-list__item--on" : ""}`}
                        onClick={() => setPick({ kind: "channel", id: c.id })}>
                        <Hash size={14} aria-hidden="true" />
                        <span>{c.name}</span>
                    </button>
                ))}

                <div className="chat-list__head">
                    <span>Connections</span>
                    <button type="button" className="chat-list__add" title="Add a connection" aria-label="Add a connection"
                        onClick={() => setAdding(!adding)}><Plus size={14} aria-hidden="true" /></button>
                </div>
                {adding && (
                    <div className="chat-make">
                        <input autoFocus value={lookup.text} placeholder="@username or email" aria-label="Find someone by username or email"
                            onChange={(e) => setLookup({ text: e.target.value, note: "" })}
                            onKeyDown={(e) => { if (e.key === "Enter") void lookUp(); if (e.key === "Escape") setAdding(false); }} />
                        {lookup.note && <span className="business-muted">{lookup.note}</span>}
                        {notAdded.length > 0 && <span className="business-muted">From {business.name || "this team"}:</span>}
                        {notAdded.map((e) => (
                            <button key={e.id} type="button" className="chat-list__item"
                                onClick={() => void addContact({ uid: e.uid!, name: e.name || e.email || "", username: "", details: e.email ? [{ label: "Email", value: e.email }] : [] })}>
                                <UserRound size={14} aria-hidden="true" /> <span>{e.name || e.email || "Someone"}</span>
                            </button>
                        ))}
                    </div>
                )}
                {contacts.length === 0 && !adding && (
                    <p className="business-muted chat-list__empty">Add the people you talk to with +.</p>
                )}
                {contacts.map((c) => {
                    const inTeam = memberOf(c.uid);
                    return (
                        <div key={c.uid} className="chat-person">
                            <button type="button"
                                className={`chat-list__item${pick.kind === "person" && pick.uid === c.uid ? " chat-list__item--on" : ""}`}
                                onClick={() => setPick({ kind: "person", uid: c.uid })}>
                                <UserRound size={14} aria-hidden="true" />
                                <span>{personName(c)}</span>
                            </button>
                            <PersonCard businessId={business.id} place={inTeam ? { on: "direct", teamId: dmKey(user.uid, c.uid) } : null}
                                name={personName(c)} username={c.username} tierName={inTeam ? tierName(inTeam.tierId) : ""} details={c.details} />
                        </div>
                    );
                })}
                {error && <p className="business-error" role="alert">{error}</p>}
            </aside>

            <section className="chat-talk glass-panel business-panel">
                <header className="chat-talk__head">
                    <h2>{contact ? <MessagesSquare size={16} aria-hidden="true" /> : <Hash size={16} aria-hidden="true" />} {title}</h2>
                    <span className="business-muted">
                        {team ? (team.id === "" ? `Everyone in ${business.name || "this team"}` : "Everyone in this small team")
                            : channel ? `${channel.members.length} in this channel`
                            : contact ? `Just you and ${personName(contact)}` : ""}
                    </span>
                    {contact && (
                        <button type="button" className="chat-talk__about" onClick={() => setEditingDetails(!editingDetails)}>
                            {editingDetails ? "Done" : "Ways to reach them"}
                        </button>
                    )}
                </header>
                {contact && editingDetails && (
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
                {place ? (
                    <CommentThread
                        key={place.on + place.teamId}
                        variant="chat"
                        businessId={business.id}
                        place={place}
                        myUid={user.uid}
                        myName={myName}
                        canModerate={place.on === "team" && canModerateComments(business, user.uid)}
                        placeholder={`Message ${title}`}
                    />
                ) : contact ? (
                    <p className="business-muted">{personName(contact)} isn't in {business.name || "this team"} yet. The ways to reach them are saved here.</p>
                ) : null}
            </section>
        </div>
    );
}

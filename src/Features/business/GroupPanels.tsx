// ======================================================
// GroupPanels.tsx                (added 2026-12-10)
// ------------------------------------------------------
// The people side of a business or group (Shaq, after a
// user interview: a WhatsApp-style group of job seekers
// wants teams and meetings, not payroll):
//   SpaceSettings   company or group, and which money
//                   pages are on
//   MeetingsPanel   meetings on the shared calendar
//   MeetingForm     one meeting form for the Hub, Team page and
//   MeetingPopup    Calendar (2026-12-15)
//   SmallTeams      teams inside the group, and who's in
//                   each
//   PublicPagePanel the group's public page in Open groups
//                   (2026-12-11)
// ======================================================

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { DateField, TimeField } from "../../Components/DateTimeFields";
import { auth } from "../../Services/firebase/config";
import { createCalendarDate, parseCalendarDate } from "../Calendar/calendar";
import { can } from "./roles";
import type { BusinessTier } from "./roles";
import type { BusinessData, Meeting, MoneyFeature, PublicProfile, SmallTeam, SpaceKind } from "./types";
import { blankProfile, linkKind, safeJoinTier, shrinkLogo } from "./openGroups";
import { GroupLogo } from "../community/OpenGroups";
import BrandIcon from "../community/BrandIcon";
import { AboutEditor, AboutView, aboutExample } from "../community/AboutEditor";
import { MONEY_FEATURES, clockTime, featureOn, meetingEnd, meetingsFor, myTeamIdsIn, spaceKind } from "./features";

interface Props {
    business: BusinessData;
    tier: BusinessTier | null;
    update: (change: (current: BusinessData) => BusinessData) => void;
}

const myUid = () => auth.currentUser?.uid ?? null;

const myTeamIds = (business: BusinessData) => myTeamIdsIn(business, myUid());

function longDate(date: string): string {
    return parseCalendarDate(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

// ── Company or group ─────────────────────────────────────────────────────
export function SpaceSettings({ business, tier, update }: Props) {
    // 2026-12-11: "Turn this group into a business" asks once, inline.
    const [asking, setAsking] = useState(false);
    const canChange = business.ownerUid === myUid() || business.solo || tier?.rank === 1;
    if (!canChange) return null;
    const kind = spaceKind(business);

    function setKind(next: SpaceKind) {
        update((current) => ({
            ...current,
            kind: next,
            // A fresh choice starts from that kind's own defaults.
            features: {},
            // 2026-12-10: in a group everyone can see who's in it.
            tiers: next === "group"
                ? current.tiers.map((t) => (t.access.team ? t : { ...t, access: { ...t.access, team: "view" } }))
                : current.tiers,
        }));
    }

    function setFeature(feature: MoneyFeature, on: boolean) {
        update((current) => ({ ...current, features: { ...(current.features ?? {}), [feature]: on } }));
    }

    return (
        <section className="glass-panel business-panel">
            <h2>What this is for</h2>
            <p className="business-muted">
                A team gives you the people side: members, small teams, meetings on a shared calendar, and shared pages and tasks.
                A business adds Payroll, Bills, Budget and Invoices. You can also turn single pages on or off below.
            </p>
            <div className="space-features">
                {MONEY_FEATURES.map((feature) => (
                    <label key={feature.id} className="business-check">
                        <input
                            type="checkbox"
                            checked={featureOn(business, feature.id)}
                            onChange={(event) => setFeature(feature.id, event.target.checked)}
                        />
                        {feature.label}
                    </label>
                ))}
            </div>
            {/* 2026-12-11 (Shaq): a group can become a business and back.
                Not one click: it says what will happen and asks first. */}
            <div className="space-grow">
                <p className="business-muted" style={{ margin: 0 }}>
                    This is {kind === "group" ? "a team" : "a business"}.
                </p>
                {asking ? (
                    <div className="space-grow__ask" role="alertdialog" aria-label="Are you sure?">
                        <strong>Are you sure?</strong>
                        {kind === "group" ? (
                            <p>
                                Turning this team into a business turns on Payroll, Bills, Budget and Invoices.
                                Members, small teams, meetings and tiers all stay as they are.
                                You can turn it back into a group any time.
                            </p>
                        ) : (
                            <p>
                                Turning this business into a team hides Payroll, Bills, Budget and Invoices.
                                Nothing is deleted: every pay record, bill, budget line and invoice is kept for the owner,
                                and comes back if you turn it into a business again. Members, small teams, meetings and
                                tiers stay, and everyone can see who is in the team.
                            </p>
                        )}
                        <div className="space-grow__buttons">
                            <button
                                type="button"
                                className="btn-primary"
                                onClick={() => { setKind(kind === "group" ? "company" : "group"); setAsking(false); }}
                            >
                                Yes, turn it into a {kind === "group" ? "business" : "team"}
                            </button>
                            <button type="button" onClick={() => setAsking(false)}>Cancel</button>
                        </div>
                    </div>
                ) : (
                    <button type="button" onClick={() => setAsking(true)}>
                        {kind === "group" ? "Turn this team into a business" : "Turn this business into a team"}
                    </button>
                )}
            </div>
            {/* 2026-12-12 (round 9): the first-time setup can be run again. */}
            <button type="button" className="business-link" onClick={() => update((current) => ({ ...current, setupDone: false }))}>
                Run the setup again
            </button>
        </section>
    );
}

// ── Meetings ─────────────────────────────────────────────────────────────
type MeetingDraft = Omit<Meeting, "id" | "createdBy">;
export const BLANK_MEETING = (date?: string, start?: string): MeetingDraft => ({
    title: "",
    date: date ?? createCalendarDate(new Date()),
    start: start ?? "18:00",
    minutes: 60,
    teamId: null,
    where: "",
    notes: "",
});

// Your rank for "who sees this" (null = you see everything).
function myRankIn(business: BusinessData, tier: BusinessTier | null): number | null {
    const uid = myUid();
    return business.solo || !uid || business.ownerUid === uid ? null : tier?.rank ?? 99;
}

// 2026-12-15 (Shaq): one meeting form, used on the Team Hub, the Team page
// and the Calendar (a picked day, or an hour in the hour view). All of them
// make the same meeting, so it shows everywhere it's for.
export function MeetingForm({ business, tier, update, initial, editingId, onDone }: Props & {
    initial: MeetingDraft;
    editingId?: string | null;
    onDone: () => void;
}) {
    const [draft, setDraft] = useState<MeetingDraft>(initial);
    const uid = myUid();
    const teams = business.teams ?? [];
    const myRank = myRankIn(business, tier);
    // "Who sees this": everyone, one team, or a tier and the tiers above it.
    // You can't pick a tier above your own (you'd lose sight of it).
    const tierChoices = business.tiers.filter((t) => myRank === null || t.rank >= myRank);
    const whoValue = (d: MeetingDraft) =>
        d.teamId ? `team:${d.teamId}` : d.seenBy != null ? `rank:${d.seenBy}` : "all";
    const setWho = (d: MeetingDraft, value: string): MeetingDraft =>
        value.startsWith("team:") ? { ...d, teamId: value.slice(5), seenBy: null }
            : value.startsWith("rank:") ? { ...d, teamId: null, seenBy: Number(value.slice(5)) }
            : { ...d, teamId: null, seenBy: null };

    function save() {
        if (!draft.title.trim()) return;
        // (A meeting for one team or some tiers never goes on the public page.)
        const ready = { ...draft, title: draft.title.trim(), ...(whoValue(draft) !== "all" ? { onPublicPage: false } : {}) };
        if (editingId) {
            update((current) => ({
                ...current,
                meetings: (current.meetings ?? []).map((m) => (m.id === editingId ? { ...m, ...ready } : m)),
            }));
        } else {
            const meeting: Meeting = { ...ready, id: crypto.randomUUID(), createdBy: uid };
            update((current) => ({ ...current, meetings: [...(current.meetings ?? []), meeting] }));
        }
        onDone();
    }

    return (
        <div className="meeting-form">
            <input
                autoFocus
                placeholder="What's the meeting? (e.g. Weekly job-search check-in)"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            <div className="meeting-form__row">
                <label className="business-field">Day
                    <DateField value={draft.date} onChange={(date) => setDraft({ ...draft, date })} />
                </label>
                <label className="business-field">Starts
                    <TimeField value={draft.start} onChange={(start) => setDraft({ ...draft, start })} />
                </label>
                <label className="business-field">Length
                    <select value={draft.minutes} onChange={(e) => setDraft({ ...draft, minutes: Number(e.target.value) })}>
                        {[15, 30, 45, 60, 90, 120].map((m) => (
                            <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} hour${m > 60 ? "s" : ""}`}</option>
                        ))}
                    </select>
                </label>
                <label className="business-field">Who sees this
                    <select value={whoValue(draft)} onChange={(e) => setDraft(setWho(draft, e.target.value))}>
                        <option value="all">Everyone</option>
                        {teams.length > 0 && (
                            <optgroup label="One team">
                                {teams.map((t) => <option key={t.id} value={`team:${t.id}`}>{t.name || "Unnamed team"}</option>)}
                            </optgroup>
                        )}
                        {tierChoices.length > 1 && (
                            <optgroup label="By tier">
                                {tierChoices.map((t, i) => (
                                    <option key={t.id} value={`rank:${t.rank}`}>
                                        {i === 0 && business.tiers[0]?.id === t.id ? `${t.name} only` : `${t.name} and above`}
                                    </option>
                                ))}
                            </optgroup>
                        )}
                    </select>
                </label>
            </div>
            <input
                placeholder="Where: a room, an address or a video-call link"
                value={draft.where}
                onChange={(e) => setDraft({ ...draft, where: e.target.value })}
            />
            {/* 2026-12-11: an open group can show a meeting on its public page. */}
            {business.publicProfile?.open && business.ownerUid === uid && whoValue(draft) === "all" && (
                <label className="business-check">
                    <input
                        type="checkbox"
                        checked={!!draft.onPublicPage}
                        onChange={(e) => setDraft({ ...draft, onPublicPage: e.target.checked })}
                    />
                    Show it on the public page (the title, day and time; where it is stays for members)
                </label>
            )}
            <textarea
                placeholder="Notes (agenda, what to bring)"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            />
            <div className="meeting-form__actions">
                <button onClick={onDone}>Cancel</button>
                <button className="btn-primary" disabled={!draft.title.trim()} onClick={save}>
                    {editingId ? "Save meeting" : "Add meeting"}
                </button>
            </div>
        </div>
    );
}

// The same form in a pop-up, for the Calendar.
export function MeetingPopup(props: Props & { date: string; start?: string; onClose: () => void }) {
    const { date, start, onClose, ...rest } = props;
    return createPortal(
        <div className="popup-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="glass-panel popup-window meeting-popup">
                <h2>Plan a meeting</h2>
                <p className="business-muted">Everyone it's for sees it on their Calendar and on the Team Hub.</p>
                <MeetingForm {...rest} initial={BLANK_MEETING(date, start)} onDone={onClose} />
            </div>
        </div>,
        document.body,
    );
}

export function MeetingsPanel({ business, tier, update, title = "Meetings" }: Props & { title?: string }) {
    const [planning, setPlanning] = useState<{ draft: MeetingDraft; editingId: string | null } | null>(null);
    const uid = myUid();
    const today = createCalendarDate(new Date());
    const teams = business.teams ?? [];
    const teamName = (id: string | null) => (id ? teams.find((t) => t.id === id)?.name ?? "A team" : "Everyone");
    // 2026-12-11: owner, solo and guest see everything; others by tier rank.
    const seen = meetingsFor(business, myTeamIds(business), myRankIn(business, tier));
    const upcoming = seen.filter((m) => m.date >= today);
    // 2026-12-16 (Shaq): the last few meetings, to mark who came.
    const past = seen.filter((m) => m.date < today).slice(-3).reverse();
    const [marking, setMarking] = useState<string | null>(null);
    const invited = (m: Meeting) => business.employees.filter((e) => !m.teamId || (e.teamIds ?? []).includes(m.teamId));
    function toggleAttended(m: Meeting, employeeId: string) {
        update((current) => ({
            ...current,
            meetings: (current.meetings ?? []).map((x) => {
                if (x.id !== m.id) return x;
                const had = x.attended ?? [];
                return { ...x, attended: had.includes(employeeId) ? had.filter((id) => id !== employeeId) : [...had, employeeId] };
            }),
        }));
    }
    const whoLabel = (m: Meeting) => {
        if (m.teamId) return teamName(m.teamId);
        if (m.seenBy != null) {
            const cut = business.tiers.find((t) => t.rank === m.seenBy);
            const top = business.tiers.every((t) => t.rank >= (m.seenBy ?? 0));
            return cut ? (top ? `${cut.name} only` : `${cut.name} and above`) : "Some tiers";
        }
        return "Everyone";
    };
    const mayChange = (m: Meeting) =>
        business.solo || !uid || m.createdBy === uid || business.ownerUid === uid || can(tier, "team", "edit");

    function cancelMeeting(id: string) {
        update((current) => ({ ...current, meetings: (current.meetings ?? []).filter((m) => m.id !== id) }));
    }

    return (
        <section className="glass-panel business-panel">
            <h2>{title}</h2>
            <p className="business-muted">
                Plan a meeting and everyone it's for sees it on their Calendar.
            </p>

            {upcoming.length === 0 && !planning && <p className="business-muted">No meetings coming up.</p>}
            <ul className="business-list">
                {upcoming.map((meeting) => (
                    <li key={meeting.id} className="business-row meeting-row">
                        <span className="business-row__date">{longDate(meeting.date)}</span>
                        <span className="business-row__label">
                            <b>{meeting.title}</b>
                            <span className="meeting-row__meta">
                                {clockTime(meeting.start)} to {clockTime(meetingEnd(meeting))} · {whoLabel(meeting)}
                                {meeting.onPublicPage && business.publicProfile?.open && <> · On the public page</>}
                                {meeting.where && <> · {/^https?:\/\//.test(meeting.where)
                                    ? <a href={meeting.where} target="_blank" rel="noreferrer">Join link</a>
                                    : meeting.where}</>}
                            </span>
                            {meeting.notes && <span className="meeting-row__notes">{meeting.notes}</span>}
                        </span>
                        {mayChange(meeting) && (
                            <span className="meeting-row__actions">
                                <button onClick={() => setPlanning({ draft: { ...meeting }, editingId: meeting.id })}>Change</button>
                                <button onClick={() => cancelMeeting(meeting.id)}>Cancel it</button>
                            </span>
                        )}
                    </li>
                ))}
            </ul>

            {past.length > 0 && (
                <>
                    <h3 className="meeting-past__title">Past meetings</h3>
                    <ul className="business-list">
                        {past.map((meeting) => {
                            const people = invited(meeting);
                            const came = (meeting.attended ?? []).filter((id) => people.some((p) => p.id === id));
                            return (
                                <li key={meeting.id} className="business-row meeting-row meeting-row--past">
                                    <span className="business-row__date">{longDate(meeting.date)}</span>
                                    <span className="business-row__label">
                                        <b>{meeting.title}</b>
                                        <span className="meeting-row__meta">
                                            {meeting.attended ? `${came.length} of ${people.length} came` : "Who came isn't marked yet"}
                                        </span>
                                        {marking === meeting.id && (
                                            <span className="meeting-attended">
                                                {people.map((p) => (
                                                    <label key={p.id} className="meeting-attended__person">
                                                        <input type="checkbox" checked={came.includes(p.id)} onChange={() => toggleAttended(meeting, p.id)} />
                                                        {p.name || p.email || "Unnamed"}
                                                    </label>
                                                ))}
                                            </span>
                                        )}
                                    </span>
                                    {mayChange(meeting) && (
                                        <span className="meeting-row__actions">
                                            <button onClick={() => setMarking(marking === meeting.id ? null : meeting.id)}>
                                                {marking === meeting.id ? "Done" : "Mark who came"}
                                            </button>
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}

            {planning ? (
                <MeetingForm
                    key={planning.editingId ?? "new"}
                    business={business}
                    tier={tier}
                    update={update}
                    initial={planning.draft}
                    editingId={planning.editingId}
                    onDone={() => setPlanning(null)}
                />
            ) : (
                <button className="business-link" onClick={() => setPlanning({ draft: BLANK_MEETING(), editingId: null })}>+ Plan a meeting</button>
            )}
        </section>
    );
}

// ── Teams inside the group ───────────────────────────────────────────────
// 2026-12-14 (Shaq): the icons a new team can pick from.
export const TEAM_ICONS = ["💬", "🎯", "📣", "🛠️", "📚", "🎨", "🌱", "⭐", "🤝", "💼"];

export function SmallTeams({ business, tier, update }: Props) {
    const canName = business.solo || business.ownerUid === myUid() || tier?.rank === 1;
    const canAssign = canName || can(tier, "team", "edit");
    const teams = business.teams ?? [];
    const people = business.employees;

    function rename(id: string, name: string) {
        update((current) => ({ ...current, teams: (current.teams ?? []).map((t) => (t.id === id ? { ...t, name } : t)) }));
    }
    // 2026-12-14 (Shaq): making a team is just an icon and a name. Then it
    // asks if there's anyone to add (skippable); people can be added any
    // time after, and their tier decides what they can do.
    const [making, setMaking] = useState<{ icon: string; name: string } | null>(null);
    const [askingFor, setAskingFor] = useState<string | null>(null);
    const [picked, setPicked] = useState<string[]>([]);
    function addTeam() {
        if (!making) return;
        const team: SmallTeam = { id: crypto.randomUUID(), name: making.name.trim(), icon: making.icon };
        update((current) => ({ ...current, teams: [...(current.teams ?? []), team] }));
        setMaking(null);
        setPicked([]);
        setAskingFor(team.id);
    }
    function addPicked(teamId: string) {
        update((current) => ({
            ...current,
            employees: current.employees.map((e) =>
                picked.includes(e.id) ? { ...e, teamIds: [...new Set([...(e.teamIds ?? []), teamId])] } : e),
        }));
        setAskingFor(null);
        setPicked([]);
    }
    if (teams.length === 0 && !canName) return null;
    function removeTeam(id: string) {
        update((current) => ({
            ...current,
            teams: (current.teams ?? []).filter((t) => t.id !== id),
            employees: current.employees.map((e) => (e.teamIds?.includes(id) ? { ...e, teamIds: e.teamIds.filter((x) => x !== id) } : e)),
            meetings: (current.meetings ?? []).map((m) => (m.teamId === id ? { ...m, teamId: null } : m)),
        }));
    }
    function setIn(teamId: string, personId: string, inTeam: boolean) {
        update((current) => ({
            ...current,
            employees: current.employees.map((e) => {
                if (e.id !== personId) return e;
                const now = new Set(e.teamIds ?? []);
                if (inTeam) now.add(teamId); else now.delete(teamId);
                return { ...e, teamIds: [...now] };
            }),
        }));
    }

    return (
        <section className="glass-panel business-panel">
            {/* 2026-12-20 (Shaq): "smaller teams", with his examples. */}
            <h2>Smaller teams</h2>
            <p className="business-muted">
                Make a smaller team inside this {spaceKind(business) === "group" ? "team" : "business"}, for example
                "Marketing", "Planning" or "Interview practice". A meeting can be for everyone or for one team.
            </p>
            <div className="small-teams">
                {teams.map((team) => {
                    const members = people.filter((p) => p.teamIds?.includes(team.id));
                    const others = people.filter((p) => !p.teamIds?.includes(team.id));
                    return (
                        <div key={team.id} className="small-team">
                            <div className="small-team__head">
                                <span className="small-team__icon" aria-hidden="true">{team.icon || TEAM_ICONS[0]}</span>
                                {canName ? (
                                    <input
                                        className="small-team__name"
                                        placeholder="Team name"
                                        value={team.name}
                                        onChange={(e) => rename(team.id, e.target.value)}
                                    />
                                ) : (
                                    <b>{team.name || "Unnamed team"}</b>
                                )}
                                {/* 2026-12-15 (Shaq): while picking who to add, the count follows
                                    the ticks (it read "0 members" with names ticked, which looked broken). */}
                                {(() => {
                                    const count = members.length + (askingFor === team.id ? picked.length : 0);
                                    return <span className="business-muted">{count} {count === 1 ? "member" : "members"}</span>;
                                })()}
                                {canName && <button onClick={() => removeTeam(team.id)}>Remove team</button>}
                            </div>
                            {askingFor === team.id && (
                                <div className="small-team__ask" role="group" aria-label={`Who to add to ${team.name || "this team"}`}>
                                    {others.length > 0 ? (
                                        <>
                                            <p>Is there anyone you want to add to {team.name || "this team"}?</p>
                                            <div className="small-team__pick">
                                                {others.map((p) => (
                                                    <label key={p.id} className="business-chip">
                                                        <input
                                                            type="checkbox"
                                                            checked={picked.includes(p.id)}
                                                            onChange={(e) => setPicked((now) => e.target.checked ? [...now, p.id] : now.filter((x) => x !== p.id))}
                                                        />
                                                        {p.name || p.email || "Unnamed"}
                                                    </label>
                                                ))}
                                            </div>
                                            <div className="small-team__ask-actions">
                                                <button onClick={() => { setAskingFor(null); setPicked([]); }}>Skip for now</button>
                                                <button className="btn-primary" disabled={picked.length === 0} onClick={() => addPicked(team.id)}>
                                                    Add {picked.length || ""} {picked.length === 1 ? "member" : "members"}
                                                </button>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <p>No one else is here yet. Add members under Members, then put them in this team any time.</p>
                                            <div className="small-team__ask-actions">
                                                <button onClick={() => setAskingFor(null)}>OK</button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}
                            <div className="small-team__people">
                                {members.map((person) => (
                                    <span key={person.id} className="business-chip">
                                        {person.name || person.email || "Unnamed"}
                                        {canAssign && (
                                            <button
                                                type="button"
                                                className="small-team__out"
                                                aria-label={`Take ${person.name || "them"} out of ${team.name || "this team"}`}
                                                onClick={() => setIn(team.id, person.id, false)}
                                            >×</button>
                                        )}
                                    </span>
                                ))}
                                {canAssign && others.length > 0 && (
                                    <select
                                        value=""
                                        aria-label="Add someone to this team"
                                        onChange={(e) => e.target.value && setIn(team.id, e.target.value, true)}
                                    >
                                        <option value="">+ Add someone</option>
                                        {others.map((p) => <option key={p.id} value={p.id}>{p.name || p.email || "Unnamed"}</option>)}
                                    </select>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
            {canName && !making && (
                <button className="business-link" onClick={() => setMaking({ icon: TEAM_ICONS[0], name: "" })}>+ New team</button>
            )}
            {making && (
                <div className="small-team small-team--new">
                    <div className="small-team__icons" role="radiogroup" aria-label="Team icon">
                        {TEAM_ICONS.map((icon) => (
                            <button
                                key={icon}
                                type="button"
                                data-no-fit
                                role="radio"
                                aria-checked={making.icon === icon}
                                className={`small-team__icon-btn${making.icon === icon ? " small-team__icon-btn--on" : ""}`}
                                onClick={() => setMaking({ ...making, icon })}
                            >{icon}</button>
                        ))}
                    </div>
                    <input
                        autoFocus
                        className="small-team__name"
                        placeholder="Team name, e.g. Marketing"
                        value={making.name}
                        onChange={(e) => setMaking({ ...making, name: e.target.value })}
                        onKeyDown={(e) => { if (e.key === "Enter" && making.name.trim()) addTeam(); }}
                    />
                    <div className="small-team__ask-actions">
                        <button onClick={() => setMaking(null)}>Cancel</button>
                        <button className="btn-primary" disabled={!making.name.trim()} onClick={addTeam}>Make the team</button>
                    </div>
                </div>
            )}
        </section>
    );
}

// ── The public page (2026-12-11, Shaq) ───────────────────────────────────
// Open groups: a page anyone can find in Community > Open groups, and
// join from, at the lowest tier. Only the owner sets it up. Edits are
// kept in a draft until Save, so the public page doesn't change on every
// keystroke; opening and closing ask first.
export function PublicPagePanel({ business, update }: Props) {
    const uid = myUid();
    const saved = business.publicProfile ?? null;
    const [draft, setDraft] = useState<PublicProfile | null>(null);
    const [asking, setAsking] = useState(false);
    const [preview, setPreview] = useState(false);
    const [logoError, setLogoError] = useState("");
    const fileInput = useRef<HTMLInputElement>(null);
    if (!uid || business.ownerUid !== uid) {
        // Solo (not online yet) or a guest: explain, owner only.
        if (business.solo) {
            return (
                <section className="glass-panel business-panel">
                    <h2>Public page</h2>
                    <p className="business-muted">
                        An open group has a public page anyone can find and join from. It needs the group online first:
                        on the Team page, make it a team, then come back here.
                    </p>
                </section>
            );
        }
        return null;
    }
    const kindWord = spaceKind(business) === "group" ? "group" : "business";
    const safeTiers = business.tiers.filter(safeJoinTier).sort((a, b) => b.rank - a.rank);
    const editing = draft ?? saved;
    const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(saved);

    function start(): PublicProfile {
        const base = draft ?? saved ?? blankProfile(business);
        // The join tier must still be one that can't see money.
        return safeTiers.some((t) => t.id === base.joinTierId) ? base : { ...base, joinTierId: safeTiers[0]?.id ?? base.joinTierId };
    }
    const change = (patch: Partial<PublicProfile>) => setDraft({ ...start(), ...patch });

    function save(next: PublicProfile) {
        update((current) => ({ ...current, publicProfile: next }));
        setDraft(null);
    }

    async function pickLogo(file: File | undefined) {
        if (!file) return;
        setLogoError("");
        try {
            change({ logo: await shrinkLogo(file) });
        } catch (err) {
            setLogoError(err instanceof Error ? err.message : "Couldn't use that picture.");
        }
    }

    function unblock(personUid: string) {
        update((current) => ({ ...current, blocked: (current.blocked ?? []).filter((p) => p.uid !== personUid) }));
    }

    if (!editing) {
        return (
            <section className="glass-panel business-panel">
                <h2>Public page</h2>
                <p className="business-muted">
                    Give this {kindWord} a public page in Community › Open groups: a logo, what it's about and a few links.
                    You choose when it's open for anyone to join.
                </p>
                <button type="button" onClick={() => setDraft(start())}>Set up a public page</button>
            </section>
        );
    }

    const isOpen = saved?.open ?? false;
    const joinTier = business.tiers.find((t) => t.id === editing.joinTierId);

    return (
        <section className="glass-panel business-panel public-page">
            <h2>Public page</h2>
            <p className="business-muted">
                {isOpen
                    ? <>Open: anyone can find this {kindWord} in <Link to={`/community/groups/${business.id}`}>Open groups</Link> and join as {joinTier?.name ?? "the lowest tier"}.</>
                    : <>Closed: nobody can see or join it yet. Fill it in, save, then open it.</>}
            </p>

            <div className="public-page__logo">
                <GroupLogo name={business.name} logo={editing.logo} color={business.color} size={120} />
                <div>
                    <button type="button" className="business-link public-page__file" onClick={() => fileInput.current?.click()}>
                        {editing.logo ? "Change the logo" : "Add a logo"}
                    </button>
                    <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
                    {editing.logo && <button type="button" className="business-link" onClick={() => change({ logo: null })}>Remove it</button>}
                    <p className="business-muted">Any picture works (PNG, JPG, WebP). It's made smaller on your device so the page loads fast.</p>
                    {logoError && <p className="business-sync--error">{logoError}</p>}
                </div>
            </div>

            <div className="meeting-form__row">
                <label className="business-field">Field
                    <input value={editing.field} maxLength={40} placeholder="e.g. Job seekers" onChange={(e) => change({ field: e.target.value })} />
                </label>
                <label className="business-field" style={{ flex: 2 }}>Tagline
                    <input value={editing.tagline} maxLength={120} placeholder="One line about what you do together" onChange={(e) => change({ tagline: e.target.value })} />
                </label>
            </div>

            <div className="public-page__about">
                <div className="public-page__about-head">
                    <b>About</b>
                    <button type="button" className="business-link" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
                </div>
                {preview
                    ? <div className="about-preview"><AboutView text={editing.about} spans={editing.aboutSpans} /></div>
                    : <AboutEditor text={editing.about} spans={editing.aboutSpans} onChange={(about, aboutSpans) => change({ about, aboutSpans })} />}
                <p className="business-muted">
                    Write it like a notebook page: highlight words and right-click to make them bold, bigger or underlined.
                    Tell people who it's for, what you do together, when you meet and how to take part.
                </p>
                {!editing.about.trim() && !preview && (
                    <button type="button" className="business-link" onClick={() => { const ex = aboutExample(); change({ about: ex.text, aboutSpans: ex.spans }); }}>
                        Start from an example
                    </button>
                )}
            </div>

            <div>
                <b>Links</b>
                <ul className="business-list">
                    {editing.links.map((link, i) => (
                        <li key={i} className="public-page__link">
                            <BrandIcon kind={linkKind(link.url)} size={22} />
                            <input value={link.label} maxLength={40} placeholder="Name shown (e.g. Our WhatsApp)"
                                onChange={(e) => change({ links: editing.links.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)) })} />
                            <input value={link.url} placeholder="https://…"
                                onChange={(e) => change({ links: editing.links.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)) })} />
                            <button type="button" aria-label="Remove link" onClick={() => change({ links: editing.links.filter((_, j) => j !== i) })}>×</button>
                        </li>
                    ))}
                </ul>
                {editing.links.length < 6 && (
                    <button type="button" className="business-link" onClick={() => change({ links: [...editing.links, { label: "", url: "" }] })}>+ Add a link</button>
                )}
            </div>

            <label className="business-field">New people join as
                <select value={editing.joinTierId} onChange={(e) => change({ joinTierId: e.target.value })}>
                    {safeTiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
            </label>
            <p className="business-muted" style={{ marginTop: -6 }}>Only tiers that can't see money or change the team are listed.</p>

            <div className="meeting-form__actions">
                {dirty && <button type="button" onClick={() => setDraft(null)}>Undo changes</button>}
                <button type="button" className="btn-primary" disabled={!dirty || safeTiers.length === 0} onClick={() => save(start())}>
                    Save the public page
                </button>
            </div>

            {/* Open / close: says what it does and asks first. */}
            <div className="space-grow">
                {asking ? (
                    <div className="space-grow__ask" role="alertdialog" aria-label="Are you sure?">
                        <strong>Are you sure?</strong>
                        {isOpen ? (
                            <p>
                                Closing takes the page out of Open groups and stops new people joining.
                                Everyone already in stays in. You can open it again any time.
                            </p>
                        ) : (
                            <p>
                                Opening lists this {kindWord} in Open groups: anyone can read the public page, even without an account,
                                and anyone signed in can join right away as {joinTier?.name ?? "the lowest tier"}. They see the members,
                                small teams and meetings for everyone, never the money pages. You can remove anyone, and close it again any time.
                            </p>
                        )}
                        <div className="space-grow__buttons">
                            <button type="button" className="btn-primary" onClick={() => { save({ ...start(), open: !isOpen }); setAsking(false); }}>
                                {isOpen ? "Yes, close it" : "Yes, open it"}
                            </button>
                            <button type="button" onClick={() => setAsking(false)}>Cancel</button>
                        </div>
                    </div>
                ) : (
                    <button type="button" disabled={safeTiers.length === 0} onClick={() => setAsking(true)}>
                        {isOpen ? "Close the public page" : `Open this ${kindWord} to everyone`}
                    </button>
                )}
                {safeTiers.length === 0 && (
                    <p className="business-muted">Every tier can see money. Add a tier without money access on the Team page first.</p>
                )}
            </div>

            {(business.blocked ?? []).length > 0 && (
                <div>
                    <b>Removed people</b>
                    <p className="business-muted">They can't join again by themselves.</p>
                    <ul className="business-list">
                        {(business.blocked ?? []).map((p) => (
                            <li key={p.uid} className="business-row public-page__removed">
                                <span className="business-row__label">{p.name || "Someone"}</span>
                                <button type="button" onClick={() => unblock(p.uid)}>Let back in</button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}

// ── First-time setup (2026-12-12, Shaq, round 9) ─────────────────────────
// Shaq: "first thing when you create, it's going to ask you if you want to
// create a team or a business... then it's going to bring you to set up the
// public page stuff: the name, the logo." Each choice says what it gives
// before it's picked. Nothing is published here; the public page stays a
// draft until it's opened from the Public page panel.
export function FirstSetup({ business, update }: Props) {
    const [step, setStep] = useState<1 | 2>(1);
    const [kind, setKind] = useState<SpaceKind>(business.kind ?? "company");
    const [name, setName] = useState(business.name);
    const [tagline, setTagline] = useState(business.publicProfile?.tagline ?? "");
    const [logo, setLogo] = useState<string | null>(business.publicProfile?.logo ?? null);
    const [logoError, setLogoError] = useState("");

    function finish(skipDetails = false) {
        update((current) => {
            const profile = current.publicProfile ?? blankProfile(current);
            return {
                ...current,
                kind,
                features: {},
                setupDone: true,
                ...(skipDetails ? {} : {
                    name: name.trim() || current.name,
                    publicProfile: { ...profile, tagline: tagline.trim(), logo },
                }),
            };
        });
    }

    async function pickLogo(file: File | undefined) {
        if (!file) return;
        setLogoError("");
        try {
            setLogo(await shrinkLogo(file));
        } catch (err) {
            setLogoError(err instanceof Error ? err.message : "Couldn't use that picture.");
        }
    }

    if (step === 1) {
        return (
            <section className="glass-panel business-panel first-setup">
                <p className="first-setup__step">Step 1 of 2</p>
                <h2>What are you starting?</h2>
                <p className="business-muted">You can change this later from the Hub. Nothing is shared until you invite people.</p>
                <div className="first-setup__choices">
                    <button
                        type="button"
                        data-no-fit
                        className={`first-setup__choice${kind === "group" ? " is-on" : ""}`}
                        aria-pressed={kind === "group"}
                        onClick={() => setKind("group")}
                    >
                        <strong>A team</strong>
                        <span>People working together: members, small teams, meetings on a shared calendar, and shared pages and tasks.</span>
                        <span className="business-muted">No money pages. You can turn it into a business later.</span>
                    </button>
                    <button
                        type="button"
                        data-no-fit
                        className={`first-setup__choice${kind === "company" ? " is-on" : ""}`}
                        aria-pressed={kind === "company"}
                        onClick={() => setKind("company")}
                    >
                        <strong>A business</strong>
                        <span>Everything a team has, plus Budget, Bills, Invoices and Payroll.</span>
                        <span className="business-muted">Only the owner sees the money at first.</span>
                    </button>
                </div>
                <div className="space-grow__buttons">
                    <button className="btn-primary" onClick={() => setStep(2)}>Next</button>
                    <button onClick={() => finish(true)}>Skip setup</button>
                </div>
            </section>
        );
    }

    return (
        <section className="glass-panel business-panel first-setup">
            <p className="first-setup__step">Step 2 of 2</p>
            <h2>Name and logo</h2>
            <p className="business-muted">
                This is how your {kind === "group" ? "team" : "business"} shows to the people you invite, and on its public page if you open one later.
            </p>
            <label className="first-setup__field">
                Name
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "group" ? "Your team's name" : "Your business name"} />
            </label>
            <label className="first-setup__field">
                One line about it (optional)
                <input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="e.g. Interview practice and resume reviews" />
            </label>
            <div className="first-setup__field">
                Logo (optional)
                <div className="first-setup__logo">
                    {logo ? <img src={logo} alt="" width={64} height={64} /> : <span className="first-setup__logo-empty" aria-hidden="true">?</span>}
                    <label className="business-link">
                        {logo ? "Change picture" : "Choose a picture"}
                        <input type="file" accept="image/*" hidden onChange={(e) => void pickLogo(e.target.files?.[0])} />
                    </label>
                    {logo && <button type="button" onClick={() => setLogo(null)}>Remove</button>}
                </div>
                {logoError && <span className="reminders-warn">{logoError}</span>}
            </div>
            <div className="space-grow__buttons">
                <button className="btn-primary" onClick={() => finish()}>Done</button>
                <button onClick={() => setStep(1)}>Back</button>
            </div>
        </section>
    );
}

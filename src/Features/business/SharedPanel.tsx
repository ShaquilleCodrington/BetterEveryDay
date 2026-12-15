// ======================================================
// SharedPanel.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq, Assignment 5 R&D): Teams page panel for the open
// business or group: share one of your pages or tasks with everyone or
// one small team (view or edit), and see what's shared with you, live.
// A teammate ticking a shared task updates it for everyone at once, and
// the owner's own task follows (SharedTaskSync).
//
// 2026-12-14 (Shaq): the Team page keeps a short list: one row per item.
// Hovering a shared page shows a preview of it; clicking any row opens it
// as a full page (/business/shared/<id>), and "See everything shared"
// opens all of them (/business/shared), each with its comments.
// ======================================================

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Share2 } from "lucide-react";
import type { User } from "firebase/auth";
import type { Task } from "../../Data/tasks";
import type { BusinessData } from "./types";
import { loadBlocks, loadPages } from "../notes/storage/notebookStorage";
import {
    pageSnapshot,
    readMyTeamIds,
    setSharedAccess,
    shareItem,
    taskSnapshot,
    unshareItem,
    updateSharedContent,
    updateSharedField,
    watchShared,
    type SharedAccess,
    type SharedItem,
} from "./sharedItems";
import { TASK_STATUSES } from "../../Data/tasks";
import CommentThread from "./CommentThread";
import { removeCommentsOn } from "./teamComments";
import { canModerateComments, myCommentName } from "./TeamTalkPanel";

const STATUSES = TASK_STATUSES; // 2026-12-12: the one shared list

export function myTeamIds(business: BusinessData, uid: string): string[] {
    return business.employees.find((e) => e.uid === uid)?.teamIds ?? [];
}

// Everything both views need: what's shared that you may see, live, and
// the small helpers the item cards use.
function useShared(business: BusinessData, user: User) {
    const isOwner = business.ownerUid === user.uid;
    // Your teams come from your own record in the cloud: your copy of the
    // team list may be empty if your tier can't see the whole team.
    const [teamIds, setTeamIds] = useState<string[]>(() => myTeamIds(business, user.uid));
    useEffect(() => {
        let live = true;
        readMyTeamIds(business.id, user.uid).then((ids) => live && setTeamIds(ids)).catch(() => {});
        return () => { live = false; };
    }, [business.id, user.uid]);
    const teamName = (id: string) => (id === "" ? "everyone" : business.teams?.find((t) => t.id === id)?.name ?? "a team");

    const [items, setItems] = useState<SharedItem[] | null>(null);
    const [error, setError] = useState("");
    useEffect(() => {
        setItems(null);
        return watchShared(business.id, { isOwner, myTeamIds: teamIds }, setItems, (e) => {
            console.error("[shared] listen failed", e);
            setError("Couldn't load what's shared. Check your connection.");
        });
    }, [business.id, isOwner, teamIds.join(",")]);
    return { isOwner, teamIds, teamName, items, error, setError };
}

function changedWhen(item: SharedItem): string {
    return new Date(item.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// The Team page's panel: share something, then one row per shared item.
export default function SharedPanel({ business, user, tasks }: { business: BusinessData; user: User; tasks: Task[] }) {
    const { isOwner, teamIds, teamName, items, error, setError } = useShared(business, user);
    const teamsICanUse = (business.teams ?? []).filter((t) => isOwner || teamIds.includes(t.id));

    const [kind, setKind] = useState<"task" | "page">("task");
    const [sourceId, setSourceId] = useState("");
    const [teamId, setTeamId] = useState("");
    const [access, setAccess] = useState<SharedAccess>("edit");
    const myName = myCommentName(business, user);
    const pages = useMemo(() => loadPages().filter((p) => p.title.trim()), []);

    async function share() {
        if (!sourceId) return;
        // 2026-12-14: the choice clears at once, so you can pick the next
        // thing while this one is still on its way (it used to clear when
        // the save came back and wipe what you'd picked since).
        const id = sourceId;
        setSourceId("");
        setError("");
        try {
            if (kind === "task") {
                const t = tasks.find((x) => x.id === id);
                if (!t) return;
                await shareItem(business.id, { kind, sourceId: id, ownerName: myName, teamId, access, title: t.title || "Untitled task", task: taskSnapshot(t), page: null });
            } else {
                const p = pages.find((x) => x.id === id);
                if (!p) return;
                await shareItem(business.id, { kind, sourceId: id, ownerName: myName, teamId, access, title: p.title, task: null, page: pageSnapshot(p, loadBlocks(), tasks, myName) });
            }
        } catch (e) {
            console.error("[shared] share failed", e);
            setError("Couldn't share that. You can only share with teams you're in.");
        }
    }

    return (
        <section className="glass-panel business-panel shared-panel">
            <h2 className="teams-section-title"><Share2 size={16} aria-hidden="true" /> Shared in {business.name || "this space"}</h2>

            <div className="shared-form">
                <select aria-label="What to share" value={kind} onChange={(e) => { setKind(e.target.value as "task" | "page"); setSourceId(""); }}>
                    <option value="task">A task</option>
                    <option value="page">A page</option>
                </select>
                <select aria-label="Which one" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                    <option value="">Choose…</option>
                    {kind === "task"
                        ? tasks.map((t) => <option key={t.id} value={t.id}>{t.title || "Untitled task"}</option>)
                        : pages.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                <select aria-label="Share with" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
                    <option value="">Everyone here</option>
                    {teamsICanUse.map((t) => <option key={t.id} value={t.id}>Team: {t.name}</option>)}
                </select>
                <select aria-label="They can" value={access} onChange={(e) => setAccess(e.target.value as SharedAccess)}>
                    <option value="edit">Can edit</option>
                    <option value="view">Can view</option>
                </select>
                <button className="btn-primary" disabled={!sourceId} onClick={share}>Share</button>
            </div>
            {error && <p className="reminders-warn">{error}</p>}

            {items === null && <p className="business-muted">Loading…</p>}
            {items?.length === 0 && <p className="business-muted">Nothing shared yet.</p>}
            {!!items?.length && (
                <ul className="shared-rows">
                    {items.map((item) => (
                        <li key={item.id} className="shared-row">
                            <Link to={`/business/shared/${item.id}`} className="shared-row__link">
                                <span className={`shared-badge shared-badge--${item.kind}`}>{item.kind === "task" ? "Task" : "Page"}</span>
                                <strong>{item.title}</strong>
                                {item.task && <span className="shared-row__status">{item.task.status}</span>}
                                <span className="business-muted shared-row__who">
                                    {item.ownerUid === user.uid ? "You" : item.ownerName} · {teamName(item.teamId)} · {changedWhen(item)}
                                </span>
                            </Link>
                            {/* 2026-12-14 (Shaq): hover a page to preview it. */}
                            {item.page && (
                                <div className="shared-row__preview" aria-hidden="true">
                                    <b>{item.title}</b>
                                    {item.page.blocks.slice(0, 8).map((b, i) =>
                                        b.type === "divider" ? <hr key={i} /> : <p key={i} className={`shared-page__${b.type}`}>{b.text}</p>,
                                    )}
                                    {item.page.blocks.length > 8 && <p className="business-muted">…and more. Click to open the page.</p>}
                                    {item.page.blocks.length === 0 && <p className="business-muted">This page is empty.</p>}
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {!!items?.length && <Link to="/business/shared" className="shared-panel__all">See everything shared</Link>}
        </section>
    );
}

// The full page: one shared item (itemId), or everything shared.
export function SharedFullPage({ business, user, tasks, itemId }: { business: BusinessData; user: User; tasks: Task[]; itemId?: string }) {
    const { isOwner, teamName, items, error } = useShared(business, user);
    const myName = myCommentName(business, user);
    const canModerate = canModerateComments(business, user.uid);
    // One item opens with its comments showing; the full list keeps them folded.
    const [openComments, setOpenComments] = useState<Set<string>>(() => new Set(itemId ? [itemId] : []));
    const toggleComments = (id: string) => setOpenComments((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    async function stopSharing(item: SharedItem) {
        // Its comments go first, while the item still says who shared it.
        await removeCommentsOn(business.id, item.id, item.teamId).catch((e) => console.error("[comments] clear failed", e));
        await unshareItem(business.id, item.id);
    }
    function refreshPage(item: SharedItem) {
        const p = loadPages().find((x) => x.id === item.sourceId);
        if (p) void updateSharedContent(business.id, item.id, { title: p.title, page: pageSnapshot(p, loadBlocks(), tasks, item.ownerName, item.page) }, myName);
    }


    const shown = items === null ? null : itemId ? items.filter((i) => i.id === itemId) : items;
    return (
        <section className="glass-panel business-panel shared-panel shared-full">
            <nav className="shared-full__nav">
                <Link to="/business/team"><ArrowLeft size={14} aria-hidden="true" /> Team</Link>
                {itemId && <Link to="/business/shared">Everything shared</Link>}
            </nav>
            {!itemId && <h2 className="teams-section-title"><Share2 size={16} aria-hidden="true" /> Everything shared in {business.name || "this space"}</h2>}
            {error && <p className="reminders-warn">{error}</p>}
            {shown === null && <p className="business-muted">Loading…</p>}
            {shown?.length === 0 && (
                <p className="business-muted">{itemId ? "This isn't shared any more, or it isn't shared with you." : "Nothing shared yet."}</p>
            )}
            {shown?.map((item) => {
                const mine = item.ownerUid === user.uid;
                const canEdit = mine || item.access === "edit";
                return (
                    <article key={item.id} className="shared-item">
                        <header className="shared-item__head">
                            <span className={`shared-badge shared-badge--${item.kind}`}>{item.kind === "task" ? "Task" : "Page"}</span>
                            <strong>{item.title}</strong>
                            <span className="business-muted">
                                {mine ? "You" : item.ownerName} shared with {teamName(item.teamId)} · {item.access === "edit" ? "can edit" : "view only"}
                            </span>
                        </header>

                        {item.task && (
                            <div className="shared-task">
                                <select
                                    aria-label={`Status of ${item.title}`}
                                    value={item.task.status}
                                    disabled={!canEdit}
                                    onChange={(e) => void updateSharedField(business.id, item.id, "task.status", e.target.value, myName)}
                                >
                                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                                </select>
                                {item.task.dueDate && <span className="business-muted">Due {item.task.dueDate}</span>}
                                {item.task.checklist.filter((c) => c.text.trim()).map((c) => (
                                    <label key={c.id} className="shared-check">
                                        <input
                                            type="checkbox"
                                            checked={c.checked}
                                            disabled={!canEdit}
                                            onChange={() => void updateSharedField(business.id, item.id, "task.checklist",
                                                item.task!.checklist.map((x) => (x.id === c.id ? { ...x, checked: !x.checked } : x)), myName)}
                                        />
                                        {c.text}
                                    </label>
                                ))}
                            </div>
                        )}

                        {item.page && (
                            <div className="shared-page">
                                {item.page.blocks.map((b, i) =>
                                    b.type === "divider" ? <hr key={i} /> : (
                                        <div key={i} className="shared-block">
                                            {!mine && item.access === "edit" && (b.type === "text" || b.type === "heading" || b.type === "list") ? (
                                                <textarea
                                                    className={`shared-page__${b.type}`}
                                                    aria-label={`Shared page text ${i + 1}`}
                                                    defaultValue={b.text}
                                                    rows={Math.max(1, b.text.split("\n").length)}
                                                    onBlur={(e) => {
                                                        if (e.target.value === b.text) return;
                                                        // 2026-12-14: the editor's name goes next to the maker's.
                                                        const blocks = item.page!.blocks.map((x, j) => (j === i ? { ...x, text: e.target.value, editedBy: myName } : x));
                                                        void updateSharedField(business.id, item.id, "page.blocks", blocks, myName);
                                                    }}
                                                />
                                            ) : (
                                                <p className={`shared-page__${b.type}`}>{b.text}</p>
                                            )}
                                            {/* 2026-12-14 (Shaq): who made the block, then who changed it. */}
                                            <span className="shared-block__names">
                                                {b.by || item.ownerName}
                                                {b.editedBy && b.editedBy !== (b.by || item.ownerName) && <> · edited by {b.editedBy}</>}
                                            </span>
                                        </div>
                                    ),
                                )}
                            </div>
                        )}

                        {/* 2026-12-13 (Shaq): who made the last change, and when. */}
                        <p className="shared-item__edited business-muted">
                            Last changed by {item.updatedBy === user.uid ? "you" : item.updatedByName || business.employees.find((e) => e.uid === item.updatedBy)?.name || "a teammate"}
                            {" · "}{changedWhen(item)}
                        </p>

                        <button type="button" className="shared-item__comments-toggle" aria-expanded={openComments.has(item.id)} onClick={() => toggleComments(item.id)}>
                            {openComments.has(item.id) ? "Hide comments" : "Comments"}
                        </button>
                        {openComments.has(item.id) && (
                            <CommentThread
                                businessId={business.id}
                                place={{ on: "shared", sharedId: item.id, teamId: item.teamId }}
                                myUid={user.uid}
                                myName={myName}
                                canModerate={canModerate}
                                placeholder={`Comment on ${item.title}…`}
                            />
                        )}

                        {(mine || isOwner) && (
                            <div className="shared-item__actions">
                                {mine && item.kind === "page" && <button onClick={() => refreshPage(item)}>Update from my page</button>}
                                {mine && (
                                    <button onClick={() => void setSharedAccess(business.id, item.id, item.access === "edit" ? "view" : "edit")}>
                                        Make {item.access === "edit" ? "view only" : "editable"}
                                    </button>
                                )}
                                <button onClick={() => void stopSharing(item)}>Stop sharing</button>
                            </div>
                        )}
                    </article>
                );
            })}
        </section>
    );
}

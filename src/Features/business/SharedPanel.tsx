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
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, Share2 } from "lucide-react";
import CreateTaskPopup from "../../Components/CreateTaskPopup";
import { DateField, TimeField } from "../../Components/DateTimeFields";
import { createCalendarDate } from "../Calendar/calendar";
import { loadReminders } from "../../Data/reminders";
import { loadNotebookFolders, loadNotebooks } from "../notes/storage/notebookStorage";
import {
    copyIntoMyNotebook, folderSnapshot, makeFolder, makeNotebook, makePageIn, makeReminder, notebookSnapshot, reminderSnapshot,
} from "./sharedBooks";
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
    type SharedKind,
    SHARED_KIND_LABEL,
} from "./sharedItems";
import { TASK_STATUSES } from "../../Data/tasks";
import { linkMyNotebook, openSharedNotebook, syncSharedNotebooks } from "./sharedNotebookSync";
import CommentThread from "./CommentThread";
import { removeCommentsOn } from "./teamComments";
import { canModerateComments, myCommentName } from "./TeamTalkPanel";
import ExpandToPage from "../../Components/ExpandToPage";
import { loadTrash } from "../../Data/trash";
import { loadCurrentSnapshot, type DeletedCollection } from "../../Services/Snapshot/snapshot";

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
    // 2026-12-19 (Shaq): what you deleted drops off the list at once, while
    // useFollowMine takes it off the shared list for everyone.
    const shown = items?.filter((i) => !(i.ownerUid === user.uid && i.sourceId && sourceIsGone(i))) ?? null;
    return { isOwner, teamIds, teamName, items: shown, allItems: items, error, setError };
}

// 2026-12-16 (Shaq): what you shared follows what you write. When your own
// page, notebook or folder changed since it was shared, the shared copy is
// sent again the next time you open the Team or Shared page.
// 2026-12-19 (Shaq): what you deleted stops being shared. A page, task,
// notebook, folder or reminder you deleted (it's in the Trash, or the sync's
// record of deletions has it) is taken off the shared list, with its
// comments. Only clear deletions count, never "not found on this device",
// so a device that hasn't synced yet can't wipe what's shared.
const DELETED_IN: Record<SharedItem["kind"], DeletedCollection> = {
    page: "pages", task: "tasks", notebook: "notebooks", folder: "notebookFolders", reminder: "reminders",
};
function sourceIsGone(item: SharedItem): boolean {
    const deleted = loadCurrentSnapshot()?.deleted?.[DELETED_IN[item.kind]];
    if (deleted && deleted[item.sourceId] !== undefined) return true;
    return loadTrash().some((t) => t.page.id === item.sourceId || t.notebook?.id === item.sourceId);
}

function useFollowMine(business: BusinessData, user: User, tasks: Task[], items: SharedItem[] | null, myName: string) {
    useEffect(() => {
        if (!items) return;
        const pages = loadPages();
        const notebooks = loadNotebooks();
        let linkNotebook = false;
        for (const item of items) {
            if (item.ownerUid !== user.uid || !item.sourceId) continue;
            if (sourceIsGone(item)) {
                void removeCommentsOn(business.id, item.id, item.teamId)
                    .catch(() => {})
                    .then(() => unshareItem(business.id, item.id))
                    .catch((e) => console.error("[shared] couldn't take a deleted item off", e));
                continue;
            }
            if (item.kind === "page") {
                const p = pages.find((x) => x.id === item.sourceId);
                if (p && (p.updatedAt || "") > item.updatedAt)
                    void updateSharedContent(business.id, item.id, { title: p.title, page: pageSnapshot(p, loadBlocks(), tasks, item.ownerName, item.page) }, myName).catch(() => {});
            } else if (item.kind === "notebook") {
                // 2026-12-21 (Shaq): a shared notebook is matched up on every
                // sync (sharedNotebookSync.ts), never sent over whole, which
                // would undo what others added. One shared before this gets
                // linked now.
                if (notebooks.some((x) => x.id === item.sourceId)) linkNotebook = true;
                linkMyNotebook(item.sourceId, business.id, item.id);
            }
        }
        if (linkNotebook) void syncSharedNotebooks(user.uid);
    // Once per visit and whenever the list changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items?.map((i) => i.id + i.updatedAt).join()]);
}

function changedWhen(item: SharedItem): string {
    return new Date(item.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// The Team page's panel: share something, then one row per shared item.
export default function SharedPanel({ business, user, tasks, onCreateTask, compact = false }: { business: BusinessData; user: User; tasks: Task[]; onCreateTask?: (task: Task) => void; compact?: boolean }) {
    const { isOwner, teamIds, teamName, items, allItems, error, setError } = useShared(business, user);
    useFollowMine(business, user, tasks, allItems, myCommentName(business, user));
    const teamsICanUse = (business.teams ?? []).filter((t) => isOwner || teamIds.includes(t.id));

    // 2026-12-16 (Shaq): start by making something new right here, or by
    // choosing something you already have. Pages, tasks, reminders, whole
    // notebooks and folders.
    const [mode, setMode] = useState<"create" | "choose">("create");
    const [kind, setKind] = useState<SharedKind>("page");
    const [sourceId, setSourceId] = useState("");
    const [newTitle, setNewTitle] = useState("");
    const [newDay, setNewDay] = useState(() => createCalendarDate(new Date()));
    const [newTime, setNewTime] = useState("09:00");
    const [makingTask, setMakingTask] = useState(false);
    const [teamId, setTeamId] = useState("");
    const [access, setAccess] = useState<SharedAccess>("edit");
    const myName = myCommentName(business, user);
    const navigate = useNavigate();
    const [listsVersion, setListsVersion] = useState(0);
    const pages = useMemo(() => loadPages().filter((p) => p.title.trim()), [listsVersion]);
    const notebooks = useMemo(() => loadNotebooks(), [listsVersion]);
    const folders = useMemo(() => loadNotebookFolders(), [listsVersion]);
    const reminders = useMemo(() => loadReminders(), [listsVersion]);

    // Shares one thing you have; returns the shared item's id.
    async function shareThing(thingKind: SharedKind, id: string): Promise<string | null> {
        const base = { kind: thingKind, sourceId: id, ownerName: myName, teamId, access, task: null, page: null };
        if (thingKind === "task") {
            const t = tasks.find((x) => x.id === id);
            return t ? shareItem(business.id, { ...base, title: t.title || "Untitled task", task: taskSnapshot(t) }) : null;
        }
        if (thingKind === "page") {
            const p = loadPages().find((x) => x.id === id);
            return p ? shareItem(business.id, { ...base, title: p.title || "Untitled page", page: pageSnapshot(p, loadBlocks(), tasks, myName) }) : null;
        }
        if (thingKind === "reminder") {
            const rem = loadReminders().find((x) => x.id === id);
            return rem ? shareItem(business.id, { ...base, title: rem.title || "Reminder", reminder: reminderSnapshot(rem) }) : null;
        }
        if (thingKind === "notebook") {
            const n = loadNotebooks().find((x) => x.id === id);
            if (!n) return null;
            const itemId = await shareItem(business.id, { ...base, title: n.title || "Untitled notebook", book: notebookSnapshot(n, tasks, myName) });
            // 2026-12-21 (Shaq): your notebook is the shared one from now on;
            // every sync matches it up with the team's copy.
            linkMyNotebook(n.id, business.id, itemId);
            void syncSharedNotebooks(user.uid);
            return itemId;
        }
        const f = loadNotebookFolders().find((x) => x.id === id);
        return f ? shareItem(business.id, { ...base, title: f.title || "Untitled folder", book: folderSnapshot(f, tasks, myName) }) : null;
    }

    async function share() {
        if (!sourceId) return;
        // 2026-12-14: the choice clears at once, so you can pick the next
        // thing while this one is still on its way (it used to clear when
        // the save came back and wipe what you'd picked since).
        const id = sourceId;
        setSourceId("");
        setError("");
        try {
            await shareThing(kind, id);
        } catch (e) {
            console.error("[shared] share failed", e);
            setError("Couldn't share that. You can only share with teams you're in.");
        }
    }

    // 2026-12-16 (Shaq): the editor opens right away; the share finishes
    // on its own (a slow connection used to hold you on the Team page).
    function shareInBackground(k: SharedKind, id: string) {
        shareThing(k, id).catch((e) => console.error("[shared] share failed", e));
    }

    // 2026-12-16 (Shaq): make it, share it, then open it where it's made:
    // a page or notebook in the full editor, a reminder on your calendar.
    async function create() {
        setError("");
        if (kind === "task") { setMakingTask(true); return; }
        try {
            if (kind === "page") {
                const page = makePageIn(business.name, newTitle.trim(), user.uid);
                shareInBackground("page", page.id);
                navigate(`/notebook?pageId=${encodeURIComponent(page.id)}`);
            } else if (kind === "notebook") {
                const { notebook, page } = makeNotebook(newTitle.trim(), user.uid);
                shareInBackground("notebook", notebook.id);
                navigate(`/notebook?pageId=${encodeURIComponent(page.id)}`);
            } else if (kind === "folder") {
                const { folder, page } = makeFolder(newTitle.trim(), user.uid);
                shareInBackground("folder", folder.id);
                navigate(`/notebook?pageId=${encodeURIComponent(page.id)}`);
            } else {
                const rem = makeReminder(newTitle.trim(), newDay, newTime, user.uid);
                await shareThing("reminder", rem.id);
            }
            setNewTitle("");
            setListsVersion((v) => v + 1);
        } catch (e) {
            console.error("[shared] create failed", e);
            setError("Couldn't make and share that. Check your connection.");
        }
    }

    const choices: { id: string; label: string }[] =
        kind === "task" ? tasks.map((t) => ({ id: t.id, label: t.title || "Untitled task" }))
        : kind === "page" ? pages.map((p) => ({ id: p.id, label: p.title }))
        : kind === "reminder" ? reminders.map((x) => ({ id: x.id, label: `${x.title} (${x.day})` }))
        : kind === "notebook" ? notebooks.map((n) => ({ id: n.id, label: n.title || "Untitled notebook" }))
        : folders.map((f) => ({ id: f.id, label: f.title || "Untitled folder" }));

    return (
        <section className={`glass-panel business-panel shared-panel${compact ? "" : " has-expand"}`}>
            {/* 2026-12-16 (Shaq, round 18): Expand opens the full Shared page. */}
            {!compact && <ExpandToPage to="/business/shared" what="Files" />}
            <h2 className="teams-section-title"><Share2 size={16} aria-hidden="true" /> {compact ? "Make or share something" : `Files in ${business.name || "this team"}`}</h2>

            <div className="shared-mode" role="group" aria-label="Make or choose">
                <button type="button" aria-pressed={mode === "create"} className={mode === "create" ? "btn-primary" : undefined} onClick={() => setMode("create")}>Create new</button>
                <button type="button" aria-pressed={mode === "choose"} className={mode === "choose" ? "btn-primary" : undefined} onClick={() => setMode("choose")}>Choose one I have</button>
            </div>
            <div className="shared-form">
                <select aria-label="What" value={kind} onChange={(e) => { setKind(e.target.value as SharedKind); setSourceId(""); }}>
                    <option value="page">A page</option>
                    <option value="task">A task</option>
                    <option value="reminder">A reminder</option>
                    <option value="notebook">A notebook</option>
                    <option value="folder">A folder</option>
                </select>
                {mode === "choose" ? (
                    <select aria-label="Which one" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                        <option value="">Choose…</option>
                        {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                ) : kind !== "task" && (
                    <input
                        className="shared-form__title"
                        aria-label="Name"
                        placeholder={kind === "reminder" ? "What should it say?" : `Name the ${SHARED_KIND_LABEL[kind].toLowerCase()}`}
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") void create(); }}
                    />
                )}
                {mode === "create" && kind === "reminder" && (
                    <span className="shared-form__when">
                        <DateField label="Day" value={newDay} onChange={setNewDay} />
                        <TimeField label="Time" value={newTime} onChange={setNewTime} />
                    </span>
                )}
                <select aria-label="Share with" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
                    <option value="">Everyone here</option>
                    {teamsICanUse.map((t) => <option key={t.id} value={t.id}>Team: {t.name}</option>)}
                </select>
                <select aria-label="They can" value={access} onChange={(e) => setAccess(e.target.value as SharedAccess)}>
                    <option value="edit">Can edit</option>
                    <option value="view">Can view</option>
                </select>
                {mode === "choose"
                    ? <button className="btn-primary" disabled={!sourceId} onClick={share}>Share</button>
                    : <button className="btn-primary" onClick={() => void create()}>{kind === "task" ? "Make a task…" : "Create and share"}</button>}
            </div>
            {mode === "create" && (
                <p className="business-muted shared-form__hint">
                    {kind === "page" && "Opens in the full editor. It also lives in your notebook \"Shared in " + (business.name || "my team") + "\"."}
                    {kind === "notebook" && "A new notebook with its first page, open in the full editor."}
                    {kind === "folder" && "A new folder with a notebook inside, open in the full editor."}
                    {kind === "task" && "Opens the task form; the task goes on your Task List and is shared here."}
                    {kind === "reminder" && "Goes on your Calendar and rings at that time; everyone it's shared with can add it to theirs."}
                </p>
            )}
            {makingTask && (
                <CreateTaskPopup
                    onClose={() => setMakingTask(false)}
                    onCreate={(task: Task) => {
                        setMakingTask(false);
                        onCreateTask?.(task);
                        const id = task.id;
                        void shareItem(business.id, { kind: "task", sourceId: id, ownerName: myName, teamId, access, title: task.title || "Untitled task", task: taskSnapshot(task), page: null })
                            .catch((e) => { console.error("[shared] share failed", e); setError("Couldn't share that task."); });
                    }}
                />
            )}
            {error && <p className="reminders-warn">{error}</p>}

            {/* 2026-12-16: on the Shared page the list below shows everything. */}
            {!compact && (<>
            {items === null && <p className="business-muted">Loading…</p>}
            {items?.length === 0 && <p className="business-muted">Nothing shared yet.</p>}
            {!!items?.length && (
                <ul className="shared-rows">
                    {items.map((item) => (
                        <li key={item.id} className="shared-row">
                            <Link to={`/business/shared/${item.id}`} className="shared-row__link">
                                <span className={`shared-badge shared-badge--${item.kind}`}>{SHARED_KIND_LABEL[item.kind] ?? "Item"}</span>
                                <strong>{item.title}</strong>
                                {item.task && <span className="shared-row__status">{item.task.status}</span>}
                                {item.reminder && <span className="shared-row__status">{whenLabel(item.reminder.day, item.reminder.time)}</span>}
                                {item.book && <span className="shared-row__status">{pageCount(item.book)}</span>}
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
            {!!items?.length && <Link to="/business/shared" className="shared-panel__all">See all files</Link>}
            </>)}
        </section>
    );
}

// 2026-12-16 (Shaq): "Wed, Dec 16 at 9:00 AM" instead of "2026-12-16 09:00".
function whenLabel(day: string, time?: string): string {
    const [y, m, d] = day.split("-").map(Number);
    if (!y || !m || !d) return day;
    const date = new Date(y, m - 1, d);
    const dayText = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    if (!time) return `${dayText} (all day)`;
    const [h, min] = time.split(":").map(Number);
    date.setHours(h || 0, min || 0);
    return `${dayText} at ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

// 2026-12-16 (Shaq): "1 page", "3 pages".
function pageCount(book: { sections: { pages: unknown[] }[] }): string {
    const n = book.sections.reduce((sum, sec) => sum + sec.pages.length, 0);
    return n === 1 ? "1 page" : `${n} pages`;
}

// The full page: one shared item (itemId), or everything shared.
export function SharedFullPage({ business, user, tasks, itemId }: { business: BusinessData; user: User; tasks: Task[]; itemId?: string }) {
    const { isOwner, teamName, items, allItems, error } = useShared(business, user);
    const myName = myCommentName(business, user);
    useFollowMine(business, user, tasks, allItems, myName);
    const navigate = useNavigate();
    const [note, setNote] = useState("");
    // 2026-12-16 (Shaq): pull what's shared into your own notebooks.
    async function takeIntoMyNotebook(item: SharedItem) {
        // 2026-12-21 (Shaq): a shared notebook opens as your ONE copy of it,
        // kept current on every sync, instead of a new frozen copy each time.
        if (item.kind === "notebook") {
            const first = await openSharedNotebook(item, business.id, user.uid);
            navigate(first ? `/notebook?pageId=${encodeURIComponent(first)}` : "/notebook");
            return;
        }
        const list = item.page ? [{ title: item.title, blocks: item.page.blocks }]
            : item.book ? item.book.sections.flatMap((sec) => sec.pages) : [];
        const first = copyIntoMyNotebook(item.book ? item.title : `${item.title} (from ${business.name || "my team"})`, list, user.uid);
        if (first) navigate(`/notebook?pageId=${encodeURIComponent(first)}`);
    }
    function addReminderToMine(item: SharedItem) {
        if (!item.reminder) return;
        makeReminder(item.reminder.text, item.reminder.day, item.reminder.time, user.uid);
        setNote(`"${item.reminder.text}" is on your Calendar now.`);
    }
    function refreshMine(item: SharedItem) {
        if (item.kind === "notebook") {
            linkMyNotebook(item.sourceId, business.id, item.id);
            void syncSharedNotebooks(user.uid);
        } else if (item.kind === "folder") {
            const f = loadNotebookFolders().find((x) => x.id === item.sourceId);
            if (f) void updateSharedContent(business.id, item.id, { title: f.title, book: folderSnapshot(f, tasks, item.ownerName) }, myName);
        } else if (item.kind === "reminder") {
            const rem = loadReminders().find((x) => x.id === item.sourceId);
            if (rem) void updateSharedContent(business.id, item.id, { title: rem.title, reminder: reminderSnapshot(rem) }, myName);
        }
    }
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
                {itemId && <Link to="/business/shared">All files</Link>}
            </nav>
            {!itemId && <h2 className="teams-section-title"><Share2 size={16} aria-hidden="true" /> All files in {business.name || "this team"}</h2>}
            {error && <p className="reminders-warn">{error}</p>}
            {note && <p className="business-muted" role="status">{note}</p>}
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
                            <span className={`shared-badge shared-badge--${item.kind}`}>{SHARED_KIND_LABEL[item.kind] ?? "Item"}</span>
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

                        {/* 2026-12-16 (Shaq): a shared reminder, and a shared notebook or folder. */}
                        {item.reminder && (
                            <div className="shared-reminder">
                                <p><b>{item.reminder.text}</b></p>
                                <p className="business-muted">
                                    {whenLabel(item.reminder.day, item.reminder.time)}
                                    {item.reminder.repeat && item.reminder.repeat !== "none" ? ` · repeats ${item.reminder.repeat}` : ""}
                                </p>
                                {!mine && <button type="button" onClick={() => addReminderToMine(item)}>Add it to my calendar</button>}
                            </div>
                        )}
                        {item.book && (
                            <div className="shared-book">
                                {item.book.sections.map((sec, si) => (
                                    <div key={si} className="shared-book__section">
                                        {item.kind === "folder" && <h3 className="shared-book__notebook"><BookOpen size={14} aria-hidden="true" /> {sec.title}</h3>}
                                        {sec.pages.length === 0 && <p className="business-muted">No pages yet.</p>}
                                        {sec.pages.map((pg, pi) => (
                                            <details key={pi} className="shared-book__page" open={si === 0 && pi === 0}>
                                                <summary>{pg.title}</summary>
                                                {pg.blocks.length === 0 && <p className="business-muted">This page is empty.</p>}
                                                {pg.blocks.map((b, bi) => b.type === "divider" ? <hr key={bi} /> : <p key={bi} className={`shared-page__${b.type}`}>{b.text}</p>)}
                                            </details>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        )}
                        {(item.page || item.book) && (
                            <div className="shared-item__actions">
                                {mine && item.sourceId && (item.kind === "page" || item.kind === "notebook" || item.kind === "folder") && (
                                    <button type="button" onClick={() => {
                                        const pageId = item.kind === "page" ? item.sourceId
                                            : loadPages().find((x) => x.notebookId === item.sourceId || loadNotebooks().some((n) => n.folderId === item.sourceId && n.id === x.notebookId))?.id;
                                        navigate(pageId ? `/notebook?pageId=${encodeURIComponent(pageId)}` : "/notebook");
                                    }}>Open in the full editor</button>
                                )}
                                {!mine && <button type="button" onClick={() => void takeIntoMyNotebook(item)}>
                                    {item.kind === "notebook" ? "Open in my notebooks" : "Save a copy in my notebooks"}
                                </button>}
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
                                {mine && (item.kind === "notebook" || item.kind === "folder" || item.kind === "reminder") && <button onClick={() => refreshMine(item)}>{item.kind === "notebook" ? "Sync now" : "Update from mine"}</button>}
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

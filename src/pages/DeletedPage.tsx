// ======================================================
// ★★★★★ CHANGED 11/06/2026 ★★★★★ — NEW FILE.
// DeletedPage.tsx
// ------------------------------------------------------
// Settings > Deleted.
// Two panels:
//   - Recently deleted: items in the Snapshot's deleted record
//     that still have a saved copy in the daily history. Restore
//     one, a group, or everything.
//   - Daily snapshots: one saved copy per day. "Restore missing"
//     brings back everything in that day's snapshot that the
//     current data doesn't have.
//
// After a successful restore the page reloads, because the app keeps
// tasks in memory (MainLayout) and would otherwise overwrite the
// restored tasks the next time one is edited.
// ======================================================
import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import {
    loadCurrentSnapshot,
    DELETED_RETENTION_DAYS,
} from "../Services/Snapshot/snapshot";
import {
    findDeletedItems,
    findLostCompletions,
    listHistory,
    type LostCompletion,
    type DeletedMatch,
    type HistorySummary,
} from "../Services/Snapshot/syncHistory";
import {
    autoSync,
    restoreDeletedItems,
    restoreFromHistory,
} from "../Services/Snapshot/syncManager";
import { loadTasks, saveTasks } from "../Data/taskStorage";
import { loadTrash, putBackFromTrash, removeFromTrash, TRASH_DAYS, type TrashEntry } from "../Data/trash";
import { auth } from "../Services/firebase/config";

// Carries the success message across the reload.
const RESTORE_MESSAGE_KEY = "deletedPageMessage";

const GROUP_ORDER: { key: string; label: string }[] = [
    { key: "tasks", label: "Tasks" },
    { key: "notebookFolders", label: "Notebook folders" },
    { key: "notebooks", label: "Notebooks" },
    { key: "pages", label: "Pages" },
    { key: "blocks", label: "Blocks" },
    { key: "journeyFolders", label: "Journey folders" },
    { key: "journeys", label: "Journeys" },
    { key: "invoices", label: "Invoices" },
    { key: "comments", label: "Comments" },
    { key: "commentLikes", label: "Comment likes" },
    // 2026-11-28
    { key: "knowledgeLinks", label: "Knowledge links" },
    { key: "knowledgeNodePages", label: "Pages on nodes" },
    // 2026-12-12
    { key: "reminders", label: "Reminders" },
    // 2026-12-14
    { key: "dayBlocks", label: "Calendar hour blocks" },
];

// Best available name for an item. Falls back to its ID.
function itemLabel(match: DeletedMatch): string {
    const item = match.item as Record<string, unknown> | null;

    if (!item) {
        return match.id;
    }

    for (const key of ["title", "name", "invoiceNumber", "content", "text"]) {
        const value = item[key];

        if (typeof value === "string" && value.trim() !== "") {
            return value.length > 80 ? value.slice(0, 80) + "…" : value;
        }
    }

    return match.id;
}

function daysLeft(deletedAt: string, keepDays: number = DELETED_RETENTION_DAYS): number {
    const ageDays =
        (Date.now() - Date.parse(deletedAt)) / (24 * 60 * 60 * 1000);

    return Math.max(0, Math.ceil(keepDays - ageDays));
}

function formatDate(iso: string): string {
    const date = new Date(iso);

    return isNaN(date.getTime()) ? iso : date.toLocaleString();
}

function countsLine(counts: Record<string, number>): string {
    return [
        `Tasks ${counts.tasks ?? 0}`,
        `Notebooks ${counts.notebooks ?? 0}`,
        `Pages ${counts.pages ?? 0}`,
        `Blocks ${counts.blocks ?? 0}`,
        `Journeys ${counts.journeys ?? 0}`,
    ].join(" · ");
}

// Remember the message, then reload so the app re-reads restored storage.
function finishRestore(message: string): void {
    try {
        sessionStorage.setItem(RESTORE_MESSAGE_KEY, message);
    } catch {
        // The message is only a courtesy; the reload still happens.
    }

    window.location.reload();
}

export default function DeletedPage() {
    const navigate = useNavigate();

    const [userId, setUserId] = useState<string | null>(null);
    const [matches, setMatches] = useState<DeletedMatch[]>([]);
    const [history, setHistory] = useState<HistorySummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    // 2026-12-12: completed tasks the old sync opened again.
    const [lost, setLost] = useState<LostCompletion[] | null>(null);
    const [lostPicks, setLostPicks] = useState<Set<string>>(new Set());

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const current = loadCurrentSnapshot();

            if (!current) {
                setMatches([]);
                setHistory([]);
                return;
            }

            setUserId(current.userId);

            setHistory(
                await listHistory(current.userId)
            );

            setMatches(
                await findDeletedItems(
                    current.userId,
                    current
                )
            );
        } catch (loadError) {
            console.error("[deleted] Failed to load:", loadError);
            setError("Could not load saved data. Try again in a moment.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Show the message left by a restore that just reloaded the page.
        try {
            const saved = sessionStorage.getItem(RESTORE_MESSAGE_KEY);

            if (saved) {
                sessionStorage.removeItem(RESTORE_MESSAGE_KEY);
                setMessage(saved);
            }
        } catch {
            // Nothing to show.
        }

        void load();
    }, [load]);

    async function restoreItems(list: DeletedMatch[]) {
        if (!userId || list.length === 0) {
            return;
        }

        setBusy(true);
        setMessage(null);
        setError(null);

        try {
            const result =
                await restoreDeletedItems(userId, list);

            finishRestore(`Restored ${result.restoredCount} item(s).`);
        } catch (restoreError) {
            console.error("[deleted] Restore failed:", restoreError);
            setError("Restore failed. Nothing was changed.");
            setBusy(false);
        }
    }

    async function restoreSnapshot(historyId: string) {
        if (!userId) {
            return;
        }

        setBusy(true);
        setMessage(null);
        setError(null);

        try {
            const result =
                await restoreFromHistory(userId, historyId);

            if (result.restoredCount === 0) {
                setMessage("Nothing was missing from that snapshot.");
                setBusy(false);
                return;
            }

            finishRestore(
                `Restored ${result.restoredCount} item(s) from the ${historyId} snapshot.`
            );
        } catch (restoreError) {
            console.error("[deleted] Snapshot restore failed:", restoreError);
            setError("Restore failed. Nothing was changed.");
            setBusy(false);
        }
    }

    // 2026-12-12 — Looks through the daily snapshots (newest first) for
    // tasks that were completed there but are open now.
    async function findLost() {
        if (!userId) {
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const found =
                await findLostCompletions(userId, loadTasks(), history.map(entry => entry.id));

            setLost(found);
            setLostPicks(new Set(found.map(entry => entry.restored.id)));
        } catch (findError) {
            console.error("[deleted] Completion check failed:", findError);
            setError("Could not read the snapshots. Try again in a moment.");
        } finally {
            setBusy(false);
        }
    }

    // Puts the picked tasks back to completed, then syncs. Only those
    // tasks change; nothing is deleted.
    async function bringBackLost() {
        if (!userId || !lost) {
            return;
        }

        const picked = new Map(
            lost
                .filter(entry => lostPicks.has(entry.restored.id))
                .map(entry => [entry.restored.id, entry.restored] as const)
        );

        setBusy(true);
        saveTasks(loadTasks().map(task => picked.get(task.id) ?? task));
        await autoSync(userId);
        finishRestore(`Marked ${picked.size} task(s) completed again.`);
    }

    const recoverable = matches.filter(match => match.item !== null);
    const unrecoverableCount = matches.length - recoverable.length;

    return (
        <div>
            {/* Back button */}
            <button
                onClick={() => navigate("/settings")}
                style={{
                    background: "transparent", border: "none",
                    color: "var(--text-faint)", fontSize: "13px",
                    cursor: "pointer", padding: "0 0 18px 0",
                    display: "flex", alignItems: "center", gap: "6px", boxShadow: "none",
                }}
            >
                ‹ Back to Settings
            </button>

            <h1>Deleted</h1>

            {loading && (
                <p style={{ color: "var(--text-faint)", fontSize: "13px" }}>Loading…</p>
            )}

            {error && (
                <p style={{ color: "var(--text-base)", fontSize: "13px" }}>{error}</p>
            )}

            {message && (
                <p style={{ color: "var(--text-base)", fontSize: "13px" }}>{message}</p>
            )}

            {/* 2026-12-16 (Shaq, round 17): the Trash. */}
            <TrashPanel />

            {/* ── Recently deleted ─────────────────────────────────────── */}
            <div className="glass-panel" style={{ padding: "20px", marginTop: "20px", maxWidth: "600px" }}>
                <h2>Recently deleted</h2>
                <hr />

                <p style={{ margin: "0 0 12px", fontSize: "12px", color: "var(--text-faint)" }}>
                    Deletions are remembered for {DELETED_RETENTION_DAYS} days.
                    Restoring an item brings it back on all your devices.
                </p>

                {!loading && recoverable.length === 0 && (
                    <p style={{ color: "var(--text-faint)", fontSize: "13px" }}>
                        Nothing to restore.
                    </p>
                )}

                {!loading && recoverable.length > 0 && (
                    <button
                        disabled={busy}
                        onClick={() => void restoreItems(recoverable)}
                        style={{ marginBottom: "14px" }}
                    >
                        Restore everything ({recoverable.length})
                    </button>
                )}

                {GROUP_ORDER.map(group => {
                    const items = recoverable.filter(
                        match => match.collection === group.key
                    );

                    if (items.length === 0) {
                        return null;
                    }

                    return (
                        <details key={group.key} style={{ marginBottom: "10px" }}>
                            <summary style={{ cursor: "pointer", color: "var(--text-base)", fontSize: "13px" }}>
                                {group.label} ({items.length})
                            </summary>

                            <div style={{ margin: "8px 0 8px 12px" }}>
                                <button
                                    disabled={busy}
                                    onClick={() => void restoreItems(items)}
                                    style={{ marginBottom: "8px" }}
                                >
                                    Restore all {group.label.toLowerCase()}
                                </button>

                                {items.map(match => (
                                    <div
                                        key={`${match.collection}:${match.id}`}
                                        style={{
                                            display: "flex", alignItems: "center",
                                            justifyContent: "space-between", gap: "12px",
                                            padding: "6px 0",
                                        }}
                                    >
                                        <div style={{ minWidth: 0 }}>
                                            <p style={{ margin: 0, color: "var(--text-base)", fontSize: "13px" }}>
                                                {itemLabel(match)}
                                            </p>
                                            <p style={{ margin: "2px 0 0", fontSize: "11px", color: "var(--text-faint)" }}>
                                                Deleted {formatDate(match.deletedAt)} · {daysLeft(match.deletedAt)} day(s) left
                                            </p>
                                        </div>

                                        <button
                                            disabled={busy}
                                            title="Restore"
                                            onClick={() => void restoreItems([match])}
                                            style={{ flexShrink: 0 }}
                                        >
                                            ↩
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </details>
                    );
                })}

                {!loading && unrecoverableCount > 0 && (
                    <p style={{ margin: "14px 0 0", fontSize: "11px", color: "var(--text-faint)" }}>
                        {unrecoverableCount} deleted item(s) have no saved copy in the daily snapshots and can't be restored from here.
                    </p>
                )}
            </div>

            {/* ── Completed tasks that came back (2026-12-12) ──────────── */}
            <div className="glass-panel" style={{ padding: "20px", marginTop: "20px", maxWidth: "600px" }}>
                <h2>Completed tasks that came back</h2>
                <hr />

                <p style={{ margin: "0 0 12px", fontSize: "12px", color: "var(--text-faint)" }}>
                    Finds tasks that were completed in a daily snapshot but are open
                    again now. Each one goes back to completed with its checks and the
                    day it was completed. Nothing is deleted.
                </p>

                {lost === null && (
                    <button disabled={busy || history.length === 0} onClick={() => void findLost()}>
                        Look for them
                    </button>
                )}

                {lost !== null && lost.length === 0 && (
                    <p style={{ color: "var(--text-faint)", fontSize: "13px" }}>
                        None found. Every completed task is still completed.
                    </p>
                )}

                {lost !== null && lost.length > 0 && (
                    <>
                        {lost.map(entry => (
                            <label key={entry.restored.id} className="deleted-lost-row">
                                <input
                                    type="checkbox"
                                    checked={lostPicks.has(entry.restored.id)}
                                    onChange={() => setLostPicks(current => {
                                        const next = new Set(current);
                                        if (next.has(entry.restored.id)) next.delete(entry.restored.id);
                                        else next.add(entry.restored.id);
                                        return next;
                                    })}
                                />
                                <span>{entry.restored.title || "Untitled task"}</span>
                                <small>completed {entry.restored.dueDate}</small>
                            </label>
                        ))}

                        <button
                            disabled={busy || lostPicks.size === 0}
                            onClick={() => void bringBackLost()}
                            style={{ marginTop: "10px" }}
                        >
                            Mark {lostPicks.size} completed again
                        </button>
                    </>
                )}
            </div>

            {/* ── Daily snapshots ──────────────────────────────────────── */}
            <div className="glass-panel" style={{ padding: "20px", marginTop: "20px", maxWidth: "600px" }}>
                <h2>Daily snapshots</h2>
                <hr />

                <p style={{ margin: "0 0 12px", fontSize: "12px", color: "var(--text-faint)" }}>
                    One copy is saved each day, taken before that day's first sync.
                    "Restore missing" adds back everything in a snapshot that your
                    current data doesn't have, including items you deleted on purpose.
                </p>

                {!loading && history.length === 0 && (
                    <p style={{ color: "var(--text-faint)", fontSize: "13px" }}>
                        No snapshots saved yet.
                    </p>
                )}

                {history.map(entry => (
                    <div
                        key={entry.id}
                        style={{
                            display: "flex", alignItems: "center",
                            justifyContent: "space-between", gap: "12px",
                            padding: "8px 0",
                        }}
                    >
                        <div style={{ minWidth: 0 }}>
                            <p style={{ margin: 0, color: "var(--text-base)", fontSize: "13px" }}>
                                {entry.id}
                            </p>
                            <p style={{ margin: "2px 0 0", fontSize: "11px", color: "var(--text-faint)" }}>
                                Saved {formatDate(entry.savedAt)} · {countsLine(entry.counts)}
                            </p>
                        </div>

                        <button
                            disabled={busy}
                            onClick={() => void restoreSnapshot(entry.id)}
                            style={{ flexShrink: 0 }}
                        >
                            Restore missing
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ── Trash (2026-12-16, Shaq, round 17) ──────────────────────────────────
// Pages you deleted, kept whole for 30 days. "Put it back" returns the page
// to its notebook (and the notebook too, if it was deleted with it).
function TrashPanel() {
    const [entries, setEntries] = useState<TrashEntry[]>(() => loadTrash());
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState("");

    async function putBack(entry: TrashEntry) {
        setBusy(true);
        setNote("");
        try {
            const where = await putBackFromTrash(entry, auth.currentUser?.uid ?? null);
            finishRestore(`"${entry.title}" is back in ${where}.`);
        } catch (error) {
            console.error("[trash] put back failed", error);
            setNote(error instanceof Error ? error.message : "Couldn't put it back. Try again.");
            setBusy(false);
        }
    }

    function forget(entry: TrashEntry) {
        removeFromTrash(entry.id);
        setEntries(loadTrash());
    }

    return (
        <div id="trash" className="glass-panel" style={{ padding: "20px", marginTop: "20px", maxWidth: "600px" }}>
            <h2>Trash</h2>
            <hr />
            <p style={{ margin: "0 0 12px", fontSize: "12px", color: "var(--text-faint)" }}>
                Pages you delete stay here for {TRASH_DAYS} days. Put one back and it returns to its notebook.
            </p>
            {note && <p style={{ color: "var(--text-base)", fontSize: "13px" }}>{note}</p>}
            {entries.length === 0 && (
                <p style={{ color: "var(--text-faint)", fontSize: "13px" }}>The Trash is empty.</p>
            )}
            {entries.map((entry) => (
                <div
                    key={entry.id}
                    style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "6px 0" }}
                >
                    <div style={{ minWidth: 0 }}>
                        <p style={{ margin: 0, color: "var(--text-base)", fontSize: "13px" }}>{entry.title}</p>
                        <p style={{ margin: "2px 0 0", fontSize: "11px", color: "var(--text-faint)" }}>
                            From {entry.notebookTitle}{entry.notebook ? " (deleted with it)" : ""} · deleted {formatDate(entry.deletedAt)} · {daysLeft(entry.deletedAt, TRASH_DAYS)} day(s) left
                        </p>
                    </div>
                    <span style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                        <button disabled={busy} onClick={() => void putBack(entry)}>Put it back</button>
                        <button disabled={busy} onClick={() => forget(entry)} title="Remove it from the Trash for good">Delete forever</button>
                    </span>
                </div>
            ))}
        </div>
    );
}

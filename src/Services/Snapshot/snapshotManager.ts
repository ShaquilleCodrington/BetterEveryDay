import {
    loadCurrentSnapshot,
    updateCurrentSnapshot,
    saveCurrentSnapshot,
    type Snapshot, pruneDeleted,
    createSnapshot, mergeDeleted,
    normalizeSnapshot, normalizeDeleted,
    
} from "./snapshot";

import {
    loadTasks,
    saveTasks,
} from "../../Data/taskStorage";
import {
    saveProfile,
} from "../../Data/profileStorage";
import {
    loadNotebooks,
    saveNotebooks,
    loadNotebookFolders,
    saveNotebookFolders,
    loadPages,
    savePages,
    loadBlocks,
    saveBlocks,
} from "../../Features/notes/storage/notebookStorage";

import {
    loadJourneys,
    saveJourneys,
    loadJourneyFolders,
    saveJourneyFolders,
} from "../../Features/journey/Storage/journeyStorage";

// 10/09/2026 — Adjust this path to match your folders.
import {
    getInvoices,
    saveInvoices,
} from "../../Features/invoice/invoiceStorage";

// 11/05/2026 — Adjust this path to match your folders.
import {
    loadComments,
    saveComments,
    loadCommentLikes,
    saveCommentLikes,
} from "../../Features/feedback/storage/commentStorage";

// 2026-11-28
import {
    loadNodes, saveNodes,
    loadLinks, saveLinks,
    loadNodePages, saveNodePages,
    loadMentions, saveMentions,
} from "../../Features/notes/storage/knowledgeStorage";
import { pickTaskCopy, type Task } from "../../Data/tasks";
import { loadReminders, saveReminders } from "../../Data/reminders";
import { loadDayBlocks, saveDayBlocks } from "../../Data/dayBlocks";
import { nodeIdsOnPages } from "../../Features/notes/utils/knowledgeRules";
// 2026-12-09: a solo business travels with your snapshot.
import type { BusinessData } from "../../Features/business/types";
import { adoptTeamBusiness, loadBusiness, loadParkedSolo, saveBusinessAsIs, saveParkedSolo } from "../../Features/business/businessStorage";
// 2026-12-14: your own budget.
import { loadPersonalMoney, savePersonalMoney } from "../../Features/business/personalMoney";

export interface ReconcileOptions {
    baseline?: unknown;
}


// 2026-08-25 — Rebuild the current Snapshot from the latest local state, save it locally, and hand it to the Sync Manager.
export async function processCurrentSnapshot(userId?: string): Promise<Snapshot | null>
{
    let currentSnapshot = loadCurrentSnapshot();

    if (!currentSnapshot)
    {
        if (!userId) {
            return null;
        }

        const newSnapshot =
            await createSnapshot(userId);

        saveCurrentSnapshot(
            newSnapshot
        );

        return newSnapshot;
    }

   // Never allow a Snapshot belonging to another account
// to be reassigned to the currently authenticated user.
if (currentSnapshot.userId !== userId) {
    throw new Error(
        "[Continuity] Account mismatch. Local Snapshot belongs to another user."
    );
}

currentSnapshot =
    normalizeSnapshot(
        currentSnapshot,
        userId
    );

    const updatedSnapshot =
        await updateCurrentSnapshot(currentSnapshot);

    updatedSnapshot.updatedAt = new Date().toISOString();

    updatedSnapshot.deleted =
        pruneDeleted(updatedSnapshot.deleted);

    saveCurrentSnapshot(updatedSnapshot);

    return updatedSnapshot;
}


// 2026-08-23 — Explicitly capture the latest local state and signal the Sync Manager.
export async function explicitSave(userId: string): Promise<Snapshot | null>
{
    return processCurrentSnapshot(userId);
}


// 2026-08-23 — Capture the latest local state when the application is closing and signal the Sync Manager.
export async function applicationClosing(userId: string): Promise<Snapshot | null>
{
    return processCurrentSnapshot(userId);
}


// ★★★★★ CHANGED 10/25/2026 ★★★★★ — REWRITTEN.
// One generic reconcile for every collection (journeys pass journeyId as
// the key). Rules:
//   - In the deleted record: dropped, always. Deletion is intentional and
//     permanent, so it beats any edit and any copy on the other side.
//   - On both sides: newest updatedAt wins.
//   - On one side only: kept.
// 2026-12-12: pick (optional) chooses between two copies of one item.
// Tasks pass pickTaskCopy, so a completed task is never undone by an
// older copy. Everything else keeps "newest updatedAt wins".
function reconcileCollection<T extends { updatedAt?: string }>(
    localItems: T[],
    cloudItems: T[],
    deletedIds: Record<string, string>,
    getId: (item: T) => string,
    pick?: (local: T, cloud: T) => T
): T[] {
    const localById = new Map(
        localItems.map(item => [getId(item), item] as const)
    );

    const cloudById = new Map(
        cloudItems.map(item => [getId(item), item] as const)
    );

    const allIds = new Set([
        ...localById.keys(),
        ...cloudById.keys(),
    ]);

    const resolvedItems: T[] = [];

    for (const id of allIds) {
        if (deletedIds[id] !== undefined) {
            continue;
        }

        const localItem = localById.get(id);
        const cloudItem = cloudById.get(id);

        if (localItem && cloudItem && pick) {
            const kept = pick(localItem, cloudItem);
            resolvedItems.push(
                kept === localItem
                    ? keepLatestVisibility(localItem, cloudItem)
                    : keepLatestVisibility(cloudItem, localItem)
            );
            continue;
        }

        if (localItem && cloudItem) {
            const localTime = localItem.updatedAt ?? "";
            const cloudTime = cloudItem.updatedAt ?? "";

            resolvedItems.push(
                localTime >= cloudTime
                    // 2026-11-28
                    ? keepLatestVisibility(localItem, cloudItem)
                    : keepLatestVisibility(cloudItem, localItem)
            );
            continue;
        }

        resolvedItems.push(
            (localItem ?? cloudItem) as T
        );
    }

    return resolvedItems;
}

// 2026-11-28 — When two copies of a record are merged, the newest edit
// wins, but visibility comes from whichever copy had it set most recently.
// This stops an edit on a device that is behind from republishing something.
function keepLatestVisibility<T>(winner: T, other: T): T {
    type Stamped = { visibility?: string; visibilityChangedAt?: string };
    const kept = winner as Stamped;
    const rival = other as Stamped;

    if ((rival.visibilityChangedAt ?? "") <= (kept.visibilityChangedAt ?? "")) {
        return winner;
    }

    return {
        ...winner,
        visibility: rival.visibility,
        visibilityChangedAt: rival.visibilityChangedAt,
    };
}

const byId = (item: { id: string }) => item.id;
// 2026-12-12: completed tasks stay completed (see pickTaskCopy).
const pickTask = (local: Task, cloud: Task) => pickTaskCopy(local, cloud);
const byJourneyId = (item: { journeyId: string }) => item.journeyId;


// 2026-08-25 — Compare the current local Snapshot against
// the Snapshot retrieved from the cloud and produce the
// resolved Snapshot.
//
// This function performs reconciliation only.
// It does not communicate with Firebase.
// 2026-12-09: of two saved copies of the business, the newer one.
function newerBusiness(a: BusinessData | null, b: BusinessData | null): BusinessData | null {
    if (!a) return b;
    if (!b) return a;
    return (a.updatedAt ?? "") >= (b.updatedAt ?? "") ? a : b;
}

// 2026-12-09 (Shaq): a solo business made or changed on another device
// comes to this one through the snapshot. A team business comes from the
// shared database instead; the snapshot only says it stopped being solo.
function restoreBusiness(saved: BusinessData | null | undefined): void {
    if (!saved) return;
    const local = loadBusiness();
    if (saved.solo) {
        const newer = !local || (local.solo && local.id === saved.id && (saved.updatedAt ?? "") > (local.updatedAt ?? ""));
        if (newer) saveBusinessAsIs(saved);
        return;
    }
    // Made a team elsewhere: stop treating this copy as solo, so signing in
    // pulls the team's copy.
    if (local?.solo && local.id === saved.id) adoptTeamBusiness(local, saved.ownerUid);
}

// 2026-12-14: your own budget from another device, when it's newer.
function restorePersonalMoney(saved: BusinessData | null | undefined): void {
    if (!saved) return;
    const here = loadPersonalMoney();
    if (!here || (saved.updatedAt ?? "") > (here.updatedAt ?? "")) savePersonalMoney(saved, true);
}

// A solo business set aside on another device, unless it's open here.
function restoreParked(saved: BusinessData | null | undefined): void {
    if (!saved || loadBusiness()?.id === saved.id) return;
    const here = loadParkedSolo();
    if (!here || (here.id === saved.id && (saved.updatedAt ?? "") > (here.updatedAt ?? ""))) saveParkedSolo(saved);
}

export function reconcileSnapshots(
    localSnapshot: Snapshot,
    cloudSnapshot: Snapshot,
    _options: ReconcileOptions = {}
): Snapshot
{
    // ★★★★★ CHANGED 10/25/2026 ★★★★★ — NEW (replaces resolveBaseline).
    // Every deletion either side knows about, combined.
    const deleted =
        mergeDeleted(
            localSnapshot.deleted,
            cloudSnapshot.deleted
        );

    const useLocalProfile =
        localSnapshot.profileUpdatedAt >=
        cloudSnapshot.profileUpdatedAt;

    const resolvedSnapshot: Snapshot = {
        ...localSnapshot,

        userId:
            localSnapshot.userId,

        profile:
            useLocalProfile
                ? localSnapshot.profile
                : cloudSnapshot.profile,

        profileUpdatedAt:
            useLocalProfile
                ? localSnapshot.profileUpdatedAt
                : cloudSnapshot.profileUpdatedAt,

        tasks:
            reconcileCollection(
                localSnapshot.tasks,
                cloudSnapshot.tasks,
                deleted.tasks,
                byId,
                // 2026-12-12
                pickTask
            ),

        pages:
            reconcileCollection(
                localSnapshot.pages,
                cloudSnapshot.pages,
                deleted.pages,
                byId
            ),

        blocks:
            reconcileCollection(
                localSnapshot.blocks,
                cloudSnapshot.blocks,
                deleted.blocks,
                byId
            ),

        notebooks:
            reconcileCollection(
                localSnapshot.notebooks,
                cloudSnapshot.notebooks,
                deleted.notebooks,
                byId
            ),

        notebookFolders:
            reconcileCollection(
                localSnapshot.notebookFolders,
                cloudSnapshot.notebookFolders,
                deleted.notebookFolders,
                byId
            ),

        journeys:
            reconcileCollection(
                localSnapshot.journeys,
                cloudSnapshot.journeys,
                deleted.journeys,
                byJourneyId
            ),

        journeyFolders:
            reconcileCollection(
                localSnapshot.journeyFolders,
                cloudSnapshot.journeyFolders,
                deleted.journeyFolders,
                byId
            ),

        // 10/09/2026 — `?? []` so older Snapshots without invoices are safe.
        invoices:
            reconcileCollection(
                localSnapshot.invoices ?? [],
                cloudSnapshot.invoices ?? [],
                deleted.invoices,
                byId
            ),

         // 11/05/2026 — This user's own comments and likes.
        comments:
            reconcileCollection(
                localSnapshot.comments ?? [],
                cloudSnapshot.comments ?? [],
                deleted.comments,
                byId
            ),

        commentLikes:
            reconcileCollection(
                localSnapshot.commentLikes ?? [],
                cloudSnapshot.commentLikes ?? [],
                deleted.commentLikes,
                byId
            ),

        // 2026-11-28 — This user's own knowledge records.
        knowledgeNodes:
            reconcileCollection(
                localSnapshot.knowledgeNodes ?? [],
                cloudSnapshot.knowledgeNodes ?? [],
                deleted.knowledgeNodes,
                byId
            ),

        knowledgeLinks:
            reconcileCollection(
                localSnapshot.knowledgeLinks ?? [],
                cloudSnapshot.knowledgeLinks ?? [],
                deleted.knowledgeLinks,
                byId
            ),

        knowledgeNodePages:
            reconcileCollection(
                localSnapshot.knowledgeNodePages ?? [],
                cloudSnapshot.knowledgeNodePages ?? [],
                deleted.knowledgeNodePages,
                byId
            ),

        knowledgeMentions:
            reconcileCollection(
                localSnapshot.knowledgeMentions ?? [],
                cloudSnapshot.knowledgeMentions ?? [],
                deleted.knowledgeMentions,
                byId
            ),

        // 2026-12-12
        reminders:
            reconcileCollection(
                localSnapshot.reminders ?? [],
                cloudSnapshot.reminders ?? [],
                deleted.reminders,
                byId
            ),

        // 2026-12-14
        dayBlocks:
            reconcileCollection(
                localSnapshot.dayBlocks ?? [],
                cloudSnapshot.dayBlocks ?? [],
                deleted.dayBlocks,
                byId
            ),

        // 2026-12-09: the newer save of the business wins.
        business:
            newerBusiness(localSnapshot.business ?? null, cloudSnapshot.business ?? null),

        parkedBusiness:
            newerBusiness(localSnapshot.parkedBusiness ?? null, cloudSnapshot.parkedBusiness ?? null),

        // 2026-12-14: your own budget; the newer save wins.
        personalMoney:
            newerBusiness(localSnapshot.personalMoney ?? null, cloudSnapshot.personalMoney ?? null),

        // ★★★★★ CHANGED 10/25/2026 ★★★★★ — NEW: save the merged list,
        // minus anything older than the retention period.
        deleted:
            pruneDeleted(deleted),

        updatedAt:
            new Date().toISOString(),
    };

    return resolvedSnapshot;
}

// 2026-08-25 — Restore the resolved Snapshot into the
// application's local storage collections.
//
// This function performs local storage work only.
//
// ★★★★★ CHANGED 10/25/2026 ★★★★★ — Anything in the Snapshot's deleted
// record is removed from local storage too, so a deletion made on another
// device takes effect here.
export async function restoreSnapshotToLocalStorage(
    snapshot: Snapshot,
    _options: ReconcileOptions = {}
): Promise<Snapshot>
{
    const deleted =
        normalizeDeleted(
            snapshot.deleted
        );

    const currentTasks =
        loadTasks();

    const currentNotebooks =
        loadNotebooks();

    const currentNotebookFolders =
        loadNotebookFolders();

    const currentJourneys =
        loadJourneys();

    const currentJourneyFolders =
        loadJourneyFolders();

    const currentPages =
        loadPages();

    const currentBlocks =
        loadBlocks();

    const currentInvoices =
        getInvoices();

    const currentComments =
        loadComments();
        
    const currentCommentLikes =
        loadCommentLikes();

    const restoredTasks =
        reconcileCollection(
            currentTasks,
            snapshot.tasks,
            deleted.tasks,
            byId,
            // 2026-12-12
            pickTask
        );

    const restoredNotebookFolders =
        reconcileCollection(
            currentNotebookFolders,
            snapshot.notebookFolders,
            deleted.notebookFolders,
            byId
        );

    // 2026-11-28 — Knowledge records.
    const restoredNodes =
        reconcileCollection(
            loadNodes(),
            snapshot.knowledgeNodes ?? [],
            deleted.knowledgeNodes,
            byId
        );

    const restoredLinks =
        reconcileCollection(
            loadLinks(),
            snapshot.knowledgeLinks ?? [],
            deleted.knowledgeLinks,
            byId
        );

    const restoredNodePages =
        reconcileCollection(
            loadNodePages(),
            snapshot.knowledgeNodePages ?? [],
            deleted.knowledgeNodePages,
            byId
        );

    const restoredMentions =
        reconcileCollection(
            loadMentions(),
            snapshot.knowledgeMentions ?? [],
            deleted.knowledgeMentions,
            byId
        );

    // 2026-12-12
    const restoredReminders =
        reconcileCollection(
            loadReminders(),
            snapshot.reminders ?? [],
            deleted.reminders,
            byId
        );

    // 2026-12-14
    const restoredDayBlocks =
        reconcileCollection(
            loadDayBlocks(),
            snapshot.dayBlocks ?? [],
            deleted.dayBlocks,
            byId
        );

    const mergedNotebooks =
        reconcileCollection(
            currentNotebooks,
            snapshot.notebooks,
            deleted.notebooks,
            byId
        );

    const restoredJourneyFolders =
        reconcileCollection(
            currentJourneyFolders,
            snapshot.journeyFolders,
            deleted.journeyFolders,
            byId
        );

    const restoredJourneys =
        reconcileCollection(
            currentJourneys,
            snapshot.journeys,
            deleted.journeys,
            byJourneyId
        );

    const restoredPages =
        reconcileCollection(
            currentPages,
            snapshot.pages,
            deleted.pages,
            byId
        );

    const restoredBlocks =
        reconcileCollection(
            currentBlocks,
            snapshot.blocks,
            deleted.blocks,
            byId
        );

    const restoredInvoices =
        reconcileCollection(
            currentInvoices,
            snapshot.invoices ?? [],
            deleted.invoices,
            byId
        );

    const restoredComments =
        reconcileCollection(
            currentComments,
            snapshot.comments ?? [],
            deleted.comments,
            byId
        );

    const restoredCommentLikes =
        reconcileCollection(
            currentCommentLikes,
            snapshot.commentLikes ?? [],
            deleted.commentLikes,
            byId
        );

    // 2026-11-28 — A Notebook is merged as a whole, so its nodeIds is
    // rebuilt from the merged records. updatedAt is left alone.
    const restoredNotebooks =
        mergedNotebooks.map(notebook => {
            const nodeIds =
                nodeIdsOnPages(
                    notebook.pageIds,
                    restoredNodePages,
                    restoredMentions
                );

            return nodeIds.length === 0 && notebook.nodeIds === undefined
                ? notebook
                : { ...notebook, nodeIds };
        });

    await saveProfile(snapshot.profile);

    // 2026-11-28
    saveNodes(restoredNodes);
    saveLinks(restoredLinks);
    saveNodePages(restoredNodePages);
    saveMentions(restoredMentions);
    saveReminders(restoredReminders);
    saveDayBlocks(restoredDayBlocks);

    saveTasks(
        restoredTasks
    );

    saveNotebookFolders(
        restoredNotebookFolders
    );

    saveNotebooks(
        restoredNotebooks
    );

    savePages(
        restoredPages
    );

    saveBlocks(
        restoredBlocks
    );

    saveJourneys(
        restoredJourneys
    );

    saveJourneyFolders(
        restoredJourneyFolders
    );

    saveInvoices(
        restoredInvoices
    );

     saveComments(
        restoredComments
    );

    saveCommentLikes(
        restoredCommentLikes
    );

    const restoredSnapshot: Snapshot = {
        ...snapshot,

        tasks:
            restoredTasks,

        profile:
            snapshot.profile,

        profileUpdatedAt:
            snapshot.profileUpdatedAt,

        notebooks:
            restoredNotebooks,

        notebookFolders:
            restoredNotebookFolders,

        pages:
            restoredPages,

        blocks:
            restoredBlocks,

        journeys:
            restoredJourneys,

        journeyFolders:
            restoredJourneyFolders,

        invoices:
            restoredInvoices,

        // ★★★★★ CHANGED 10/25/2026 ★★★★★ — NEW
        deleted,

        // 2026-11-28
        knowledgeNodes:
            restoredNodes.filter(
                item => item.userId === snapshot.userId
            ),

        knowledgeLinks:
            restoredLinks.filter(
                item => item.userId === snapshot.userId
            ),

        knowledgeNodePages:
            restoredNodePages.filter(
                item => item.userId === snapshot.userId
            ),

        knowledgeMentions:
            restoredMentions.filter(
                item => item.userId === snapshot.userId
            ),

        reminders:
            restoredReminders.filter(
                item => item.userId === snapshot.userId
            ),

        dayBlocks:
            restoredDayBlocks.filter(
                item => item.userId === snapshot.userId
            ),


        comments:
            restoredComments.filter(
                comment => comment.userId === snapshot.userId
            ),

        commentLikes:
            restoredCommentLikes.filter(
                like => like.userId === snapshot.userId
            ),

        updatedAt:
            new Date().toISOString(),
    };

    // 2026-12-09
    restoreBusiness(snapshot.business);
    restoreParked(snapshot.parkedBusiness);
    restorePersonalMoney(snapshot.personalMoney);

    saveCurrentSnapshot(
        restoredSnapshot
    );

    return restoredSnapshot;
}

// 2026-08-25 — Resolve a cloud Snapshot against the current
// local Snapshot and materialize the resolved state locally.
//
// The Sync Manager is responsible for retrieving the cloud
// Snapshot and pushing the returned resolved Snapshot.
export async function reconcileAndRestoreSnapshot(
    localSnapshot: Snapshot,
    cloudSnapshot: Snapshot,
    options: ReconcileOptions = {}
): Promise<Snapshot>
{
    const resolvedSnapshot =
        reconcileSnapshots(
            localSnapshot,
            cloudSnapshot,
            options
        );

    saveCurrentSnapshot(
        resolvedSnapshot
    );

    const restoredSnapshot =
        await restoreSnapshotToLocalStorage(
            resolvedSnapshot,
            options
        );

    return restoredSnapshot;
}
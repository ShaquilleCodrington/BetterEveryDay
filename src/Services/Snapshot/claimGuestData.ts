// ======================================================
// claimGuestData.ts             (added 2026-12-09)
// ------------------------------------------------------
// Work done before signing in ("Continue as guest") has
// no owner (userId null), so the snapshot left it out
// and it never reached your account. On sign-in it now
// becomes yours, the same way a solo business does, and
// the first sync saves it to your account.
//
// Only records with no owner are touched; anything that
// already belongs to someone stays theirs.
// ======================================================

// Local storage keys of the lists that carry a userId.
const OWNED_LISTS = [
    "tasks",
    "notes.notebooks",
    "notes.notebookFolders",
    "notes.pages",
    "journeys",
    "journeyFolders",
    "knowledge.nodes",
    "knowledge.links",
    "knowledge.nodePages",
    "knowledge.mentions",
    // 2026-12-12
    "bettereveryday:reminders",
    // 2026-12-14
    "bettereveryday:dayBlocks",
];

export function claimGuestData(userId: string): number {
    let claimed = 0;

    for (const key of OWNED_LISTS) {
        try {
            const stored = localStorage.getItem(key);
            if (!stored) continue;
            const items = JSON.parse(stored);
            if (!Array.isArray(items)) continue;

            let changed = false;
            const owned = items.map((item) => {
                if (item && typeof item === "object" && (item.userId === null || item.userId === undefined)) {
                    changed = true;
                    claimed++;
                    return { ...item, userId };
                }
                return item;
            });

            if (changed) localStorage.setItem(key, JSON.stringify(owned));
        } catch {
            // A list that can't be read is left as it is.
        }
    }

    return claimed;
}

// ======================================================
// useReminders.ts
// ------------------------------------------------------
// 2026-12-12 (Shaq): reminders are their own records (Data/reminders.ts).
//   useReminders()           the saved list, kept up to date on every page
//   useReminderGoogleSync()  mounted once (MainLayout): sends new or
//                            changed reminders to Google Calendar and
//                            removes the events of deleted ones
// ======================================================

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
    REMINDERS_CHANGED_EVENT,
    REMINDERS_STORAGE_KEY,
    loadReminders,
    saveReminders,
    type Reminder,
} from "../../Data/reminders";
import {
    GOOGLE_EVENT,
    deleteReminderFromGoogle,
    googleStatus,
    syncReminderToGoogle,
} from "../../Services/google/googleCalendar";

// ── The saved list, as a React value ─────────────────────────────────
// useSyncExternalStore needs the same object back while nothing changed,
// so the parsed list is cached against the stored text.
let cachedText: string | null = null;
let cachedList: Reminder[] = [];

function snapshot(): Reminder[] {
    const text = localStorage.getItem(REMINDERS_STORAGE_KEY);

    if (text !== cachedText) {
        cachedText = text;
        cachedList = loadReminders();
    }

    return cachedList;
}

function subscribe(onChange: () => void): () => void {
    const onStorage = (event: StorageEvent) => event.key === REMINDERS_STORAGE_KEY && onChange();

    window.addEventListener(REMINDERS_CHANGED_EVENT, onChange);
    window.addEventListener("storage", onStorage); // another window

    return () => {
        window.removeEventListener(REMINDERS_CHANGED_EVENT, onChange);
        window.removeEventListener("storage", onStorage);
    };
}

export function useReminders(): Reminder[] {
    return useSyncExternalStore(subscribe, snapshot);
}


// ── Google Calendar ──────────────────────────────────────────────────
const SYNCED_KEY = "bettereveryday:googleSyncedReminders"; // reminder id -> what was last sent

// Everything Google shows. A change to any of these is sent again.
function signature(r: Reminder): string {
    const s = r.schedule;
    return JSON.stringify([r.title, r.notes, r.day, s.allDay, s.start, s.end, s.repeat, s.reminders, s.busy]);
}

function readSynced(): Record<string, string> {
    try { return JSON.parse(localStorage.getItem(SYNCED_KEY) || "{}"); } catch { return {}; }
}

// Writes Google's answer (event id, or "waiting") onto the saved reminder
// without stamping updatedAt: it is not an edit, only where it lives.
function saveGoogleResult(result: Reminder): void {
    saveReminders(
        loadReminders().map((r) =>
            r.id === result.id
                ? { ...r, schedule: { ...r.schedule, googleEventId: result.schedule.googleEventId, googlePending: result.schedule.googlePending } }
                : r,
        ),
    );
}

export function useReminderGoogleSync(reminders: Reminder[]): void {
    const previous = useRef<Reminder[]>(reminders);
    // Connecting (or "Sync now") runs this again for waiting reminders.
    const [googleTick, setGoogleTick] = useState(0);

    useEffect(() => {
        const bump = () => setGoogleTick((n) => n + 1);
        window.addEventListener(GOOGLE_EVENT, bump);
        return () => window.removeEventListener(GOOGLE_EVENT, bump);
    }, []);

    useEffect(() => {
        const before = previous.current;
        previous.current = reminders;

        if (googleStatus() !== "connected") return;

        const synced = readSynced();
        const ids = new Set(reminders.map((r) => r.id));

        // Deleted reminders, and ones whose Google switch was turned off.
        for (const old of before) {
            const now = reminders.find((r) => r.id === old.id);
            const switchedOff = now && !now.schedule.google;

            if ((!now || switchedOff) && old.schedule.googleEventId) {
                void deleteReminderFromGoogle(old);
                delete synced[old.id];
                if (switchedOff) saveGoogleResult({ ...now, schedule: { ...now.schedule, googleEventId: undefined, googlePending: false } });
            }
        }

        // New or changed reminders.
        for (const r of reminders) {
            if (!r.schedule.google) continue;

            const sig = signature(r);
            if (synced[r.id] === sig && !r.schedule.googlePending) continue;

            synced[r.id] = sig;
            void syncReminderToGoogle(r).then((result) => {
                saveGoogleResult(result);
                if (result.schedule.googlePending) {
                    const again = readSynced();
                    delete again[r.id];
                    localStorage.setItem(SYNCED_KEY, JSON.stringify(again));
                }
            });
        }

        for (const id of Object.keys(synced)) if (!ids.has(id)) delete synced[id];
        localStorage.setItem(SYNCED_KEY, JSON.stringify(synced));
    }, [reminders, googleTick]);
}

// ======================================================
// myTeams.ts
// ------------------------------------------------------
// 2026-12-20 (Shaq): every team and business you're in, at once.
// Each team is separate for everyone else, but YOUR calendars (Personal
// and Teams) show everything you have in all of them: meetings, and the
// money items your tier may see. Meetings in any of your teams also ring
// like reminders (meetingReminders), whichever team is open.
//
// The open team comes from this device (loadBusiness); the others are
// read from the cloud (pullBusiness) and kept on this device, so the
// calendar shows them at once next time and offline. Read again when the
// app opens, every 10 minutes, and when you come back to the tab.
//
// openTeam() switches the open team (the team switcher and Your teams).
// ======================================================

import { useEffect, useMemo, useState } from "react";
import { auth } from "../../Services/firebase/config";
import { getProfile, saveProfile } from "../../Data/profileStorage";
import type { Reminder } from "../../Data/reminders";
import type { BusinessData, Meeting } from "./types";
import type { BusinessTier } from "./roles";
import { findMyBusinessIds, pullBusiness, readMyMembership } from "./businessCloud";
import { loadBusiness, saveBusinessAsIs, stopWatchingBusiness, syncBusinessOnSignIn, useBusiness } from "./businessStorage";
import { getInvoices, saveInvoices } from "../invoice/invoiceStorage";
import type { InvoiceData } from "../invoice/types";
import { meetingsFor, myTeamIdsIn } from "./features";

export interface MyTeam {
    id: string;
    name: string;
    color?: string;
    isOpen: boolean;
    business: BusinessData;
    tier: BusinessTier | null; // your tier there (the owner gets the top one)
    meetings: Meeting[];       // only the ones you're in
}

const CACHE_KEY = (uid: string) => `bettereveryday:myTeams:${uid}`;
const REFRESH_MS = 10 * 60000;
const CHANGED = "bettereveryday:myTeamsChange";
const INVOICES_KEY = (id: string) => `bettereveryday:teamInvoices:${id}`;

function readCache(uid: string): BusinessData[] {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY(uid)) ?? "[]") as BusinessData[]; } catch { return []; }
}
function writeCache(uid: string, list: BusinessData[]) {
    try { localStorage.setItem(CACHE_KEY(uid), JSON.stringify(list)); } catch { /* storage full or off */ }
}

function toTeam(business: BusinessData, uid: string, openId: string | null): MyTeam {
    const isOwner = business.solo || business.ownerUid === uid;
    const me = business.employees.find((e) => e.uid === uid);
    // The owner's own tier (the top one), so "may I see pay dates" works.
    const top = [...business.tiers].sort((x, y) => x.rank - y.rank)[0] ?? null;
    const tier = business.tiers.find((t) => t.id === me?.tierId) ?? (isOwner ? top : null);
    const rank = isOwner ? null : tier?.rank ?? 99;
    return {
        id: business.id,
        name: business.name || "Unnamed team",
        color: business.color,
        isOpen: business.id === openId,
        business,
        tier,
        meetings: meetingsFor(business, myTeamIdsIn(business, uid), rank),
    };
}

let refreshing: Promise<void> | null = null;

// Reads every team you're in from the cloud and keeps it on this device.
export function refreshMyTeams(): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) return Promise.resolve();
    if (refreshing) return refreshing;
    refreshing = (async () => {
        const ids = await findMyBusinessIds(uid).catch(() => null);
        if (!ids) return;
        const open = loadBusiness();
        // All at once, not one after another.
        const pulled = await Promise.all(ids.map((id) =>
            open && open.id === id ? Promise.resolve(open) : pullBusiness(id).catch(() => null)));
        // A deleted team is gone for its members.
        const list = pulled.filter((b): b is BusinessData => !!b && !b.deletedAt);
        writeCache(uid, list);
        window.dispatchEvent(new Event(CHANGED));
    })().finally(() => { refreshing = null; });
    return refreshing;
}

// Every team you're in. The open one is always the live copy.
export function useMyTeams(): MyTeam[] {
    const { business: open } = useBusiness();
    const uid = auth.currentUser?.uid ?? null;
    const [version, setVersion] = useState(0);

    useEffect(() => {
        const bump = () => setVersion((v) => v + 1);
        window.addEventListener(CHANGED, bump);
        void refreshMyTeams();
        const timer = window.setInterval(() => void refreshMyTeams(), REFRESH_MS);
        const onFocus = () => void refreshMyTeams();
        window.addEventListener("focus", onFocus);
        return () => {
            window.removeEventListener(CHANGED, bump);
            window.clearInterval(timer);
            window.removeEventListener("focus", onFocus);
        };
    }, [uid]);
    // Opening, starting or joining a team: read the list again.
    useEffect(() => { void refreshMyTeams(); }, [uid, open?.id]);

    // The same list until something changes, so pages and the alarm
    // timer don't redo their work on every redraw.
    return useMemo(() => {
        if (!uid) return open ? [toTeam(open, "", open.id)] : [];
        const cached = readCache(uid).filter((b) => b.id !== open?.id);
        const all = open ? [open, ...cached] : cached;
        return all.map((b) => toTeam(b, uid, open?.id ?? null));
    }, [open, uid, version]);
}

// 2026-12-20 (Shaq): a meeting rings like a reminder: 10 minutes before
// and when it starts, in whichever team is open. Made fresh each time
// from the meetings (nothing extra is saved).
export function meetingReminders(teams: MyTeam[]): Reminder[] {
    const out: Reminder[] = [];
    for (const team of teams) {
        for (const m of team.meetings) {
            out.push({
                id: `meeting:${team.id}:${m.id}`,
                userId: auth.currentUser?.uid ?? null,
                // Old enough that a meeting planned earlier still rings.
                createdAt: "2000-01-01T00:00:00.000Z",
                updatedAt: "2000-01-01T00:00:00.000Z",
                title: `${m.title || "Meeting"} · ${team.name}`,
                notes: m.where,
                day: m.date,
                schedule: { allDay: false, start: m.start, end: "", repeat: "none", reminders: [10, 0], busy: true, google: false },
                sound: "",
            });
        }
    }
    return out;
}

// Opens one of your teams (the same as Open on Your teams).
let latestPick = "";
let catchUps: Promise<void> = Promise.resolve();

export async function openTeam(id: string): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const current = loadBusiness();
    if (current?.id === id) return;
    // 2026-12-20 (Shaq): switching should feel instant. If this device
    // already has a copy of that team (from the list above), show it at
    // once and bring it up to date from the cloud behind it. Each team keeps
    // its own invoices on this device, so one team's never go to another.
    const known = readCache(uid).find((b) => b.id === id) ?? null;
    const instant = !!known && !!current && !current.solo;
    if (current && !current.solo) {
        try { localStorage.setItem(INVOICES_KEY(current.id), JSON.stringify(getInvoices())); } catch { /* storage off */ }
    }
    let theirs: InvoiceData[] = [];
    try { theirs = JSON.parse(localStorage.getItem(INVOICES_KEY(id)) ?? "[]") as InvoiceData[]; } catch { theirs = []; }
    if (current && !current.solo) saveInvoices(theirs);
    if (instant && known) {
        stopWatchingBusiness();
        saveBusinessAsIs(known);
    }
    // One catch-up at a time, and only for the team you picked last.
    latestPick = id;
    const wanted = () => latestPick === id;
    const catchUp = catchUps.then(async () => {
        if (!wanted()) return;
        const profile = await getProfile();
        const member = await readMyMembership(id, uid).catch(() => null);
        await saveProfile({
            ...profile,
            businesses: [
                { businessId: id, tierId: member?.tierId ?? "" },
                ...profile.businesses.filter((b) => b.businessId !== id),
            ],
        });
        await syncBusinessOnSignIn(uid, wanted);
    });
    catchUps = catchUp.catch(() => undefined);
    if (instant) {
        catchUp.catch((error) => console.warn("[teams] catching up after a switch failed", error));
        return;
    }
    await catchUp;
}

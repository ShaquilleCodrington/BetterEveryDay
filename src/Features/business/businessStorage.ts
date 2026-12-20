// ======================================================
// businessStorage.ts            (added 2026-12-08)
// ------------------------------------------------------
// The business on this device, kept like invoices are
// (invoiceStorage.ts). 2026-12-09: when you're signed in,
// every change is also written to Firestore
// (businessCloud.ts), and signing in pulls the team's
// copy down, so everyone works on the same business.
//
// Who you are in the business comes from your profile
// (ProfileData.businesses), which names your tier here.
// ======================================================

import { useEffect, useState } from "react";
import { getProfile, saveProfile } from "../../Data/profileStorage";
import { auth } from "../../Services/firebase/config";
import {
    createBusinessInCloud,
    findMyBusinessIds,
    deleteInvoiceInCloud,
    pullBusiness,
    pullInvoices,
    pushBusiness,
    pushInvoice,
    readMyMembership,
    takeBudgetRequests,
    watchBusiness,
} from "./businessCloud";
import { getInvoices, INVOICE_DELETED, INVOICE_SAVED, saveInvoices } from "../invoice/invoiceStorage";
import type { InvoiceData } from "../invoice/types";
import { can, defaultTiers } from "./roles";
import type { BusinessTier } from "./roles";
import type { BusinessData } from "./types";

const STORAGE_KEY = "bettereveryday:business";
const CHANGE_EVENT = "bettereveryday:businessChange";
const SYNC_EVENT = "bettereveryday:businessSync";
// 2026-12-09: your solo business, set aside while a team business is open.
const PARKED_KEY = "bettereveryday:business:solo";

// What the last cloud write did, for the small status line in the hub.
export type SyncState = "local" | "saving" | "saved" | "error";
let syncState: SyncState = "local";

function setSyncState(next: SyncState) {
    syncState = next;
    window.dispatchEvent(new Event(SYNC_EVENT));
}

export function useSyncState(): SyncState {
    const [state, setState] = useState<SyncState>(syncState);
    useEffect(() => {
        const onSync = () => setState(syncState);
        window.addEventListener(SYNC_EVENT, onSync);
        return () => window.removeEventListener(SYNC_EVENT, onSync);
    }, []);
    return state;
}

export function loadBusiness(): BusinessData | null {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored ? (JSON.parse(stored) as BusinessData) : null;
    } catch {
        return null;
    }
}

export function saveBusiness(data: BusinessData): void {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ ...data, updatedAt: new Date().toISOString() })
        );
    } catch {
        // Storage unavailable: changes last for this visit only.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

// 2026-12-09: a copy from your snapshot, saved as it came (keeps its time,
// so it doesn't look like a new change).
export function saveBusinessAsIs(data: BusinessData): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
        // Storage unavailable.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

// 2026-12-09: another of your devices made your solo business a team. This
// copy stops being solo and the team's copy is pulled from the cloud.
export function adoptTeamBusiness(local: BusinessData, ownerUid: string | null): void {
    saveBusinessAsIs({ ...local, solo: false, ownerUid });
    const user = auth.currentUser;
    if (user) void syncBusinessOnSignIn(user.uid);
}

// Your solo business while you're working in a team's business, so joining
// a team never loses it. Teams lists it, and Open brings it back.
export function loadParkedSolo(): BusinessData | null {
    try {
        const stored = localStorage.getItem(PARKED_KEY);
        return stored ? (JSON.parse(stored) as BusinessData) : null;
    } catch {
        return null;
    }
}

export function saveParkedSolo(data: BusinessData | null): void {
    try {
        if (data) localStorage.setItem(PARKED_KEY, JSON.stringify(data));
        else localStorage.removeItem(PARKED_KEY);
    } catch {
        // Storage unavailable.
    }
}

// Opening a team's business: a solo business that was open is set aside.
function parkIfSolo(nextId: string) {
    const current = loadBusiness();
    if (current?.solo && current.id !== nextId) saveParkedSolo(current);
}

// Back to your solo business (from Teams). The team's business stays in the
// cloud and comes back when you open it again.
export async function openSoloBusiness(): Promise<void> {
    const parked = loadParkedSolo();
    if (!parked) return;
    stopWatchingBusiness();
    saveBusinessAsIs(parked);
    saveParkedSolo(null);
    const profile = await getProfile();
    const top = [...parked.tiers].sort((a, b) => a.rank - b.rank)[0];
    await saveProfile({
        ...profile,
        businesses: [{ businessId: parked.id, tierId: top?.id ?? "" }, ...profile.businesses.filter((b) => b.businessId !== parked.id)],
    });
    window.dispatchEvent(new Event("profile-update"));
}

// ── Solo business (2026-12-09, Shaq) ─────────────────────────────────────
// Business mode works before you set anything up: the first time you open
// it you get a business that is just you, named after you ("Shaq's
// business"), with you in the top tier. It's saved with your own data
// (local storage and your snapshot), never in the shared business
// database. Making it a team (makeTeamBusiness) sends it to the cloud
// under the same id, so everything you entered carries over.
export function soloName(name: string): string {
    const first = name.trim();
    return first ? `${first}'s business` : "My business";
}

// 2026-12-12 (Shaq, round 9): leave a business that's been deleted (or
// start over after deleting your own). The business is closed on this
// device and taken off your profile; your own notes, tasks and pages are
// untouched. Your solo business comes back if one was set aside; otherwise
// the Hub makes a fresh one.
export async function closeDeletedBusiness(): Promise<void> {
    const current = loadBusiness();
    stopWatchingBusiness();
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage off */ }
    window.dispatchEvent(new Event(CHANGE_EVENT));
    if (current) {
        const profile = await getProfile();
        await saveProfile({ ...profile, businesses: profile.businesses.filter((b) => b.businessId !== current.id) });
        window.dispatchEvent(new Event("profile-update"));
    }
    if (loadParkedSolo()) await openSoloBusiness();
}

let creatingSolo: Promise<BusinessData> | null = null;

export function ensureSoloBusiness(): Promise<BusinessData> {
    const existing = loadBusiness();
    if (existing) return Promise.resolve(existing);
    // One set aside earlier comes back instead of a new one.
    if (loadParkedSolo()) return openSoloBusiness().then(() => loadBusiness()!);
    creatingSolo ??= (async () => {
        const profile = await getProfile();
        const tiers = defaultTiers();
        const top = tiers[0];
        const business: BusinessData = {
            id: crypto.randomUUID(),
            name: soloName(profile.name),
            ownerUid: profile.uid,
            tiers,
            employees: [{
                id: crypto.randomUUID(),
                name: profile.name,
                email: profile.email,
                uid: profile.uid,
                tierId: top.id,
                onPayroll: false,
                payCents: 0,
                frequency: "biweekly",
                firstPayDate: new Date().toISOString().slice(0, 10),
            }],
            bills: [],
            budget: [],
            solo: true,
            setupDone: false, // 2026-12-12 (round 9): asks team or business first
        };
        // Someone else made it in the meantime (another tab, a sync).
        const raced = loadBusiness();
        if (raced) return raced;
        saveBusiness(business);
        await saveProfile({
            ...profile,
            businesses: [...profile.businesses.filter((b) => b.businessId !== business.id), { businessId: business.id, tierId: top.id }],
        });
        window.dispatchEvent(new Event("profile-update"));
        return business;
    })().finally(() => { creatingSolo = null; });
    return creatingSolo;
}

// 2026-12-19 (Shaq): start another team while you're already in one (for
// example BetterEveryDay, then a small one with one other person). A new
// space in the cloud with you as its owner; it opens, the one you were in
// stays where it is (Teams lists both), and the first setup asks team or
// business, then its name and public page. Needs an account.
export async function startAnotherTeam(name: string): Promise<boolean> {
    const user = auth.currentUser;
    if (!user) return false;
    const profile = await getProfile();
    const tiers = defaultTiers();
    const top = tiers[0];
    const fresh: BusinessData = {
        id: crypto.randomUUID(),
        name: name.trim() || "New team",
        ownerUid: user.uid,
        tiers,
        employees: [{
            id: crypto.randomUUID(),
            name: profile.name,
            email: profile.email,
            uid: user.uid,
            tierId: top.id,
            onPayroll: false,
            payCents: 0,
            frequency: "biweekly",
            firstPayDate: new Date().toISOString().slice(0, 10),
        }],
        bills: [],
        budget: [],
        solo: false,
        setupDone: false,
    };
    setSyncState("saving");
    try {
        const owned = await createBusinessInCloud(fresh, user.uid);
        parkIfSolo(owned.id);
        stopWatchingBusiness();
        saveBusiness({ ...owned, solo: false });
        await saveProfile({
            ...profile,
            businesses: [{ businessId: owned.id, tierId: top.id }, ...profile.businesses.filter((b) => b.businessId !== owned.id)],
        });
        window.dispatchEvent(new Event("profile-update"));
        startWatching(owned.id, user.uid);
        setSyncState("saved");
        return true;
    } catch (error) {
        console.error("[business] starting another team failed", error);
        setSyncState("error");
        return false;
    }
}

// Turns your solo business into a team business: same id and data, now in
// the cloud with you as the owner, so you can invite people. Needs an account.
export async function makeTeamBusiness(name: string): Promise<boolean> {
    const user = auth.currentUser;
    const current = loadBusiness();
    if (!user || !current) return false;
    const team: BusinessData = {
        ...current,
        name: name.trim() || current.name,
        ownerUid: user.uid,
        solo: false,
        employees: current.employees.map((e, i) => (i === 0 && !e.uid ? { ...e, uid: user.uid } : e)),
    };
    setSyncState("saving");
    try {
        const owned = await createBusinessInCloud(team, user.uid);
        saveBusiness({ ...owned, solo: false });
        await syncInvoices(owned.id, null, true);
        startWatching(owned.id, user.uid);
        setSyncState("saved");
        return true;
    } catch (error) {
        console.error("[business] making it a team failed", error);
        setSyncState("error");
        return false;
    }
}

// On sign-in: bring down the team's copy of your business (cloud wins),
// or upload the one made on this device before you signed in. Your tier
// comes from your member document and is copied onto your profile.
// 2026-12-20: stillWanted lets a team switch drop this catch-up when you've
// already switched to another team, so the older one never comes back.
export async function syncBusinessOnSignIn(uid: string, stillWanted: () => boolean = () => true): Promise<void> {
    const profile = await getProfile();
    const membership = profile.businesses[0];
    const local = loadBusiness();
    // A solo business stays with your own data; nothing to pull or push.
    if (local?.solo && (!membership || membership.businessId === local.id)) return;
    // Your solo business is set aside and this membership is it: open it.
    const parked = loadParkedSolo();
    if (!local && parked && membership?.businessId === parked.id) { await openSoloBusiness(); return; }
    let businessId = membership?.businessId ?? local?.id;
    if (!businessId) {
        // New device: ask the cloud which business you're in.
        try {
            businessId = (await findMyBusinessIds(uid))[0];
        } catch (error) {
            console.error("[business] looking up your business failed", error);
        }
    }
    if (!businessId) return;

    try {
        setSyncState("saving");
        const cloud = await pullBusiness(businessId);
        if (!cloud) {
            if (local && local.id === businessId && (local.ownerUid === null || local.ownerUid === uid)) {
                saveBusiness(await createBusinessInCloud(local, uid));
                await syncInvoices(businessId, null, true);
                startWatching(businessId, uid);
            }
            setSyncState("saved");
            return;
        }
        const member = await readMyMembership(businessId, uid);
        if (!stillWanted()) { setSyncState("saved"); return; }
        // Budget lines handed in by "add only" tiers get folded in.
        const requests = await takeBudgetRequests(businessId);
        const merged = requests.length
            ? { ...cloud, budget: [...cloud.budget, ...requests.filter((r) => !cloud.budget.some((b) => b.id === r.id))] }
            : cloud;
        if (!stillWanted()) { setSyncState("saved"); return; }
        parkIfSolo(merged.id);
        saveBusiness(merged);
        if (requests.length) {
            const tier = merged.tiers.find((t) => t.id === member?.tierId) ?? null;
            await pushBusiness(cloud, merged, tier, uid);
        }
        await syncInvoices(businessId, member ? merged.tiers.find((t) => t.id === member.tierId) ?? null : null, merged.ownerUid === uid);
        startWatching(businessId, uid);
        if (member) {
            await saveProfile({
                ...profile,
                businesses: [
                    { businessId, tierId: member.tierId },
                    ...profile.businesses.filter((b) => b.businessId !== businessId),
                ],
            });
            window.dispatchEvent(new Event("profile-update"));
        }
        setSyncState("saved");
    } catch (error) {
        console.error("[business] sync on sign-in failed", error);
        setSyncState("error");
    }
}

// Your tier in a business, read from your profile.
function useTierIn(business: BusinessData | null): BusinessTier | null {
    const businessId = business?.id;
    const [tierId, setTierId] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const read = () => {
            void getProfile().then((profile) => {
                if (cancelled) return;
                const membership = profile.businesses.find((item) => item.businessId === businessId);
                setTierId(membership?.tierId ?? null);
            });
        };
        read();
        window.addEventListener("profile-update", read);
        return () => {
            cancelled = true;
            window.removeEventListener("profile-update", read);
        };
    }, [businessId]);

    const found = business?.tiers.find((tier) => tier.id === tierId) ?? null;
    // A solo business is yours alone: you're always its top tier.
    if (!found && business?.solo) return [...business.tiers].sort((a, b) => a.rank - b.rank)[0] ?? null;
    return found;
}

// ── Invoices with the business (2026-12-09) ───────────────────────────────
// Both copies are put together: the newer save of each invoice wins, and
// invoices made on this device before signing in go up if you may add them.
async function syncInvoices(businessId: string, tier: BusinessTier | null, isOwner: boolean): Promise<void> {
    const cloud = await pullInvoices(businessId);
    const local = getInvoices();
    if (cloud === null) return; // can't read the business's invoices
    const byId = new Map<string, InvoiceData>(cloud.map((invoice) => [invoice.id, invoice]));
    const canAdd = isOwner || can(tier, "invoices", "add");
    for (const invoice of local) {
        const there = byId.get(invoice.id);
        if (!there) {
            if (canAdd) await pushInvoice(businessId, invoice).catch(() => undefined);
            byId.set(invoice.id, invoice);
        } else if ((invoice.updatedAt ?? "") > (there.updatedAt ?? "")) {
            await pushInvoice(businessId, invoice).catch(() => undefined);
            byId.set(invoice.id, invoice);
        }
    }
    saveInvoices([...byId.values()]);
}

// Saving or deleting an invoice on the Invoices page follows it to the cloud.
// The rules decide whether this tier may; a refusal leaves it on this device.
function cloudBusinessId(): string | null {
    const business = loadBusiness();
    return auth.currentUser && business?.ownerUid && !business.solo ? business.id : null;
}
window.addEventListener(INVOICE_SAVED, (event) => {
    const id = cloudBusinessId();
    if (id) pushInvoice(id, (event as CustomEvent<InvoiceData>).detail).catch((error) => console.warn("[business] invoice not saved to the cloud", error));
});
window.addEventListener(INVOICE_DELETED, (event) => {
    const id = cloudBusinessId();
    if (id) deleteInvoiceInCloud(id, (event as CustomEvent<string>).detail).catch((error) => console.warn("[business] invoice not deleted in the cloud", error));
});

// ── Live updates (2026-12-09) ─────────────────────────────────────────────
// While you're signed in, a teammate's change shows up here within a second
// or so. If you have your own change waiting to go out, yours goes first and
// the next teammate change brings everything back in step.
let stopWatching: (() => void) | null = null;
let refreshTimer: number | undefined;

function startWatching(businessId: string, uid: string) {
    stopWatching?.();
    stopWatching = watchBusiness(businessId, () => {
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => void refreshFromCloud(businessId, uid), 600);
    });
}

export function stopWatchingBusiness() {
    stopWatching?.();
    stopWatching = null;
}

async function refreshFromCloud(businessId: string, uid: string) {
    if (auth.currentUser?.uid !== uid) return;
    // 2026-12-12 (round 9): never replace what's being typed. Try again
    // once the box is left and the change has gone out.
    if (pendingBase || sending || typingInABox()) {
        refreshWaiting = { businessId, uid }; // run after the next save moment, no timer
        return;
    }
    // 2026-12-14: a change made while this pull was on its way (adding people
    // to a new team right after making it) must not be replaced by the
    // older copy that comes back. Pull again after that change has gone out.
    const editsAtStart = localEdits;
    try {
        const [pulled, member] = await Promise.all([pullBusiness(businessId), readMyMembership(businessId, uid)]);
        if (!pulled) return;
        if (pendingBase || sending || typingInABox() || localEdits !== editsAtStart) {
            refreshWaiting = { businessId, uid };
            return;
        }
        const tier = pulled.tiers.find((t) => t.id === member?.tierId) ?? null;
        let cloud = pulled;
        // Expenses handed in by "add only" tiers, folded in by whoever may edit the budget.
        if (pulled.ownerUid === uid || can(tier, "budget", "edit")) {
            const requests = await takeBudgetRequests(businessId);
            if (requests.length) {
                cloud = { ...pulled, budget: [...pulled.budget, ...requests.filter((r) => !pulled.budget.some((b) => b.id === r.id))] };
                await pushBusiness(pulled, cloud, tier, uid);
            }
        }
        saveBusiness(cloud);
        await syncInvoices(businessId, cloud.tiers.find((t) => t.id === member?.tierId) ?? null, cloud.ownerUid === uid);
        const profile = await getProfile();
        const mine = profile.businesses.find((b) => b.businessId === businessId);
        if (member && mine?.tierId !== member.tierId) {
            await saveProfile({
                ...profile,
                businesses: [{ businessId, tierId: member.tierId }, ...profile.businesses.filter((b) => b.businessId !== businessId)],
            });
            window.dispatchEvent(new Event("profile-update"));
        }
    } catch (error) {
        console.warn("[business] live update skipped", error);
    }
}

// Typing in a field changes the business on every key, so cloud writes
// wait until things settle for a moment, then send everything since the
// last write in one go.
// 2026-12-12 (Shaq, round 9): the name box "fought" while typing: a save
// went out mid-word, the team's copy came back and replaced what was
// typed after it. Now saving follows the same moments as syncing:
//   - while you type in a box, nothing is sent; leaving the box sends it
//   - a click that finishes something (Mark paid, add a person, a tier
//     change) sends straight away
//   - changing page, hiding the tab, logging out or closing sends it too
// And the team's copy never replaces yours while a box is being typed in
// or a change is still waiting.
let pendingBase: BusinessData | null = null;
let pendingTimer: number | undefined;
// 2026-12-14: counts your own changes, and marks a save on its way, so a
// pull from the cloud that started before them doesn't undo them.
let localEdits = 0;
let sending = false;
// A team update that arrived while you were typing; pulled after your save.
let refreshWaiting: { businessId: string; uid: string } | null = null;

function runWaitingRefresh() {
    const waiting = refreshWaiting;
    refreshWaiting = null;
    if (waiting) void refreshFromCloud(waiting.businessId, waiting.uid);
}

function typingInABox(): boolean {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return false;
    if (el.isContentEditable) return true;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName !== "INPUT") return false;
    const type = (el as HTMLInputElement).type;
    return ["text", "search", "email", "number", "tel", "url", ""].includes(type);
}

function queueCloudPush(before: BusinessData, after: BusinessData, tier: BusinessTier | null) {
    localEdits += 1;
    if (!pendingBase) pendingBase = before;
    lastTier = tier;
    window.clearTimeout(pendingTimer);
    if (typingInABox()) {
        // Sent when the box is left (focusout below), the page changes or
        // the tab is hidden.
        return;
    }
    // One short beat so a click that changes several things goes as one write.
    pendingTimer = window.setTimeout(() => void sendPending(), 50);
    void after;
}

async function sendPending(): Promise<void> {
    window.clearTimeout(pendingTimer);
    const base = pendingBase;
    if (!base) return;
    pendingBase = null;
    const user = auth.currentUser;
    const current = loadBusiness();
    if (!user || !current) return;
    setSyncState("saving");
    sending = true;
    try {
        await pushBusiness(base, current, lastTier, user.uid);
        sending = false;
        setSyncState("saved");
        // Something else changed while this went out: send that too first.
        if (pendingBase) { void sendPending(); return; }
        runWaitingRefresh();
    } catch (error) {
        sending = false;
        // 2026-12-09: keep what didn't go out, and try again on the next
        // save moment.
        console.error("[business] save failed", error);
        if (!pendingBase) pendingBase = base;
        setSyncState("error");
    }
}

// The save moments.
if (typeof window !== "undefined") {
    // Leaving a text box: send what was typed in it.
    document.addEventListener("focusout", () => {
        // Wait a tick: focus may be moving to another box in the same form.
        window.setTimeout(() => {
            if (typingInABox()) return;
            if (pendingBase) void sendPending();
            else runWaitingRefresh();
        }, 0);
    });
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden" && pendingBase) void sendPending();
    });
    window.addEventListener("hashchange", () => { if (pendingBase) void sendPending(); });
}

let lastTier: BusinessTier | null = null;

// 2026-12-09: send a waiting business change now (logout, closing the app)
// instead of after the usual short pause.
export async function flushBusinessSave(): Promise<void> {
    if (pendingBase) await sendPending();
}
window.addEventListener("online", () => {
    const current = loadBusiness();
    if (pendingBase && current) queueCloudPush(pendingBase, current, lastTier);
});

// The business and your tier in it, kept in step across pages
// (Business hub, Calendar).
export function useBusiness() {
    const [data, setData] = useState<BusinessData | null>(loadBusiness);
    const tier = useTierIn(data);

    useEffect(() => {
        const onChange = () => setData(loadBusiness());
        window.addEventListener(CHANGE_EVENT, onChange);
        window.addEventListener("storage", onChange);
        return () => {
            window.removeEventListener(CHANGE_EVENT, onChange);
            window.removeEventListener("storage", onChange);
        };
    }, []);

    function update(change: (current: BusinessData) => BusinessData) {
        const current = loadBusiness();
        if (!current) return;
        const next = change(current);
        saveBusiness(next);
        setData(next);
        // Signed in to a business that lives in the cloud: write the change.
        if (auth.currentUser && next.ownerUid && !next.solo) queueCloudPush(current, next, tier);
    }

    return { business: data, tier, update };
}

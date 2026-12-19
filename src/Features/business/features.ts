// ======================================================
// features.ts (business)         (added 2026-12-10)
// ------------------------------------------------------
// A business can be a company or a group (Shaq, after a
// user interview: a WhatsApp-style group of job seekers
// wanted teams and meetings, not payroll). This says which
// money pages are on, and what the hub and tabs call
// things, so a group never has to touch the money side.
// ======================================================

import type { BusinessData, Meeting, MoneyFeature, SpaceKind } from "./types";

export const MONEY_FEATURES: { id: MoneyFeature; label: string; page: string }[] = [
    { id: "payroll", label: "Payroll", page: "payroll" },
    { id: "bills", label: "Bills", page: "bills" },
    { id: "budget", label: "Budget", page: "budget" },
    { id: "invoices", label: "Invoices", page: "invoice" },
];

export function spaceKind(business: BusinessData | null | undefined): SpaceKind {
    return business?.kind === "group" ? "group" : "company";
}

// On unless switched off (company), off unless switched on (group).
export function featureOn(business: BusinessData | null | undefined, feature: MoneyFeature): boolean {
    const set = business?.features?.[feature];
    if (typeof set === "boolean") return set;
    return spaceKind(business) === "company";
}

// The Sidebar / tab pages a business has switched off.
export function hiddenPageIds(business: BusinessData | null | undefined): Set<string> {
    return new Set(MONEY_FEATURES.filter((f) => !featureOn(business, f.id)).map((f) => f.page));
}

// What to call the hub.
export function hubLabel(business: BusinessData | null | undefined): string {
    // 2026-12-19 (Shaq): always "Team Hub"; a business is a kind of team.
    void business;
    return "Team Hub";
}

// 2026-12-12 (Shaq, round 9): the word people see for each kind. The kind
// stored is still "group" (no data change); on screen it's a "team": all the
// people and connected features, no money pages. A business adds the money.
export function kindWord(business: BusinessData | null | undefined): "team" | "business" {
    return spaceKind(business) === "group" ? "team" : "business";
}

// The teams someone is in; null = sees everything (the owner, or a
// guest's own space).
export function myTeamIdsIn(business: BusinessData, uid: string | null): string[] | null {
    if (!uid || business.solo || business.ownerUid === uid) return null;
    return business.employees.find((e) => e.uid === uid)?.teamIds ?? [];
}

// The meetings someone sees: everyone's, and their own teams'.
// 2026-12-11: myRank = your tier's rank; null = see everything (owner,
// solo, guest). A meeting with seenBy shows only to ranks at or above it.
export function meetingsFor(business: BusinessData, myTeamIds: string[] | null, myRank: number | null = null): Meeting[] {
    return (business.meetings ?? [])
        .filter((m) => !m.teamId || myTeamIds === null || myTeamIds.includes(m.teamId))
        .filter((m) => m.seenBy == null || myRank === null || myRank <= m.seenBy)
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

export function meetingEnd(meeting: Meeting): string {
    const [h, m] = meeting.start.split(":").map(Number);
    const total = h * 60 + m + meeting.minutes;
    const hh = Math.floor(total / 60) % 24, mm = total % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

// "2:30 PM" from "14:30", in the reader's own clock style.
export function clockTime(hhmm: string): string {
    const [h, m] = hhmm.split(":").map(Number);
    const d = new Date(2000, 0, 1, h, m);
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

// 2026-12-12 (Shaq, round 9): a deleted business can be recovered by its
// owner for this many days; after that it's gone.
export const DELETE_DAYS = 30;

// Days left to recover (0 = too late), or null when it isn't deleted.
export function recoverDaysLeft(deletedAt: string | null | undefined, now = Date.now()): number | null {
    if (!deletedAt) return null;
    const left = DELETE_DAYS - (now - Date.parse(deletedAt)) / 86400000;
    return Math.max(0, Math.ceil(left));
}

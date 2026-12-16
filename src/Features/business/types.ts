// ======================================================
// types.ts (business)           (added 2026-12-08)
// ------------------------------------------------------
// Payroll, bills, budget and team for Business mode.
// Money is kept in cents so totals never pick up
// rounding errors.
// ======================================================

import type { BusinessTier } from "./roles";
import type { FormatSpan } from "../notes/types";

export type PayFrequency = "weekly" | "biweekly" | "semimonthly" | "monthly";

// Everyone in the business, the owner included. Their tier says what
// they can do; payroll is part of the same record, switched on for the
// people you pay. Someone added by email who hasn't signed in yet has
// no uid: when they do, the business goes onto their own profile.
export interface Employee {
    id: string;
    name: string;
    email: string;
    // Their account (Profile.uid) once they've joined. This is the link to
    // the person: the same uid as their profile in Personal mode.
    uid: string | null;
    // 2026-12-09: the username they were invited by, if not by email.
    username?: string;
    // 2026-12-10: the smaller teams inside the business or group they're in
    // (BusinessData.teams). Missing = none.
    teamIds?: string[];
    tierId: string;
    onPayroll: boolean;
    // Pay per pay date, in cents.
    payCents: number;
    frequency: PayFrequency;
    // The first pay date (YYYY-MM-DD). Later dates follow the frequency.
    firstPayDate: string;
}

export type BillCategory = "supplier" | "parts" | "shipping" | "rent" | "utilities" | "other";

export type BillRepeat = "none" | "monthly";

export interface Bill {
    id: string;
    payee: string;
    category: BillCategory;
    amountCents: number;
    dueDate: string;
    repeat: BillRepeat;
    // Dates (YYYY-MM-DD) already paid, so a monthly bill can be
    // marked paid one month at a time.
    paidDates: string[];
    // 2026-12-09 (Shaq): when Mark paid was actually clicked, per due date
    // (due date -> ISO time). The due date stays the record of what was
    // owed; this is the record of when it was paid.
    paidAt?: Record<string, string>;
    paidBy?: Record<string, string>;
}

export interface IncomeSource {
    id: string;
    name: string;
    amountCents: number;
    // Day of the month it arrives (1-31, moved to the last day in short months).
    day: number;
}

export interface BudgetLine {
    id: string;
    name: string;
    // What you plan to spend each month, in cents.
    monthlyCents: number;
    // Which bills count against this line. Payroll counts against
    // a line named "Payroll" when one exists.
    category: BillCategory | "payroll";
}

export interface BusinessData {
    id: string;
    name: string;
    // The account that set the business up (Profile.uid; null for a guest).
    ownerUid: string | null;
    tiers: BusinessTier[];
    employees: Employee[];
    bills: Bill[];
    budget: BudgetLine[];
    // 2026-12-09: money on hand on a given day. The budget's running total
    // starts from it and adds money in, takes off money out, month by month.
    cash?: { amountCents: number; asOf: string };
    // 2026-12-09: money that comes in every month (sales, a client retainer,
    // an owner top-up) on a set day. Adds to the running total; bills and
    // payroll take away from it.
    income?: IncomeSource[];
    // The colour business items get on the Calendar. Tasks keep their
    // blue / yellow / green, so business items always stand apart.
    color?: string;
    updatedAt?: string;
    // 2026-12-09 (Shaq): true while the business is just you. It lives on
    // your device and in your own snapshot like your notes, with nothing
    // in the shared business database, until you make it a team
    // (makeTeamBusiness), which puts it in the cloud so you can invite people.
    solo?: boolean;
    // 2026-12-10 (Shaq, after a user interview): a business can be a group
    // instead, like a WhatsApp group of people looking for work. A group is
    // about people, teams and meetings; the money pages are off unless
    // switched on (features). Missing = "company".
    kind?: SpaceKind;
    // Which money pages are on. Missing = on for a company, off for a group.
    features?: Partial<Record<MoneyFeature, boolean>>;
    // Smaller teams inside it; people join them through Employee.teamIds.
    teams?: SmallTeam[];
    // Meetings on the shared calendar.
    meetings?: Meeting[];
    // 2026-12-11 (Shaq): the group's public page in the Open groups
    // directory. Only the owner sees and changes it. Missing = no page.
    publicProfile?: PublicProfile;
    // People the owner removed from an open group, so they can't join
    // again by themselves. The owner can let them back in.
    blocked?: BlockedPerson[];
    // 2026-12-12 (Shaq, round 9): the owner deleted it (ISO time). It's gone
    // for everyone, and the owner can recover it for 30 days (DELETE_DAYS).
    // People's own notes, tasks and pages are never part of it, so they keep them.
    deletedAt?: string | null;
    // 2026-12-12 (Shaq, round 9): false while the first-time setup (team or
    // business, then name and logo) hasn't been finished. Missing = done
    // (businesses made before the setup existed).
    setupDone?: boolean;
}

// 2026-12-11: what anyone can see about an open group, README-style.
export interface PublicProfile {
    // Listed in the directory, and anyone signed in can join.
    open: boolean;
    field: string;       // e.g. "Job seekers", "Music production"
    tagline: string;     // one line under the name
    about: string;       // the About page's text
    // 2026-12-11 (Shaq): formatted like a notebook page (highlight and
    // right-click: bold, size, underline...), no Markdown needed.
    aboutSpans?: FormatSpan[];
    // A small picture shrunk on the device (a data: URL, ~10 KB), kept in
    // the group's public page itself, so no file storage is needed.
    logo: string | null;
    links: PublicLink[];
    // New people join at this tier (the lowest one by default).
    joinTierId: string;
}

export interface PublicLink {
    label: string;  // the name they want shown, e.g. "Our WhatsApp"
    url: string;
}

export interface BlockedPerson {
    uid: string;
    name: string;
}

export type SpaceKind = "company" | "group";
export type MoneyFeature = "payroll" | "bills" | "budget" | "invoices";

export interface SmallTeam {
    id: string;
    name: string;
    icon?: string; // 2026-12-14 (Shaq): a team starts as just an icon and a name
}

// 2026-12-10: a meeting everyone in the business or group sees on the
// Calendar (or only one team, when teamId is set).
export interface Meeting {
    id: string;
    title: string;
    date: string;          // YYYY-MM-DD
    start: string;         // HH:MM, 24-hour
    minutes: number;       // how long
    teamId: string | null; // null = everyone
    where: string;         // a room, an address or a video-call link
    notes: string;
    createdBy: string | null; // uid; null for a guest's own space
    // 2026-12-11 (Shaq): "Who sees this" by tier. Only tiers ranked this
    // high or higher see it (1 = the top tier). Missing = everyone.
    seenBy?: number | null;
    // 2026-12-11: shown on the group's public page as an upcoming meeting
    // (title, day and time only; where it is shows after joining).
    onPublicPage?: boolean;
    // 2026-12-16 (Shaq): who came, as Employee ids. Ticked after the
    // meeting by whoever can change it. Missing = not marked yet.
    attended?: string[];
}

// One dated money item for the calendar: a pay date, a bill or an invoice.
export type PaymentKind = "payroll" | "bill" | "invoice" | "income";

export interface PaymentItem {
    id: string;
    kind: PaymentKind;
    date: string;
    label: string;
    amountCents: number;
    // Money out (payroll, bills) or in (invoices).
    direction: "out" | "in";
    paid: boolean;
    sourceId: string;
    // 2026-12-14 (Shaq): from your own budget (personalMoney.ts), shown in
    // its own colour, never the business's.
    personal?: boolean;
}

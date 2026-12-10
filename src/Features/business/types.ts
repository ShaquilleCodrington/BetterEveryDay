// ======================================================
// types.ts (business)           (added 2026-12-08)
// ------------------------------------------------------
// Payroll, bills, budget and team for Business mode.
// Money is kept in cents so totals never pick up
// rounding errors.
// ======================================================

import type { BusinessTier } from "./roles";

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
}

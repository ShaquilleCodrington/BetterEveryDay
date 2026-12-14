// ======================================================
// roles.ts                      (added 2026-12-08)
// ------------------------------------------------------
// Tiers: the levels of a business, named by the business.
// Rank 1 is the top (one Owner or CEO); each tier below can
// hold as many people as needed (2 Managers, 4 Assistant
// Managers...). Permissions belong to the tier, so everyone
// in a tier has the same access and nothing is set per person.
//
// A person's tier lives on their own profile
// (ProfileData.businesses), and on their Employee record.
// When businesses sync to Firestore, the same tier access
// is what the security rules check.
// ======================================================

export type BusinessArea = "team" | "payroll" | "bills" | "budget" | "invoices";

// 2026-12-09 (Shaq): "add" lets someone put entries in (a bill, a budget
// expense) without seeing the rest. "view" sees everything in the area;
// "edit" sees and changes it. Each level includes the one before it.
export type Access = "add" | "view" | "edit";

export const ACCESS_LEVELS: { id: Access | "none"; label: string }[] = [
    { id: "none", label: "None" },
    { id: "add", label: "Add only" },
    { id: "view", label: "View" },
    { id: "edit", label: "Edit" },
];

// Areas where "add only" makes sense: you can hand in a bill or an
// expense without seeing the books. Team and payroll are all or nothing.
export const ADD_ONLY_AREAS: BusinessArea[] = ["bills", "budget", "invoices"];

export const BUSINESS_AREAS: { id: BusinessArea; label: string }[] = [
    { id: "team", label: "Team" },
    { id: "payroll", label: "Payroll" },
    { id: "bills", label: "Bills" },
    { id: "budget", label: "Budget" },
    { id: "invoices", label: "Invoices" },
];

export interface BusinessTier {
    id: string;
    name: string;
    // 1 = top. Lower numbers manage higher numbers.
    rank: number;
    // Areas left out can't be seen at all.
    access: Partial<Record<BusinessArea, Access>>;
}

// What a new business starts with; the owner renames, adds or removes.
// 2026-12-09: to start, only the owner sees the money. Everyone else can
// add bills, expenses and invoices, and the owner opens up more from there.
export function defaultTiers(): BusinessTier[] {
    return [
        {
            id: crypto.randomUUID(),
            name: "Owner",
            rank: 1,
            access: { team: "edit", payroll: "edit", bills: "edit", budget: "edit", invoices: "edit" },
        },
        {
            id: crypto.randomUUID(),
            name: "Manager",
            rank: 2,
            access: { team: "view", bills: "add", budget: "add", invoices: "add" },
        },
        {
            id: crypto.randomUUID(),
            name: "Associate", // 2026-12-12 (Shaq): was "Staff"
            rank: 3,
            access: { bills: "add", invoices: "add" },
        },
    ];
}

const LEVEL: Record<Access, number> = { add: 1, view: 2, edit: 3 };

export function can(tier: BusinessTier | null, area: BusinessArea, access: Access): boolean {
    const granted = tier?.access[area];
    return !!granted && LEVEL[granted] >= LEVEL[access];
}

// Team editors only manage tiers below their own, so a Manager can't
// change the Owner or another Manager.
export function canManage(mine: BusinessTier | null, theirs: BusinessTier | undefined): boolean {
    return !!theirs && can(mine, "team", "edit") && mine!.rank < theirs.rank;
}

// Which payments on the hub and the Calendar a tier may see: pay dates
// need payroll, bill dates need bills, invoices need invoices (view or
// more; "add only" doesn't show other people's entries).
const PAYMENT_AREA: Record<"payroll" | "bill" | "invoice" | "income", BusinessArea> = {
    payroll: "payroll",
    bill: "bills",
    invoice: "invoices",
    income: "budget",
};

export function canSeePayment(tier: BusinessTier | null, kind: "payroll" | "bill" | "invoice" | "income"): boolean {
    return can(tier, PAYMENT_AREA[kind], "view");
}

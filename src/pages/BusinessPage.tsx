// ======================================================
// BusinessPage.tsx              (added 2026-12-08)
// ------------------------------------------------------
// The Business hub, shown in Business mode. Its sections
// are pages in the Sidebar (Data/workspaceMode.ts):
//   /business          what's coming up, and your invoices
//   /business/payroll  who you pay, how much, how often
//   /business/bills    suppliers, parts, shipping, rent...
//   /business/budget   planned per month vs scheduled
//   /business/team     tiers and the people in them
// Invoices themselves are made in the existing editor (/invoice).
//
// Every dated money item also shows on the Calendar
// (Features/business/paymentSchedule.ts).
//
// What you can see and change follows your tier, which
// is kept on your profile (Features/business/roles.ts).
// Setting up a business puts you in its top tier.
// ======================================================

import FocusTabs from "../Components/Dashboard/FocusTabs";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileDown } from "lucide-react";
import { ensureSoloBusiness, makeTeamBusiness, useBusiness } from "../Features/business/businessStorage";
import {
    billDates,
    budgetForMonth,
    incomeDates,
    payDates,
    DEFAULT_BUSINESS_COLOR,
    monthMoney,
    runningTotals,
    formatMoney,
    invoiceTotalCents,
    parseMoney,
    paymentsBetween,
} from "../Features/business/paymentSchedule";
import { ACCESS_LEVELS, ADD_ONLY_AREAS, BUSINESS_AREAS, can, canManage, canSeePayment } from "../Features/business/roles";
import type { Access, BusinessArea, BusinessTier } from "../Features/business/roles";
import type {
    Bill,
    BillCategory,
    BudgetLine,
    BusinessData,
    Employee,
    IncomeSource,
    PayFrequency,
} from "../Features/business/types";
import { getInvoices } from "../Features/invoice/invoiceStorage";
import { auth } from "../Services/firebase/config";
import { sendInviteLink } from "../Services/firebase/auth";
import { addBudgetRequest, createInvite } from "../Features/business/businessCloud";
import { cleanUsername, findPerson, type PersonCard } from "../Data/personStorage";
import { useSyncState } from "../Features/business/businessStorage";
import { loadLogo } from "../Features/invoice/invoiceLogo";
import { downloadInvoicePdf } from "../Features/document/exportPdf";
import { createCalendarDate, parseCalendarDate } from "../Features/Calendar/calendar";
import { MeetingsPanel, PublicPagePanel, SmallTeams, SpaceSettings } from "../Features/business/GroupPanels";
import { featureOn, spaceKind } from "../Features/business/features";
import type { MoneyFeature } from "../Features/business/types";

type Section = "payroll" | "bills" | "budget" | "team";

const FREQUENCY_LABELS: Record<PayFrequency, string> = {
    weekly: "Weekly",
    biweekly: "Every 2 weeks",
    semimonthly: "15th and last day",
    monthly: "Monthly",
};

const CATEGORY_LABELS: Record<BillCategory, string> = {
    supplier: "Supplier",
    parts: "Parts",
    shipping: "Shipping",
    rent: "Rent",
    utilities: "Utilities",
    other: "Other",
};

function today(): string {
    return createCalendarDate(new Date());
}

function daysFromToday(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return createCalendarDate(date);
}

function shortDate(date: string): string {
    return parseCalendarDate(date).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
    });
}

// What every tab gets from the page.
interface TabProps {
    business: BusinessData;
    tier: BusinessTier | null;
    update: (change: (current: BusinessData) => BusinessData) => void;
}

export default function BusinessPage() {
    const { business, tier, update } = useBusiness();
    const { section } = useParams<{ section?: Section }>();

    // 2026-12-09 (Shaq): no set-up step. The first visit makes a business
    // that is just you (ensureSoloBusiness); you can make it a team later.
    if (!business) return <SoloStarting />;

    const props: TabProps = { business, tier, update };

    // 2026-12-09 (Shaq): the business pages sit under the same folder tabs
    // as the Dashboard, carrying the business pages.
    return (
        <div className="dashboard-page">
        <FocusTabs variant="inline" />
        <div
            className="business-page dashboard-folder"
            style={{ ["--business-color" as string]: business.color ?? DEFAULT_BUSINESS_COLOR }}
        >
            <div className="business-page__header">
                <h1>
                    <input
                        className="business-page__name"
                        value={business.name}
                        placeholder={spaceKind(business) === "group" ? "Your group's name" : "Your business name"}
                        disabled={!can(tier, "team", "edit")}
                        onChange={(event) =>
                            update((current) => ({ ...current, name: event.target.value }))
                        }
                    />
                </h1>
                <div className="business-page__meta">
                    {/* Business items' colour on the Calendar. */}
                    <label className="business-page__color">
                        Calendar colour
                        <input
                            type="color"
                            value={business.color ?? DEFAULT_BUSINESS_COLOR}
                            disabled={!can(tier, "team", "edit")}
                            onChange={(event) =>
                                update((current) => ({ ...current, color: event.target.value }))
                            }
                        />
                    </label>
                    {tier && <span className="business-page__role">You: {tier.name}</span>}
                    <SyncNote cloud={!!auth.currentUser && !!business.ownerUid && !business.solo} solo={!!business.solo} />
                </div>
            </div>

            {!section && (
                <>
                    {/* 2026-12-10: a group leads with its meetings. */}
                    {spaceKind(business) === "group" && <MeetingsPanel {...props} />}
                    {can(tier, "budget", "view") && featureOn(business, "budget") && (
                        <section className="glass-panel business-panel">
                            <h2>This month</h2>
                            <MonthSummary business={business} invoices={getInvoices()} />
                        </section>
                    )}
                    <ComingUp {...props} />
                    {featureOn(business, "invoices") && <InvoicesTab {...props} />}
                    {spaceKind(business) !== "group" && <MeetingsPanel {...props} />}
                    <SpaceSettings {...props} />
                    <PublicPagePanel {...props} />
                </>
            )}
            {section === "payroll" && (featureOn(business, "payroll") ? <PayrollTab {...props} /> : <SwitchedOff feature="payroll" {...props} />)}
            {section === "bills" && (featureOn(business, "bills") ? <BillsTab {...props} /> : <SwitchedOff feature="bills" {...props} />)}
            {section === "budget" && (featureOn(business, "budget") ? <BudgetTab {...props} /> : <SwitchedOff feature="budget" {...props} />)}
            {section === "team" && <><TeamTab {...props} /><SmallTeams {...props} /></>}
        </div>
        </div>
    );
}

// ── A money page that's switched off (2026-12-10) ───────────────────────────
function SwitchedOff({ feature, business, tier, update }: TabProps & { feature: MoneyFeature }) {
    const label = feature[0].toUpperCase() + feature.slice(1);
    const canChange = business.solo || business.ownerUid === auth.currentUser?.uid || tier?.rank === 1;
    return (
        <section className="glass-panel business-panel">
            <h2>{label} is switched off</h2>
            <p className="business-muted">
                This {spaceKind(business) === "group" ? "group" : "business"} doesn't use {label.toLowerCase()}.
            </p>
            {canChange && (
                <button
                    className="business-link"
                    onClick={() => update((current) => ({ ...current, features: { ...(current.features ?? {}), [feature]: true } }))}
                >
                    Switch {label.toLowerCase()} on
                </button>
            )}
        </section>
    );
}

// ── First visit (2026-12-09): your solo business is being made ─────────────
function SoloStarting() {
    useEffect(() => { void ensureSoloBusiness(); }, []);
    return <section className="glass-panel business-panel"><p className="business-muted">Getting your business ready…</p></section>;
}

// ── Solo: just you, until you make it a team (2026-12-09, Shaq) ─────────────
function MakeTeam({ business }: { business: BusinessData }) {
    const [name, setName] = useState(business.name);
    const [state, setState] = useState<"idle" | "working" | "failed">("idle");
    const signedIn = !!auth.currentUser;
    return (
        <section className="glass-panel business-panel business-solo">
            <h2>Just you for now</h2>
            <p className="business-muted">
                {spaceKind(business) === "group"
                    ? "This group is just you so far. It's saved with your own notes and tasks. When you want people in it, make it a team, then invite them by @username or email. Everything you've set up comes with it."
                    : "This business is yours alone. It's saved with your own notes and tasks and syncs between your devices like they do. Everything works: bills, payroll, budget, invoices. When you want other people in it, make it a team. Everything you've entered comes with it."}
            </p>
            {signedIn ? (
                <div className="business-solo__row">
                    <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" aria-label="Name" />
                    <button
                        className="btn-primary"
                        disabled={state === "working"}
                        onClick={() => {
                            setState("working");
                            void makeTeamBusiness(name).then((ok) => setState(ok ? "idle" : "failed"));
                        }}
                    >
                        {state === "working" ? "Making it a team…" : "Make it a team"}
                    </button>
                </div>
            ) : (
                <p className="business-muted">Sign in to make it a team and invite people.</p>
            )}
            {state === "failed" && <p className="business-muted">That didn't go through. Check your connection and try again.</p>}
        </section>
    );
}

// ── Coming up: the next 30 days of money in and out ─────────────────────────
function ComingUp({ business, tier }: TabProps) {
    const invoices = useState(getInvoices)[0];
    // Only what your tier may see: no pay dates without payroll access.
    // 2026-12-10: and only from the money pages that are switched on.
    const FEATURE_OF = { payroll: "payroll", bill: "bills", invoice: "invoices", income: "budget" } as const;
    const items = paymentsBetween(business, invoices, today(), daysFromToday(30)).filter((item) =>
        canSeePayment(tier, item.kind) && featureOn(business, FEATURE_OF[item.kind])
    );
    if (!featureOn(business, "payroll") && !featureOn(business, "bills") && !featureOn(business, "invoices")) return null;
    if (!canSeePayment(tier, "payroll") && !canSeePayment(tier, "bill") && !canSeePayment(tier, "invoice")) {
        return null;
    }
    const out = items.filter((item) => item.direction === "out" && !item.paid);
    const totalOut = out.reduce((sum, item) => sum + item.amountCents, 0);

    return (
        <section className="glass-panel business-panel">
            <h2>Next 30 days</h2>
            <p className="business-muted">
                {out.length === 0
                    ? "Nothing due. Add employees on Payroll or bills on Bills and they'll show here and on the Calendar."
                    : `${formatMoney(totalOut)} going out across ${out.length} payment${out.length === 1 ? "" : "s"}.`}
            </p>
            <ul className="business-list">
                {items.map((item) => (
                    <li key={item.id} className="business-row">
                        <span className="business-row__date">{shortDate(item.date)}</span>
                        <span className="business-row__label">{item.label}</span>
                        <span className="business-row__amount">
                            {item.direction === "in" ? "+" : "−"}
                            {formatMoney(item.amountCents)}
                        </span>
                    </li>
                ))}
            </ul>
            <Link to="/calendar" className="business-link">Open the Calendar</Link>
        </section>
    );
}

// ── Payroll: the people you pay, from the same employee list as Team ─────────
function PayrollTab({ business, tier, update: updateBusiness }: TabProps) {
    const canView = can(tier, "payroll", "view");
    const canEdit = can(tier, "payroll", "edit");

    if (!canView) return <NoAccess what="payroll" />;

    const tiersById = new Map(business.tiers.map((item) => [item.id, item]));
    const lowest = [...business.tiers].sort((a, b) => b.rank - a.rank)[0];
    const paid = business.employees.filter((employee) => employee.onPayroll);
    const notPaid = business.employees.filter((employee) => !employee.onPayroll);

    function addEmployee() {
        const employee: Employee = {
            id: crypto.randomUUID(),
            name: "",
            email: "",
            uid: null,
            tierId: lowest?.id ?? "",
            onPayroll: true,
            payCents: 0,
            frequency: "biweekly",
            firstPayDate: today(),
        };
        updateBusiness((current) => ({ ...current, employees: [...current.employees, employee] }));
    }

    function change(id: string, patch: Partial<Employee>) {
        updateBusiness((current) => ({
            ...current,
            employees: current.employees.map((employee) =>
                employee.id === id ? { ...employee, ...patch } : employee
            ),
        }));
    }

    return (
        <section className="glass-panel business-panel">
            <h2>Payroll</h2>
            <p className="business-muted">
                Everyone on the team is an employee; payroll is the ones you pay. Pay dates go on the
                Calendar. This tracks payroll; it doesn't send money.
            </p>
            <div className="business-table">
                {paid.map((employee) => (
                    <div key={employee.id} className="business-table__row">
                        <input
                            placeholder="Name"
                            value={employee.name}
                            disabled={!canEdit}
                            onChange={(event) => change(employee.id, { name: event.target.value })}
                        />
                        <span className="business-chip">{tiersById.get(employee.tierId)?.name ?? "No tier"}</span>
                        <MoneyInput
                            cents={employee.payCents}
                            disabled={!canEdit}
                            onChange={(payCents) => change(employee.id, { payCents })}
                        />
                        <select
                            value={employee.frequency}
                            disabled={!canEdit}
                            onChange={(event) =>
                                change(employee.id, { frequency: event.target.value as PayFrequency })
                            }
                        >
                            {Object.entries(FREQUENCY_LABELS).map(([id, label]) => (
                                <option key={id} value={id}>{label}</option>
                            ))}
                        </select>
                        <label className="business-field">
                            <span>First pay date</span>
                            <input
                                type="date"
                                value={employee.firstPayDate}
                                disabled={!canEdit}
                                onChange={(event) => change(employee.id, { firstPayDate: event.target.value })}
                            />
                        </label>
                        {canEdit && (
                            <button onClick={() => change(employee.id, { onPayroll: false })}>Take off payroll</button>
                        )}
                    </div>
                ))}
            </div>
            {canEdit && notPaid.length > 0 && (
                <p className="business-muted">
                    Not on payroll:{" "}
                    {notPaid.map((employee) => (
                        <button
                            key={employee.id}
                            className="business-chip business-chip--button"
                            onClick={() => change(employee.id, { onPayroll: true })}
                        >
                            + {employee.name || "Unnamed"}
                        </button>
                    ))}
                </p>
            )}
            {canEdit && <button className="btn-primary" onClick={addEmployee}>+ Add employee</button>}
        </section>
    );
}

// ── Bills: suppliers, parts, shipping, anything with a due date ─────────────
// Suggested features shown here: (1) what's due with Overdue / Due soon /
// Paid and a Mark paid button, (2) this month's totals by category.
function BillsTab({ business, tier, update: updateBusiness }: TabProps) {
    const canView = can(tier, "bills", "view");
    const canEdit = can(tier, "bills", "edit");

    // "Add only": hand in a bill without seeing the others.
    if (!canView) {
        return can(tier, "bills", "add")
            ? <AddOnlyBill update={updateBusiness} />
            : <NoAccess what="bills" />;
    }

    function addBill() {
        const bill: Bill = {
            id: crypto.randomUUID(),
            payee: "",
            category: "supplier",
            amountCents: 0,
            dueDate: today(),
            repeat: "none",
            paidDates: [],
        };
        updateBusiness((current) => ({ ...current, bills: [...current.bills, bill] }));
    }

    function change(id: string, patch: Partial<Bill>) {
        updateBusiness((current) => ({
            ...current,
            bills: current.bills.map((bill) => (bill.id === id ? { ...bill, ...patch } : bill)),
        }));
    }

    function remove(id: string) {
        updateBusiness((current) => ({
            ...current,
            bills: current.bills.filter((bill) => bill.id !== id),
        }));
    }

    // Feature 1: each due date from the last 30 days to 45 days ahead.
    function togglePaid(id: string, date: string) {
        updateBusiness((current) => ({
            ...current,
            bills: current.bills.map((bill) =>
                bill.id !== id
                    ? bill
                    : {
                          ...bill,
                          paidDates: bill.paidDates.includes(date)
                              ? bill.paidDates.filter((paidDate) => paidDate !== date)
                              : [...bill.paidDates, date],
                          // 2026-12-09: also when it was clicked, and by whom.
                          ...paidStamp(bill, date, !bill.paidDates.includes(date)),
                      }
            ),
        }));
    }

    const due = business.bills
        .flatMap((bill) =>
            billDates(bill, daysFromToday(-30), daysFromToday(45)).map((date) => ({
                bill,
                date,
                status: billStatus(date, bill.paidDates.includes(date), bill.paidAt?.[date]),
            }))
        )
        .filter((item) => item.status.kind !== "paid" || item.date >= daysFromToday(-7))
        .sort((a, b) => a.date.localeCompare(b.date));

    // Feature 2: this month's bills by category.
    const now = new Date();
    const monthStart = createCalendarDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const monthEnd = createCalendarDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const byCategory = new Map<BillCategory, number>();
    for (const bill of business.bills) {
        const count = billDates(bill, monthStart, monthEnd).length;
        if (count) byCategory.set(bill.category, (byCategory.get(bill.category) ?? 0) + count * bill.amountCents);
    }
    const overdueCents = due
        .filter((item) => item.status.kind === "overdue")
        .reduce((sum, item) => sum + item.bill.amountCents, 0);

    return (
        <>
            <section className="glass-panel business-panel">
                <h2>This month by category</h2>
                <div className="business-totals">
                    {[...byCategory].map(([category, cents]) => (
                        <div key={category} className="business-total">
                            <span>{CATEGORY_LABELS[category]}</span>
                            <strong>{formatMoney(cents)}</strong>
                        </div>
                    ))}
                    {overdueCents > 0 && (
                        <div className="business-total business-total--overdue">
                            <span>Overdue</span>
                            <strong>{formatMoney(overdueCents)}</strong>
                        </div>
                    )}
                    {byCategory.size === 0 && <p className="business-muted">No bills due this month.</p>}
                </div>
            </section>

            <section className="glass-panel business-panel">
                <h2>Coming due</h2>
                <ul className="business-list">
                    {due.map(({ bill, date, status }) => (
                        <li key={`${bill.id}:${date}`} className="business-row">
                            <span className="business-row__date">{shortDate(date)}</span>
                            <span className="business-row__label">
                                {bill.payee || "Bill"}
                                <span className={`business-status business-status--${status.kind}`}>{status.label}</span>
                            </span>
                            <span className="business-row__amount">{formatMoney(bill.amountCents)}</span>
                            {canEdit && (
                                <button onClick={() => togglePaid(bill.id, date)}>
                                    {status.kind === "paid" ? "Undo" : "Mark paid"}
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
                {due.length === 0 && <p className="business-muted">Nothing due in the next 45 days.</p>}
            </section>

            <section className="glass-panel business-panel">
                <h2>Your bills</h2>
                <p className="business-muted">
                    Supplier, parts and shipping payments and other bills. Due dates go on the Calendar.
                </p>
            <div className="business-table">
                    {business.bills.map((bill) => (
                        <div key={bill.id} className="business-table__row">
                            <input
                                placeholder="Who you pay"
                                value={bill.payee}
                                disabled={!canEdit}
                                onChange={(event) => change(bill.id, { payee: event.target.value })}
                            />
                            <select
                                value={bill.category}
                                disabled={!canEdit}
                                onChange={(event) =>
                                    change(bill.id, { category: event.target.value as BillCategory })
                                }
                            >
                                {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
                                    <option key={id} value={id}>{label}</option>
                                ))}
                            </select>
                            <MoneyInput
                                cents={bill.amountCents}
                                disabled={!canEdit}
                                onChange={(amountCents) => change(bill.id, { amountCents })}
                            />
                            <label className="business-field">
                                <span>Due</span>
                                <input
                                    type="date"
                                    value={bill.dueDate}
                                    disabled={!canEdit}
                                    onChange={(event) => change(bill.id, { dueDate: event.target.value })}
                                />
                            </label>
                            <select
                                value={bill.repeat}
                                disabled={!canEdit}
                                onChange={(event) =>
                                    change(bill.id, { repeat: event.target.value as Bill["repeat"] })
                                }
                            >
                                <option value="none">One time</option>
                                <option value="monthly">Every month</option>
                            </select>
                            {canEdit && <button onClick={() => remove(bill.id)}>Remove</button>}
                        </div>
                    ))}
                </div>
                {canEdit && <button className="btn-primary" onClick={addBill}>+ Add bill</button>}
            </section>
        </>
    );
}

// Marking paid records the moment (and who); undoing removes it.
function paidStamp(bill: Bill, date: string, paying: boolean): Pick<Bill, "paidAt" | "paidBy"> {
    const paidAt = { ...(bill.paidAt ?? {}) };
    const paidBy = { ...(bill.paidBy ?? {}) };
    if (paying) {
        paidAt[date] = new Date().toISOString();
        paidBy[date] = auth.currentUser?.uid ?? "";
    } else {
        delete paidAt[date];
        delete paidBy[date];
    }
    return { paidAt, paidBy };
}

// Where a bill's due date stands today.
function billStatus(date: string, paid: boolean, paidAt?: string): { kind: "paid" | "overdue" | "soon" | "later"; label: string } {
    if (paid) {
        if (!paidAt) return { kind: "paid", label: "Paid" };
        const when = new Date(paidAt);
        const day = createCalendarDate(when);
        return {
            kind: "paid",
            label: day === date
                ? "Paid on the due date"
                : `Paid ${shortDate(day)}${day > date ? " (late)" : " (early)"}`,
        };
    }
    const days = Math.round(
        (parseCalendarDate(date).getTime() - parseCalendarDate(today()).getTime()) / 86_400_000
    );
    if (days < 0) return { kind: "overdue", label: `Overdue ${-days} day${days === -1 ? "" : "s"}` };
    if (days === 0) return { kind: "soon", label: "Due today" };
    if (days <= 7) return { kind: "soon", label: `Due in ${days} day${days === 1 ? "" : "s"}` };
    return { kind: "later", label: `In ${days} days` };
}

// ── Budget: planned per month vs what's scheduled ───────────────────────────
// Suggested features shown here: (1) pick any month, (2) a bar per line
// with what's left, plus last month's leftover carried over, (3) spending
// that no budget line covers.
function BudgetTab({ business, tier, update: updateBusiness }: TabProps) {
    const canView = can(tier, "budget", "view");
    const canEdit = can(tier, "budget", "edit");
    const [month, setMonth] = useState(() => {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth() };
    });

    if (!canView) {
        return can(tier, "budget", "add")
            ? <AddOnlyExpense business={business} update={updateBusiness} />
            : <NoAccess what="the budget" />;
    }

    const totals = budgetForMonth(business, month.year, month.month);
    const previous = new Date(month.year, month.month - 1, 1);
    const lastMonth = new Map(
        budgetForMonth(business, previous.getFullYear(), previous.getMonth()).map((total) => [total.lineId, total])
    );
    const totalsById = new Map(totals.map((total) => [total.lineId, total]));

    // Feature 3: scheduled money out whose category has no line.
    const covered = new Set(business.budget.map((line) => line.category));
    const from = createCalendarDate(new Date(month.year, month.month, 1));
    const to = createCalendarDate(new Date(month.year, month.month + 1, 0));
    const billsById = new Map(business.bills.map((bill) => [bill.id, bill]));
    const unbudgeted = paymentsBetween(business, [], from, to).filter((item) =>
        item.kind === "payroll"
            ? !covered.has("payroll")
            : !covered.has(billsById.get(item.sourceId)?.category ?? "other")
    );
    const unbudgetedCents = unbudgeted.reduce((sum, item) => sum + item.amountCents, 0);

    function addLine() {
        const line: BudgetLine = { id: crypto.randomUUID(), name: "", monthlyCents: 0, category: "supplier" };
        updateBusiness((current) => ({ ...current, budget: [...current.budget, line] }));
    }

    function change(id: string, patch: Partial<BudgetLine>) {
        updateBusiness((current) => ({
            ...current,
            budget: current.budget.map((line) => (line.id === id ? { ...line, ...patch } : line)),
        }));
    }

    function remove(id: string) {
        updateBusiness((current) => ({
            ...current,
            budget: current.budget.filter((line) => line.id !== id),
        }));
    }

    function moveMonth(change: number) {
        const next = new Date(month.year, month.month + change, 1);
        setMonth({ year: next.getFullYear(), month: next.getMonth() });
    }

    return (
        <>
        <MoneyOnHand business={business} canEdit={canEdit} update={updateBusiness} />
        <RecurringPayments business={business} tier={tier} />
        <section className="glass-panel business-panel">
            <div className="business-month">
                <button onClick={() => moveMonth(-1)} aria-label="Previous month">‹</button>
                <h2>
                    Budget for{" "}
                    {new Date(month.year, month.month, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                </h2>
                <button onClick={() => moveMonth(1)} aria-label="Next month">›</button>
            </div>
            <p className="business-muted">
                What you plan to spend each month, against the payroll and bills scheduled that month.
                Anything left from last month carries over.
            </p>
            <div className="business-table">
                {business.budget.map((line) => {
                    const scheduled = totalsById.get(line.id)?.scheduledCents ?? 0;
                    const prior = lastMonth.get(line.id);
                    // Only carry over from a month that had spending on this line, so a
                    // line doesn't start with a free month before anything was scheduled.
                    const carried =
                        prior && prior.scheduledCents > 0 ? Math.max(0, prior.plannedCents - prior.scheduledCents) : 0;
                    const available = line.monthlyCents + carried;
                    const used = available > 0 ? Math.min(1, scheduled / available) : 0;
                    const over = scheduled > available && available > 0;
                    return (
                        <div key={line.id} className="business-budget-line">
                            <div className="business-table__row">
                                <input
                                    placeholder="Line name"
                                    value={line.name}
                                    disabled={!canEdit}
                                    onChange={(event) => change(line.id, { name: event.target.value })}
                                />
                                <select
                                    value={line.category}
                                    disabled={!canEdit}
                                    onChange={(event) =>
                                        change(line.id, { category: event.target.value as BudgetLine["category"] })
                                    }
                                >
                                    <option value="payroll">Payroll</option>
                                    {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
                                        <option key={id} value={id}>{label}</option>
                                    ))}
                                </select>
                                <MoneyInput
                                    cents={line.monthlyCents}
                                    disabled={!canEdit}
                                    onChange={(monthlyCents) => change(line.id, { monthlyCents })}
                                />
                                {canEdit && <button onClick={() => remove(line.id)}>Remove</button>}
                            </div>
                            <div className={`business-bar${over ? " business-bar--over" : ""}`}>
                                <span style={{ width: `${used * 100}%` }} />
                            </div>
                            <p className="business-budget">
                                {formatMoney(scheduled)} of {formatMoney(available)}
                                {carried > 0 && ` (includes ${formatMoney(carried)} carried over)`}
                                {" · "}
                                {over
                                    ? `${formatMoney(scheduled - available)} over`
                                    : `${formatMoney(available - scheduled)} left`}
                            </p>
                        </div>
                    );
                })}
            </div>
            {unbudgeted.length > 0 && (
                <div className="business-unbudgeted">
                    <strong>Not in your budget: {formatMoney(unbudgetedCents)}</strong>
                    <span className="business-muted">
                        {" "}{unbudgeted.map((item) => item.label).filter((label, i, all) => all.indexOf(label) === i).join(", ")}
                    </span>
                </div>
            )}
            {canEdit && <button className="btn-primary" onClick={addLine}>+ Add budget line</button>}
        </section>
        </>
    );
}

// ── Money on hand and the running total (2026-12-09) ────────────────────────
// Put in what the business has today; each month then adds invoices in and
// takes off payroll and bills, so the balance follows as entries change.
function MoneyOnHand({
    business,
    canEdit,
    update: updateBusiness,
}: {
    business: BusinessData;
    canEdit: boolean;
    update: TabProps["update"];
}) {
    const invoices = useState(getInvoices)[0];
    const cash = business.cash;
    const months = runningTotals(business, invoices, 6);

    function setCash(patch: Partial<NonNullable<BusinessData["cash"]>>) {
        updateBusiness((current) => ({
            ...current,
            cash: { amountCents: 0, asOf: today(), ...current.cash, ...patch },
        }));
    }

    return (
        <section className="glass-panel business-panel">
            <h2>Money</h2>
            <p className="business-muted">
                What the business has, what comes in each month, and what bills and payroll take away.
                It all adds up here and on the Calendar as you change things.
            </p>
            <div className="business-cash">
                <label className="business-field">
                    <span>Amount</span>
                    <MoneyInput
                        cents={cash?.amountCents ?? 0}
                        disabled={!canEdit}
                        onChange={(amountCents) => setCash({ amountCents })}
                    />
                </label>
                <label className="business-field">
                    <span>As of</span>
                    <input
                        type="date"
                        value={cash?.asOf ?? today()}
                        disabled={!canEdit}
                        onChange={(event) => setCash({ asOf: event.target.value })}
                    />
                </label>
            </div>
            <IncomeEditor business={business} canEdit={canEdit} update={updateBusiness} />
            <MonthSummary business={business} invoices={invoices} />
            {months.length > 0 ? (
                <div className="business-running">
                    <div className="business-running__row business-running__row--head">
                        <span>Month</span>
                        <span>Money in</span>
                        <span>Bills</span>
                        <span>Payroll</span>
                        <span>End of month</span>
                    </div>
                    {months.map((total, index) => (
                        <div key={`${total.year}-${total.month}`} className="business-running__row">
                            <span>
                                {new Date(total.year, total.month, 1).toLocaleDateString(undefined, {
                                    month: "short",
                                    year: "numeric",
                                })}
                                {/* The first row starts the day after the amount was counted,
                                    so it can be smaller than "This month" above. */}
                                {index === 0 && business.cash && (
                                    <small className="business-muted"> after {shortDate(business.cash.asOf)}</small>
                                )}
                            </span>
                            <span className="business-running__in">+{formatMoney(total.inCents)}</span>
                            <span>−{formatMoney(total.billsCents)}</span>
                            <span>−{formatMoney(total.payrollCents)}</span>
                            <strong className={total.endCents < 0 ? "business-running__low" : undefined}>
                                {formatMoney(total.endCents)}
                            </strong>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="business-muted">Put in what the business has today to see a running total.</p>
            )}
        </section>
    );
}

// This month in one line: money in, minus bills, minus payroll, what's left.
function MonthSummary({ business, invoices }: { business: BusinessData; invoices: ReturnType<typeof getInvoices> }) {
    const now = new Date();
    const from = createCalendarDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const to = createCalendarDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const money = monthMoney(business, invoices, from, to);
    const left = money.inCents - money.outCents;
    return (
        <div className="business-sum" aria-label="This month">
            <div><span>Money in</span><strong className="business-running__in">{formatMoney(money.inCents)}</strong></div>
            <span className="business-sum__op">−</span>
            <div><span>Bills</span><strong>{formatMoney(money.billsCents)}</strong></div>
            <span className="business-sum__op">−</span>
            <div><span>Payroll</span><strong>{formatMoney(money.payrollCents)}</strong></div>
            <span className="business-sum__op">=</span>
            <div>
                <span>Left this month</span>
                <strong className={left < 0 ? "business-running__low" : undefined}>{formatMoney(left)}</strong>
            </div>
        </div>
    );
}

// Money that comes in every month, on a set day.
function IncomeEditor({
    business,
    canEdit,
    update: updateBusiness,
}: {
    business: BusinessData;
    canEdit: boolean;
    update: TabProps["update"];
}) {
    const income = business.income ?? [];

    function change(id: string, patch: Partial<IncomeSource>) {
        updateBusiness((current) => ({
            ...current,
            income: (current.income ?? []).map((item) => (item.id === id ? { ...item, ...patch } : item)),
        }));
    }

    function add() {
        const source: IncomeSource = { id: crypto.randomUUID(), name: "", amountCents: 0, day: 1 };
        updateBusiness((current) => ({ ...current, income: [...(current.income ?? []), source] }));
    }

    function remove(id: string) {
        updateBusiness((current) => ({
            ...current,
            income: (current.income ?? []).filter((item) => item.id !== id),
        }));
    }

    return (
        <div className="business-income">
            <h3>Money coming in each month</h3>
            {income.map((item) => (
                <div key={item.id} className="business-table__row">
                    <input
                        placeholder="Where it comes from"
                        value={item.name}
                        disabled={!canEdit}
                        onChange={(event) => change(item.id, { name: event.target.value })}
                    />
                    <MoneyInput
                        cents={item.amountCents}
                        disabled={!canEdit}
                        onChange={(amountCents) => change(item.id, { amountCents })}
                    />
                    <label className="business-field business-field--inline">
                        <span>Day</span>
                        <input
                            type="number"
                            min={1}
                            max={31}
                            value={item.day}
                            disabled={!canEdit}
                            onChange={(event) => change(item.id, { day: Number(event.target.value) || 1 })}
                        />
                    </label>
                    {canEdit && <button onClick={() => remove(item.id)}>Remove</button>}
                </div>
            ))}
            {income.length === 0 && (
                <p className="business-muted">Invoices count as money in. Add anything else that comes in monthly.</p>
            )}
            {canEdit && <button className="business-link" onClick={add}>+ Add money in</button>}
        </div>
    );
}

// ── "Add only" forms (2026-12-09) ────────────────────────────────────────────
// For tiers that can put entries in without seeing the rest. They see only
// what they added on this visit.
function AddOnlyBill({ update: updateBusiness }: { update: TabProps["update"] }) {
    const [draft, setDraft] = useState({ payee: "", category: "supplier" as BillCategory, amountCents: 0, dueDate: today() });
    const [added, setAdded] = useState<string[]>([]);

    function submit() {
        const bill: Bill = { id: crypto.randomUUID(), ...draft, repeat: "none", paidDates: [] };
        updateBusiness((current) => ({ ...current, bills: [...current.bills, bill] }));
        setAdded((list) => [...list, `${draft.payee} · ${formatMoney(draft.amountCents)} · due ${shortDate(draft.dueDate)}`]);
        setDraft({ payee: "", category: draft.category, amountCents: 0, dueDate: today() });
    }

    return (
        <section className="glass-panel business-panel">
            <h2>Add a bill</h2>
            <p className="business-muted">
                You can add bills for the business. Only the tiers with access see the full list.
            </p>
            <div className="business-table__row">
                <input
                    placeholder="Who it's to"
                    value={draft.payee}
                    onChange={(event) => setDraft({ ...draft, payee: event.target.value })}
                />
                <select
                    value={draft.category}
                    onChange={(event) => setDraft({ ...draft, category: event.target.value as BillCategory })}
                >
                    {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
                        <option key={id} value={id}>{label}</option>
                    ))}
                </select>
                <MoneyInput cents={draft.amountCents} onChange={(amountCents) => setDraft({ ...draft, amountCents })} />
                <input
                    type="date"
                    value={draft.dueDate}
                    onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
                />
            </div>
            <button className="btn-primary" disabled={!draft.payee.trim() || draft.amountCents <= 0} onClick={submit}>
                Add bill
            </button>
            {added.length > 0 && (
                <ul className="business-list business-muted">
                    {added.map((line, index) => <li key={index}>Added: {line}</li>)}
                </ul>
            )}
        </section>
    );
}

function AddOnlyExpense({ business, update: updateBusiness }: { business: BusinessData; update: TabProps["update"] }) {
    const [draft, setDraft] = useState({ name: "", category: "supplier" as BudgetLine["category"], monthlyCents: 0 });
    const [added, setAdded] = useState<string[]>([]);

    function submit() {
        const line: BudgetLine = { id: crypto.randomUUID(), ...draft };
        // In the cloud the plan is a document this tier can't read, so the
        // line goes in as a request that the next editor's visit folds in.
        if (auth.currentUser && business.ownerUid) {
            void addBudgetRequest(business.id, line, auth.currentUser.uid);
        } else {
            updateBusiness((current) => ({ ...current, budget: [...current.budget, line] }));
        }
        setAdded((list) => [...list, `${draft.name} · ${formatMoney(draft.monthlyCents)} a month`]);
        setDraft({ name: "", category: draft.category, monthlyCents: 0 });
    }

    return (
        <section className="glass-panel business-panel">
            <h2>Add an expense</h2>
            <p className="business-muted">
                You can add expenses to the budget. Only the tiers with access see the full budget.
            </p>
            <div className="business-table__row">
                <input
                    placeholder="What it's for"
                    value={draft.name}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
                <select
                    value={draft.category}
                    onChange={(event) => setDraft({ ...draft, category: event.target.value as BudgetLine["category"] })}
                >
                    <option value="payroll">Payroll</option>
                    {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
                        <option key={id} value={id}>{label}</option>
                    ))}
                </select>
                <MoneyInput cents={draft.monthlyCents} onChange={(monthlyCents) => setDraft({ ...draft, monthlyCents })} />
            </div>
            <button className="btn-primary" disabled={!draft.name.trim() || draft.monthlyCents <= 0} onClick={submit}>
                Add expense
            </button>
            {added.length > 0 && (
                <ul className="business-list business-muted">
                    {added.map((line, index) => <li key={index}>Added: {line}</li>)}
                </ul>
            )}
        </section>
    );
}

// ── Invoices and their PDFs ────────────────────────────────────────────────
function InvoicesTab({ tier }: TabProps) {
    const invoices = useState(getInvoices)[0];
    const canEdit = can(tier, "invoices", "edit");

    if (!can(tier, "invoices", "view")) {
        if (!can(tier, "invoices", "add")) return <NoAccess what="invoices" />;
        return (
            <section className="glass-panel business-panel">
                <h2>Invoices</h2>
                <p className="business-muted">You can make invoices. Only the tiers with access see the full list.</p>
                <Link to="/invoice" className="business-link">Make an invoice</Link>
            </section>
        );
    }

    async function downloadPdf(invoiceId: string) {
        const invoice = invoices.find((item) => item.id === invoiceId);
        if (!invoice) return;
        const logo = invoice.logoId ? await loadLogo(invoice.logoId) : null;
        await downloadInvoicePdf(invoice, logo);
    }

    return (
        <section className="glass-panel business-panel">
            <h2>Invoices</h2>
            <p className="business-muted">
                Every invoice you've saved. Download any of them as a PDF, or open Invoices to make a new one.
            </p>
            <ul className="business-list">
                {invoices.map((invoice) => (
                    <li key={invoice.id} className="business-row">
                        <span className="business-row__date">{shortDate(invoice.date)}</span>
                        <span className="business-row__label">
                            {invoice.invoiceNumber}
                            {invoice.customer.name ? ` · ${invoice.customer.name}` : ""}
                        </span>
                        <span className="business-row__amount">{formatMoney(invoiceTotalCents(invoice))}</span>
                        <button onClick={() => void downloadPdf(invoice.id)} aria-label="Download PDF">
                            <FileDown size={14} /> PDF
                        </button>
                    </li>
                ))}
            </ul>
            {invoices.length === 0 && <p className="business-muted">No invoices saved yet.</p>}
            {canEdit && (
                <Link to="/invoice" className="btn-primary business-link">
                    Open Invoices
                </Link>
            )}
        </section>
    );
}

// ── Team: a pyramid of tiers (2026-12-09) ───────────────────────────────────
// Tier 1 at the top (the CEO), each tier below it a row of people. Click a
// tier's name to set what it can reach; click a person to move or remove
// them; "+" adds someone to that tier by email. For now an invite is the
// email address; a BetterEveryDay username you can search for comes later
// and links to the same user id.
function TeamTab({ business, tier, update: updateBusiness }: TabProps) {
    const tiers = [...business.tiers].sort((a, b) => a.rank - b.rank);
    const canEditTiers = can(tier, "team", "edit") && tier?.rank === 1;
    const [settingsFor, setSettingsFor] = useState<string | null>(null);
    const [personOpen, setPersonOpen] = useState<string | null>(null);
    const [addingTo, setAddingTo] = useState<string | null>(null);
    const [draft, setDraft] = useState({ name: "", email: "" });
    const [inviteNote, setInviteNote] = useState("");
    // Signed in, and the business lives in the cloud (it has an owner account).
    const online = !!auth.currentUser && !!business.ownerUid && !business.solo;

    // 2026-12-09: find the person as you type their @username or email, so
    // you can see who you're adding before they're added.
    const [found, setFound] = useState<{ text: string; card: PersonCard | null } | null>(null);
    const typed = draft.email.trim();
    const lookupText = online && addingTo !== null && typed.length >= 3
        && (typed.startsWith("@") || !typed.includes("@") || /\S+@\S+\.\S+/.test(typed)) ? typed : null;
    useEffect(() => {
        if (!lookupText) return;
        const timer = window.setTimeout(() => {
            findPerson(lookupText)
                .then((card) => setFound({ text: lookupText, card }))
                .catch(() => undefined);
        }, 350);
        return () => window.clearTimeout(timer);
    }, [lookupText]);
    const lookup = !lookupText ? null : found?.text === lookupText ? found : "looking";


    if (!can(tier, "team", "view")) return <NoAccess what="the team" />;

    function changeTier(id: string, patch: Partial<BusinessTier>) {
        updateBusiness((current) => ({
            ...current,
            tiers: current.tiers.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        }));
    }

    function setAccess(id: string, area: BusinessArea, value: Access | "none") {
        updateBusiness((current) => ({
            ...current,
            tiers: current.tiers.map((item) => {
                if (item.id !== id) return item;
                const access = { ...item.access };
                if (value === "none") delete access[area];
                else access[area] = value;
                return { ...item, access };
            }),
        }));
    }

    function addTier() {
        const rank = Math.max(...business.tiers.map((item) => item.rank)) + 1;
        const id = crypto.randomUUID();
        updateBusiness((current) => ({
            ...current,
            tiers: [...current.tiers, { id, name: `Tier ${rank}`, rank, access: {} }],
        }));
        setSettingsFor(id);
    }

    // 2026-12-09: "who" is an email or an @username. Signed in to a business
    // in the cloud, adding someone also creates their invite, and an email
    // invite sends the sign-in link. Offline (guest), they're just added here.
    async function addPerson(tierId: string) {
        const who = draft.email.trim();
        const byUsername = who.startsWith("@") || (who !== "" && !who.includes("@"));
        setInviteNote("");
        let found: PersonCard | null = null;
        if (byUsername && !online) {
            setInviteNote("Sign in to add people by username.");
            return;
        }
        if (online && who) {
            found = lookup && lookup !== "looking" && lookup.text === who
                ? lookup.card
                : await findPerson(who).catch(() => null);
            if (byUsername && !found) {
                setInviteNote(`No one has the username ${cleanUsername(who)}.`);
                return;
            }
        }
        // Already on the team?
        if (found && business.employees.some((e) => e.uid === found!.uid)) {
            setInviteNote(`${found.name || "They"} are already on the team.`);
            return;
        }
        const employee: Employee = {
            id: crypto.randomUUID(),
            name: draft.name.trim() || found?.name || "",
            email: byUsername ? "" : who,
            uid: null,
            username: found?.username || (byUsername ? cleanUsername(who) : undefined),
            tierId,
            onPayroll: false,
            payCents: 0,
            frequency: "biweekly",
            firstPayDate: today(),
        };
        updateBusiness((current) => ({ ...current, employees: [...current.employees, employee] }));
        setDraft({ name: "", email: "" });
        setAddingTo(null);
        if (online && (employee.email || found)) {
            try {
                await createInvite(business, employee, auth.currentUser!.uid, found?.uid ?? null);
                if (employee.email && !found) {
                    // Not on BetterEveryDay yet: the email brings them in.
                    await sendInviteLink(employee.email, business.id);
                    setInviteNote(`Invite sent to ${employee.email}.`);
                } else {
                    setInviteNote(`${employee.name || employee.username} will see the invite when they sign in.`);
                }
            } catch (error) {
                console.error("[team] invite failed", error);
                setInviteNote("They were added, but the invite didn't go out. Try Send invite again from their card.");
            }
        } else if (!online && employee.email) {
            setInviteNote("Added on this device. Sign in to send the invite.");
        }
    }

    async function resendInvite(employee: Employee) {
        if (!online || !employee.email) return;
        try {
            await createInvite(business, employee, auth.currentUser!.uid, null);
            await sendInviteLink(employee.email, business.id);
            setInviteNote(`Invite sent again to ${employee.email}.`);
        } catch (error) {
            console.error("[team] resend failed", error);
            setInviteNote("The invite didn't go out. Check the connection and try again.");
        }
    }

    function changePerson(id: string, patch: Partial<Employee>) {
        updateBusiness((current) => ({
            ...current,
            employees: current.employees.map((employee) => (employee.id === id ? { ...employee, ...patch } : employee)),
        }));
    }

    function removePerson(id: string) {
        updateBusiness((current) => {
            const gone = current.employees.find((employee) => employee.id === id);
            // 2026-12-11: removed from an open group = can't join again by
            // themselves (the owner can let them back in on the Hub).
            const block = current.publicProfile?.open && gone?.uid && gone.uid !== current.ownerUid
                && !(current.blocked ?? []).some((p) => p.uid === gone.uid);
            return {
                ...current,
                employees: current.employees.filter((employee) => employee.id !== id),
                ...(block && gone?.uid ? { blocked: [...(current.blocked ?? []), { uid: gone.uid, name: gone.name }] } : {}),
            };
        });
        setPersonOpen(null);
    }

    return (
        <>
        {business.solo && <MakeTeam business={business} />}
        <section className="glass-panel business-panel">
            <h2>Team</h2>
            <p className="business-muted">
                Each level of the business is a tier, and everyone in a tier has the same access. Higher tiers
                manage the ones below. Add people by @username or email; they join when they accept.
            </p>

            <div className="team-pyramid">
                {tiers.map((item, index) => {
                    const people = business.employees.filter((employee) => employee.tierId === item.id);
                    const manageable = canManage(tier, item);
                    // 2026-12-09 (Shaq): tier settings only for people with access to change them.
                    const showSettings = canEditTiers && settingsFor === item.id;
                    return (
                        <div key={item.id} className="team-pyramid__level" style={{ ["--level" as string]: index }}>
                            <button
                                type="button"
                                className="team-pyramid__tier"
                                onClick={canEditTiers ? () => setSettingsFor(showSettings ? null : item.id) : undefined}
                                aria-expanded={canEditTiers ? showSettings : undefined}
                                disabled={!canEditTiers}
                            >
                                <span className="team-pyramid__rank">{item.rank}</span>
                                {item.name}
                                <span className="team-pyramid__count">{people.length}</span>
                            </button>

                            {showSettings && (
                                <div className="team-tier-settings">
                                    {canEditTiers && (
                                        <input
                                            className="team-tier-settings__name"
                                            value={item.name}
                                            onChange={(event) => changeTier(item.id, { name: event.target.value })}
                                        />
                                    )}
                                    {BUSINESS_AREAS.filter((area) => area.id === "team" || featureOn(business, area.id)).map((area) => (
                                        <div key={area.id} className="team-tier-settings__row">
                                            <span>{area.label}</span>
                                            <div className="team-segment" role="radiogroup" aria-label={area.label}>
                                                {ACCESS_LEVELS.filter(
                                                    (level) => level.id !== "add" || ADD_ONLY_AREAS.includes(area.id)
                                                ).map((level) => {
                                                    const current = item.access[area.id] ?? "none";
                                                    return (
                                                        <button
                                                            key={level.id}
                                                            type="button"
                                                            role="radio"
                                                            aria-checked={current === level.id}
                                                            className={`team-segment__btn${current === level.id ? " team-segment__btn--on" : ""}`}
                                                            disabled={!canEditTiers || item.rank === 1}
                                                            onClick={() => setAccess(item.id, area.id, level.id)}
                                                        >
                                                            {level.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                    {item.rank === 1 && (
                                        <p className="business-muted">The top tier always has full access.</p>
                                    )}
                                </div>
                            )}

                            <div className="team-pyramid__people">
                                {people.map((employee) => (
                                    <div key={employee.id} className="team-person-wrap">
                                        <button
                                            type="button"
                                            className={`team-person${personOpen === employee.id ? " team-person--open" : ""}`}
                                            onClick={() => setPersonOpen(personOpen === employee.id ? null : employee.id)}
                                            disabled={!manageable}
                                        >
                                            <span className="team-person__avatar">
                                                {(employee.name || employee.email || "?").slice(0, 1).toUpperCase()}
                                            </span>
                                            <span className="team-person__text">
                                                <span className="team-person__name">{employee.name || "Unnamed"}</span>
                                                <span className="team-person__status">
                                                    {employee.uid
                                                        ? "Joined"
                                                        : employee.email || employee.username
                                                            ? `Invited${employee.username ? ` · @${employee.username}` : ""}`
                                                            : "No email yet"}
                                                </span>
                                            </span>
                                        </button>
                                        {personOpen === employee.id && manageable && (
                                            <div className="team-person__menu">
                                                <input
                                                    placeholder="Name"
                                                    value={employee.name}
                                                    onChange={(event) => changePerson(employee.id, { name: event.target.value })}
                                                />
                                                <input
                                                    placeholder="Email"
                                                    type="email"
                                                    value={employee.email}
                                                    onChange={(event) => changePerson(employee.id, { email: event.target.value })}
                                                />
                                                <select
                                                    value={employee.tierId}
                                                    onChange={(event) => changePerson(employee.id, { tierId: event.target.value })}
                                                >
                                                    {tiers
                                                        .filter((option) => !tier || option.rank > tier.rank)
                                                        .map((option) => (
                                                            <option key={option.id} value={option.id}>Move to {option.name}</option>
                                                        ))}
                                                </select>
                                                {online && employee.email && !employee.uid && (
                                                    <button onClick={() => void resendInvite(employee)}>Send invite again</button>
                                                )}
                                                <button onClick={() => removePerson(employee.id)}>Remove from team</button>
                                            </div>
                                        )}
                                    </div>
                                ))}

                                {manageable && addingTo !== item.id && (
                                    <button
                                        type="button"
                                        className="team-person team-person--add"
                                        onClick={() => {
                                            setAddingTo(item.id);
                                            setDraft({ name: "", email: "" });
                                        }}
                                        aria-label={`Add to ${item.name}`}
                                    >
                                        +
                                    </button>
                                )}
                                {addingTo === item.id && (
                                    <div className="team-person team-person--form">
                                        <input
                                            autoFocus
                                            placeholder="Name"
                                            value={draft.name}
                                            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                                        />
                                        <input
                                            placeholder="Email or @username"
                                            value={draft.email}
                                            onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                                        />
                                        {lookup && (
                                            <p className="team-lookup" role="status">
                                                {lookup === "looking"
                                                    ? "Looking…"
                                                    : lookup.card
                                                        ? <>On BetterEveryDay: <b>{lookup.card.name || "unnamed"}</b>{lookup.card.username && ` @${lookup.card.username}`}. The invite goes to their account.</>
                                                        : lookup.text.includes("@") && !lookup.text.startsWith("@")
                                                            ? "Not on BetterEveryDay yet. They'll get an email invite."
                                                            : "No one has that username."}
                                            </p>
                                        )}
                                        <div className="team-person__actions">
                                            <button onClick={() => setAddingTo(null)}>Cancel</button>
                                            <button
                                                className="btn-primary"
                                                disabled={!draft.name.trim() && !draft.email.trim()}
                                                onClick={() => void addPerson(item.id)}
                                            >
                                                {online && draft.email.trim() ? "Add and invite" : "Add"}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {inviteNote && <p className="business-muted" role="status">{inviteNote}</p>}
            {canEditTiers && (
                <button className="business-link" onClick={addTier}>+ Add a tier below</button>
            )}
        </section>
        </>
    );
}

// ── Recurring payments (2026-12-09) ──────────────────────────────────────
// Everything that repeats, in one list: who it's to (or from), how often,
// the next date, and how much. Money in first, then bills, then pay, each
// shown only to tiers that may see it.
function RecurringPayments({ business, tier }: { business: TabProps["business"]; tier: TabProps["tier"] }) {
    const from = today();
    const to = daysFromToday(62);
    type Row = { id: string; who: string; what: string; often: string; next: string | null; cents: number; dir: "in" | "out" };
    const rows: Row[] = [];
    if (can(tier, "budget", "view")) {
        for (const source of business.income ?? []) {
            rows.push({ id: source.id, who: source.name || "Money in", what: "Money in", often: `Monthly, day ${source.day}`, next: incomeDates(source, from, to)[0] ?? null, cents: source.amountCents, dir: "in" });
        }
    }
    if (can(tier, "bills", "view")) {
        for (const bill of business.bills.filter((b) => b.repeat !== "none")) {
            rows.push({ id: bill.id, who: bill.payee || "Bill", what: CATEGORY_LABELS[bill.category], often: "Monthly", next: billDates(bill, from, to).find((d) => !bill.paidDates.includes(d)) ?? null, cents: bill.amountCents, dir: "out" });
        }
    }
    if (can(tier, "payroll", "view")) {
        for (const employee of business.employees.filter((e) => e.onPayroll && e.payCents > 0)) {
            rows.push({ id: employee.id, who: employee.name || "Employee", what: "Pay", often: FREQUENCY_LABELS[employee.frequency], next: payDates(employee, from, to)[0] ?? null, cents: employee.payCents, dir: "out" });
        }
    }
    if (rows.length === 0) return null;
    const monthlyOut = rows.filter((r) => r.dir === "out").length;
    return (
        <section className="glass-panel business-panel">
            <h2>Recurring payments</h2>
            <p className="business-muted">
                What comes in and goes out on a schedule: who, how often, and when it's next. {monthlyOut} payment{monthlyOut === 1 ? "" : "s"} go out regularly.
            </p>
            <div className="business-running recurring-list">
                <div className="business-running__row business-running__row--head">
                    <span>Who</span>
                    <span>What</span>
                    <span>How often</span>
                    <span>Next</span>
                    <span>Amount</span>
                </div>
                {rows.map((row) => (
                    <div key={row.id} className="business-running__row">
                        <span>{row.who}</span>
                        <span className="business-muted">{row.what}</span>
                        <span className="business-muted">{row.often}</span>
                        <span>{row.next ? shortDate(row.next) : "—"}</span>
                        <span className={row.dir === "in" ? "business-running__in" : undefined}>
                            {row.dir === "in" ? "+" : "−"}{formatMoney(row.cents)}
                        </span>
                    </div>
                ))}
            </div>
        </section>
    );
}

// ── Small pieces ───────────────────────────────────────────────────────────
// Where the business is saved: this device only, or the cloud for the team.
function SyncNote({ cloud, solo = false }: { cloud: boolean; solo?: boolean }) {
    const state = useSyncState();
    const text = solo
        ? "Just you · saved with your data"
        : !cloud
        ? "On this device only"
        : state === "saving"
            ? "Saving…"
            : state === "error"
                ? "Couldn't save to the cloud"
                : "Saved for your team";
    return <span className={`business-sync business-sync--${cloud ? state : "local"}`}>{text}</span>;
}

function MoneyInput({
    cents,
    disabled,
    onChange,
}: {
    cents: number;
    disabled?: boolean;
    onChange: (cents: number) => void;
}) {
    // Typed text is kept while editing so "12." isn't snapped to "12.00".
    const [text, setText] = useState<string | null>(null);
    return (
        <input
            inputMode="decimal"
            placeholder="0.00"
            className="business-money"
            disabled={disabled}
            value={text ?? (cents ? (cents / 100).toFixed(2) : "")}
            onChange={(event) => {
                setText(event.target.value);
                onChange(parseMoney(event.target.value));
            }}
            onBlur={() => setText(null)}
        />
    );
}

function NoAccess({ what }: { what: string }) {
    return (
        <section className="glass-panel business-panel">
            <p className="business-muted">Your tier can't see {what}. Ask the business owner for access.</p>
        </section>
    );
}

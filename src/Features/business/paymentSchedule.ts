// ======================================================
// paymentSchedule.ts            (added 2026-12-08)
// ------------------------------------------------------
// Turns payroll, bills and invoices into dated payment
// items, for the Business hub and the Calendar. Nothing
// here is stored: the dates are worked out from each
// employee's frequency and each bill's due date.
// ======================================================

import {
    createCalendarDate,
    isValidCalendarDate,
    parseCalendarDate,
} from "../Calendar/calendar";
import type { CalendarDate } from "../Calendar/calendar";
import type { InvoiceData } from "../invoice/types";
import type { Bill, BusinessData, Employee, IncomeSource, PaymentItem } from "./types";

// Business items' Calendar colour until you pick one.
export const DEFAULT_BUSINESS_COLOR = "#b48cff";

export function formatMoney(cents: number): string {
    return (cents / 100).toLocaleString(undefined, {
        style: "currency",
        currency: "USD",
    });
}

// "12.50" -> 1250. Anything that isn't a number becomes 0.
export function parseMoney(text: string): number {
    const value = Number.parseFloat(text.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

function lastDayOfMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}

// Same day next month, kept inside short months (Jan 31 -> Feb 28).
function addMonths(date: Date, months: number, day: number): Date {
    const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
    const clamped = Math.min(day, lastDayOfMonth(target.getFullYear(), target.getMonth()));
    return new Date(target.getFullYear(), target.getMonth(), clamped);
}

export function payDates(employee: Employee, from: CalendarDate, to: CalendarDate): CalendarDate[] {
    if (!employee.onPayroll || !isValidCalendarDate(employee.firstPayDate)) return [];

    const start = parseCalendarDate(employee.firstPayDate);
    const end = parseCalendarDate(to);
    const dates: CalendarDate[] = [];

    // Semimonthly: the 15th and the last day of each month.
    if (employee.frequency === "semimonthly") {
        let month = new Date(start.getFullYear(), start.getMonth(), 1);
        while (month <= end) {
            const y = month.getFullYear();
            const m = month.getMonth();
            for (const day of [15, lastDayOfMonth(y, m)]) {
                const date = new Date(y, m, day);
                if (date >= start && date <= end) dates.push(createCalendarDate(date));
            }
            month = new Date(y, m + 1, 1);
        }
        return dates.filter((date) => date >= from);
    }

    let date = start;
    let step = 0;
    while (date <= end && step < 1000) {
        const key = createCalendarDate(date);
        if (key >= from) dates.push(key);
        step += 1;
        date =
            employee.frequency === "monthly"
                ? addMonths(start, step, start.getDate())
                : new Date(
                      start.getFullYear(),
                      start.getMonth(),
                      start.getDate() + step * (employee.frequency === "weekly" ? 7 : 14)
                  );
    }
    return dates;
}

export function billDates(bill: Bill, from: CalendarDate, to: CalendarDate): CalendarDate[] {
    if (!isValidCalendarDate(bill.dueDate)) return [];
    if (bill.repeat === "none") {
        return bill.dueDate >= from && bill.dueDate <= to ? [bill.dueDate] : [];
    }

    const start = parseCalendarDate(bill.dueDate);
    const dates: CalendarDate[] = [];
    for (let step = 0; step < 600; step += 1) {
        const key = createCalendarDate(addMonths(start, step, start.getDate()));
        if (key > to) break;
        if (key >= from) dates.push(key);
    }
    return dates;
}

// Each month's arrival date for a monthly income source.
export function incomeDates(source: IncomeSource, from: CalendarDate, to: CalendarDate): CalendarDate[] {
    const dates: CalendarDate[] = [];
    const start = parseCalendarDate(from);
    const end = parseCalendarDate(to);
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
        const day = Math.min(Math.max(1, source.day), lastDayOfMonth(d.getFullYear(), d.getMonth()));
        const key = createCalendarDate(new Date(d.getFullYear(), d.getMonth(), day));
        if (key >= from && key <= to) dates.push(key);
    }
    return dates;
}

export function invoiceTotalCents(invoice: InvoiceData): number {
    return invoice.items.reduce(
        (sum, item) => sum + Math.round(item.quantity * item.unitPrice * 100),
        0
    );
}

// Every payment item between two dates, earliest first.
export function paymentsBetween(
    business: BusinessData,
    invoices: InvoiceData[],
    from: CalendarDate,
    to: CalendarDate
): PaymentItem[] {
    const items: PaymentItem[] = [];

    for (const employee of business.employees) {
        for (const date of payDates(employee, from, to)) {
            items.push({
                id: `payroll:${employee.id}:${date}`,
                kind: "payroll",
                date,
                label: `Pay ${employee.name || "employee"}`,
                amountCents: employee.payCents,
                direction: "out",
                paid: date < createCalendarDate(new Date()),
                sourceId: employee.id,
            });
        }
    }

    for (const bill of business.bills) {
        for (const date of billDates(bill, from, to)) {
            items.push({
                id: `bill:${bill.id}:${date}`,
                kind: "bill",
                date,
                label: bill.payee || "Bill",
                amountCents: bill.amountCents,
                direction: "out",
                paid: bill.paidDates.includes(date),
                sourceId: bill.id,
            });
        }
    }

    // 2026-12-09: monthly money in, on its day of the month.
    for (const source of business.income ?? []) {
        for (const date of incomeDates(source, from, to)) {
            items.push({
                id: `income:${source.id}:${date}`,
                kind: "income",
                date,
                label: source.name || "Money in",
                amountCents: source.amountCents,
                direction: "in",
                paid: date < createCalendarDate(new Date()),
                sourceId: source.id,
            });
        }
    }

    // Invoices show on the date they were issued, as money coming in.
    // They have no due date yet; that's a follow-up in the invoice editor.
    for (const invoice of invoices) {
        if (!isValidCalendarDate(invoice.date)) continue;
        if (invoice.date < from || invoice.date > to) continue;
        items.push({
            id: `invoice:${invoice.id}`,
            kind: "invoice",
            date: invoice.date,
            label: `Invoice ${invoice.invoiceNumber}${invoice.customer.name ? ` · ${invoice.customer.name}` : ""}`,
            amountCents: invoiceTotalCents(invoice),
            direction: "in",
            paid: false,
            sourceId: invoice.id,
        });
    }

    return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function groupPaymentsByDate(items: PaymentItem[]): Map<CalendarDate, PaymentItem[]> {
    const byDate = new Map<CalendarDate, PaymentItem[]>();
    for (const item of items) {
        const list = byDate.get(item.date);
        if (list) list.push(item);
        else byDate.set(item.date, [item]);
    }
    return byDate;
}

// What this month's money out looks like against each budget line.
export function budgetForMonth(
    business: BusinessData,
    year: number,
    month: number
): { lineId: string; name: string; plannedCents: number; scheduledCents: number }[] {
    const from = createCalendarDate(new Date(year, month, 1));
    const to = createCalendarDate(new Date(year, month + 1, 0));
    const items = paymentsBetween(business, [], from, to);

    const billsById = new Map(business.bills.map((bill) => [bill.id, bill]));

    return business.budget.map((line) => {
        const scheduledCents = items
            .filter((item) =>
                line.category === "payroll"
                    ? item.kind === "payroll"
                    : item.kind === "bill" && billsById.get(item.sourceId)?.category === line.category
            )
            .reduce((sum, item) => sum + item.amountCents, 0);

        return {
            lineId: line.id,
            name: line.name,
            plannedCents: line.monthlyCents,
            scheduledCents,
        };
    });
}

// 2026-12-09: the running total. Starts from the money on hand
// (BusinessData.cash) and, month by month, adds invoices in and takes off
// payroll and bills, so the balance updates as entries change. Nothing is
// stored; it's worked out from the same dates as the Calendar.
export interface MonthTotal {
    year: number;
    month: number;
    inCents: number;
    billsCents: number;
    payrollCents: number;
    outCents: number;
    endCents: number;
}

// One month's money: what comes in, then bills and payroll taken away.
export function monthMoney(business: BusinessData, invoices: InvoiceData[], from: CalendarDate, to: CalendarDate) {
    const items = from <= to ? paymentsBetween(business, invoices, from, to) : [];
    const sum = (list: PaymentItem[]) => list.reduce((total, item) => total + item.amountCents, 0);
    const inCents = sum(items.filter((item) => item.direction === "in"));
    const billsCents = sum(items.filter((item) => item.kind === "bill"));
    const payrollCents = sum(items.filter((item) => item.kind === "payroll"));
    return { inCents, billsCents, payrollCents, outCents: billsCents + payrollCents };
}

export function runningTotals(
    business: BusinessData,
    invoices: InvoiceData[],
    months: number
): MonthTotal[] {
    if (!business.cash) return [];
    const start = parseCalendarDate(business.cash.asOf);
    let balance = business.cash.amountCents;
    const totals: MonthTotal[] = [];
    for (let i = 0; i < months; i++) {
        const year = start.getFullYear();
        const month = start.getMonth() + i;
        const first = new Date(year, month, 1);
        // The first month counts from the day after the balance was taken.
        const from = i === 0
            ? createCalendarDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1))
            : createCalendarDate(first);
        const to = createCalendarDate(new Date(year, month + 1, 0));
        const money = monthMoney(business, invoices, from, to);
        balance += money.inCents - money.outCents;
        totals.push({ year: first.getFullYear(), month: first.getMonth(), ...money, endCents: balance });
    }
    return totals;
}

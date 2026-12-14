// ======================================================
// invoiceFields.ts             (added 2026-12-12, Shaq, round 9)
// ------------------------------------------------------
// The parts of an invoice that can be moved, hidden and
// renamed, the totals (subtotal, discount, tax), and the
// user's own template: the layout and details they keep
// for every new invoice.
//
// The preview (invoicePreview.tsx) and the PDF
// (document/exportPdf.ts) both read from here, so the
// screen and the file always show the same thing.
// ======================================================

import type {
    InvoiceData,
    InvoiceLabelId,
    InvoiceLayout,
    InvoiceSectionId,
} from "./types";

// ── Sections ───────────────────────────────────────────────────────────
export const INVOICE_SECTIONS: { id: InvoiceSectionId; name: string; canHide: boolean }[] = [
    { id: "to", name: "Bill to", canHide: false },
    { id: "details", name: "Details (due date, terms, reference)", canHide: true },
    { id: "items", name: "Items and totals", canHide: false },
    { id: "notes", name: "Notes", canHide: true },
    { id: "payment", name: "How to pay", canHide: true },
];

export const DEFAULT_LAYOUT: InvoiceLayout = {
    order: ["to", "details", "items", "notes", "payment"],
    hidden: [],
    labels: {},
};

// The words each label starts as.
export const DEFAULT_LABELS: Record<InvoiceLabelId, string> = {
    title: "INVOICE",
    to: "Bill to",
    details: "Details",
    notes: "Notes",
    payment: "How to pay",
    description: "Description",
    quantity: "Quantity",
    unitPrice: "Unit price",
    amount: "Amount",
};

// The ones the editor offers to rename, in the order it lists them.
export const LABEL_FIELDS: { id: InvoiceLabelId; name: string }[] = [
    { id: "title", name: "Title" },
    { id: "to", name: "Customer heading" },
    { id: "details", name: "Details heading" },
    { id: "notes", name: "Notes heading" },
    { id: "payment", name: "Payment heading" },
    { id: "description", name: "Item column" },
    { id: "quantity", name: "Quantity column" },
    { id: "unitPrice", name: "Price column" },
    { id: "amount", name: "Amount column" },
];

// The invoice's layout, always complete: every section once, in order.
// Invoices from before layouts get the default.
export function getLayout(invoice: InvoiceData): InvoiceLayout {
    const saved = invoice.layout;
    if (!saved) return DEFAULT_LAYOUT;
    const known = DEFAULT_LAYOUT.order;
    const order = saved.order.filter((id, i, all) => known.includes(id) && all.indexOf(id) === i);
    for (const id of known) if (!order.includes(id)) order.push(id);
    return { order, hidden: saved.hidden ?? [], labels: saved.labels ?? {} };
}

// A label's words: the user's, or the default when theirs is blank.
export function labelOf(invoice: InvoiceData, id: InvoiceLabelId): string {
    return invoice.layout?.labels?.[id]?.trim() || DEFAULT_LABELS[id];
}

// The sections to draw, in order, leaving out hidden and empty ones.
export function visibleSections(invoice: InvoiceData): InvoiceSectionId[] {
    const layout = getLayout(invoice);
    return layout.order.filter((id) => {
        if (layout.hidden.includes(id)) return false;
        if (id === "details") return detailRows(invoice).length > 0;
        if (id === "notes") return Boolean(invoice.notes?.trim());
        if (id === "payment") return Boolean(invoice.paymentDetails?.trim());
        return true;
    });
}

// Moves a section one place up (-1) or down (+1).
export function moveSection(invoice: InvoiceData, id: InvoiceSectionId, step: -1 | 1): InvoiceData {
    const layout = getLayout(invoice);
    const order = [...layout.order];
    const from = order.indexOf(id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= order.length) return invoice;
    [order[from], order[to]] = [order[to], order[from]];
    return { ...invoice, layout: { ...layout, order } };
}

export function setSectionHidden(invoice: InvoiceData, id: InvoiceSectionId, hidden: boolean): InvoiceData {
    const layout = getLayout(invoice);
    const rest = layout.hidden.filter((h) => h !== id);
    return { ...invoice, layout: { ...layout, hidden: hidden ? [...rest, id] : rest } };
}

export function setLabel(invoice: InvoiceData, id: InvoiceLabelId, words: string): InvoiceData {
    const layout = getLayout(invoice);
    return { ...invoice, layout: { ...layout, labels: { ...layout.labels, [id]: words } } };
}

// A contact's lines under the name, blank ones left out.
export function contactLines(contact: InvoiceData["business"]): string[] {
    return [contact.address, contact.city, contact.number, contact.email ?? ""].filter((line) => line.trim() !== "");
}

// ── Details box ────────────────────────────────────────────────────────
// Due date, terms, reference, then the user's own fields; blank ones
// are left out.
export function detailRows(invoice: InvoiceData): { label: string; value: string }[] {
    const rows = [
        { label: "Due date", value: invoice.dueDate ?? "" },
        { label: "Terms", value: invoice.terms ?? "" },
        { label: "Reference", value: invoice.reference ?? "" },
        ...(invoice.customFields ?? []).map((field) => ({ label: field.label || "Detail", value: field.value })),
    ];
    return rows.filter((row) => row.value.trim() !== "");
}

// Payment terms to pick from (the box also takes anything typed).
export const TERMS_PRESETS = [
    "Due on receipt",
    "Due in 7 days",
    "Due in 15 days",
    "Due in 30 days",
    "Due in 60 days",
];

// The due date a preset gives from the invoice date ("Due in 30 days").
export function dueDateFromTerms(invoiceDate: string, terms: string): string | null {
    const days = terms === "Due on receipt" ? 0 : Number(/Due in (\d+) days/.exec(terms)?.[1]);
    if (!Number.isFinite(days) || !invoiceDate) return null;
    const date = new Date(`${invoiceDate}T12:00:00`);
    date.setDate(date.getDate() + days);
    return date.toISOString().slice(0, 10);
}

// ── Totals ─────────────────────────────────────────────────────────────
// Subtotal = items. Discount comes off first, tax is on what's left.
export function invoiceSums(invoice: InvoiceData) {
    const subtotal = invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const discount = Math.min(Math.max(invoice.discount ?? 0, 0), subtotal);
    const taxRate = Math.max(invoice.taxRate ?? 0, 0);
    const tax = Math.round((subtotal - discount) * taxRate) / 100;
    return { subtotal, discount, taxRate, tax, total: subtotal - discount + tax };
}

// The rows under the items: only Total when there's no discount or tax.
export function totalRows(invoice: InvoiceData): { label: string; value: number; total?: boolean }[] {
    const sums = invoiceSums(invoice);
    const rows: { label: string; value: number; total?: boolean }[] = [];
    if (sums.discount > 0 || sums.tax > 0) rows.push({ label: "Subtotal", value: sums.subtotal });
    if (sums.discount > 0) rows.push({ label: "Discount", value: -sums.discount });
    if (sums.tax > 0) rows.push({ label: `Tax (${sums.taxRate}%)`, value: sums.tax });
    rows.push({ label: "Total", value: sums.total, total: true });
    return rows;
}

// ── My template ────────────────────────────────────────────────────────
// What "Save as my template" keeps, so every new invoice starts with it:
// the look, the layout, who it's from, and the usual terms and notes.
// Never the customer, items or numbers.
const MY_TEMPLATE_KEY = "bettereveryday:invoiceTemplate";

export type MyInvoiceTemplate = Pick<
    InvoiceData,
    "template" | "theme" | "logoId" | "business" | "layout" | "terms" | "taxRate" | "notes" | "paymentDetails" | "customFields"
>;

export function getMyTemplate(): MyInvoiceTemplate | null {
    try {
        const saved = localStorage.getItem(MY_TEMPLATE_KEY);
        return saved ? (JSON.parse(saved) as MyInvoiceTemplate) : null;
    } catch {
        return null;
    }
}

export function saveMyTemplate(invoice: InvoiceData): void {
    const keep: MyInvoiceTemplate = {
        template: invoice.template,
        theme: invoice.theme,
        logoId: invoice.logoId,
        business: invoice.business,
        layout: invoice.layout,
        terms: invoice.terms,
        taxRate: invoice.taxRate,
        notes: invoice.notes,
        paymentDetails: invoice.paymentDetails,
        // Custom fields keep their labels, not what was typed in them.
        customFields: invoice.customFields?.map((field) => ({ ...field, id: crypto.randomUUID(), value: "" })),
    };
    localStorage.setItem(MY_TEMPLATE_KEY, JSON.stringify(keep));
}

export function clearMyTemplate(): void {
    localStorage.removeItem(MY_TEMPLATE_KEY);
}

// The number after the highest saved one: INV-0007 -> INV-0008.
export function nextInvoiceNumber(saved: InvoiceData[]): string {
    let highest = 0;
    let prefix = "INV-";
    let width = 4;
    for (const invoice of saved) {
        const match = /^(.*?)(\d+)$/.exec(invoice.invoiceNumber.trim());
        if (!match) continue;
        const value = Number(match[2]);
        if (value >= highest) {
            highest = value;
            prefix = match[1];
            width = match[2].length;
        }
    }
    return `${prefix}${String(highest + 1).padStart(width, "0")}`;
}

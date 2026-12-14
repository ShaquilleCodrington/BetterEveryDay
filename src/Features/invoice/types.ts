
import type { InvoiceTheme } from "./invoiceTheme";

export interface InvoiceItem {
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
}

export interface InvoiceContact {
    name: string;
    address: string;
    city: string;
    number: string;
    // 2026-12-12 (Shaq, round 9): optional, shown under the phone.
    email?: string;
}

// 2026-12-12 (Shaq, round 9): a line the user adds to the details
// box (e.g. "Project", "Tax ID"), with its own label.
export interface InvoiceCustomField {
    id: string;
    label: string;
    value: string;
}

// 2026-12-12 (Shaq, round 9): the parts under the header that can be
// moved, hidden and renamed. The header (who it's from, INVOICE, number,
// date) stays where its template puts it.
export type InvoiceSectionId = "to" | "details" | "items" | "notes" | "payment";

// The words on the invoice that can be renamed.
export type InvoiceLabelId =
    | "title" | "to" | "details" | "notes" | "payment"
    | "description" | "quantity" | "unitPrice" | "amount";

export interface InvoiceLayout {
    order: InvoiceSectionId[];
    hidden: InvoiceSectionId[];
    labels: Partial<Record<InvoiceLabelId, string>>;
}



export interface InvoiceData {
    id: string;
    invoiceNumber: string;
    date: string;

    business: InvoiceContact;
    customer: InvoiceContact;

    items: InvoiceItem[];

    template: string;
    theme: InvoiceTheme;
    // 2026-12-04: the business logo, if one was added. Only this id is
    // kept with the invoice (and synced); the picture itself is stored
    // on this device (invoiceLogo.ts) and loaded when the invoice is open.
    logoId?: string;
    updatedAt?: string;

    // ── 2026-12-12 (Shaq, round 9): more of what an invoice needs.
    // All optional, so invoices saved before still open as they were.
    dueDate?: string;          // YYYY-MM-DD
    terms?: string;            // e.g. "Due in 30 days"
    reference?: string;        // PO number or project
    customFields?: InvoiceCustomField[];
    discount?: number;         // money off the subtotal
    taxRate?: number;          // percent, on the subtotal after the discount
    notes?: string;            // thank-you note, scope, anything
    paymentDetails?: string;   // how to pay: bank, e-transfer, link
    layout?: InvoiceLayout;    // order, hidden parts, renamed words
    // Business bills this invoice charges the customer for, so the
    // Invoices page can show what's left after those costs.
    billIds?: string[];
}

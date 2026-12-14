// ======================================================
// invoiceTemplates.ts          (added 2026-12-04)
// ------------------------------------------------------
// The invoice templates, and the sums every template
// shows. The preview and the PDF both use these, so they
// always agree.
//
// A template is only a layout. All three draw the same
// invoice (InvoiceData); switching template changes the
// invoice's `template` and its colours (`theme`), nothing
// else.
// ======================================================

import type { InvoiceData, InvoiceItem } from "./types";
import { findTheme, getDefaultTheme, type InvoiceTheme } from "./invoiceTheme";
import { invoiceSums } from "./invoiceFields";

export type InvoiceTemplateId = "classic" | "modern" | "minimal";

export interface InvoiceTemplate {
    id: InvoiceTemplateId;
    name: string;
    description: string;
}

// Classic is the layout invoices already had.
export const INVOICE_TEMPLATES: InvoiceTemplate[] = [
    { id: "classic", name: "Classic", description: "Traditional business layout" },
    { id: "modern", name: "Modern", description: "Colour header, bold totals" },
    { id: "minimal", name: "Minimal", description: "Clean and quiet" },
];

// Invoices saved before templates could be picked say "classic";
// anything unknown is drawn as Classic too.
export function getTemplateId(invoice: InvoiceData): InvoiceTemplateId {
    return INVOICE_TEMPLATES.some((template) => template.id === invoice.template)
        ? (invoice.template as InvoiceTemplateId)
        : "classic";
}

// The colours that go with a template (from invoiceTheme.ts).
export function getTemplateTheme(templateId: InvoiceTemplateId): InvoiceTheme {
    const theme = findTheme(templateId);
    return theme ? { ...theme } : getDefaultTheme();
}

// The invoice with another template; its information is untouched.
// 2026-12-04: the accent colour picked for the invoice is kept.
export function withTemplate(invoice: InvoiceData, templateId: InvoiceTemplateId): InvoiceData {
    const theme = getTemplateTheme(templateId);
    const accent = getInvoiceAccent(invoice);

    return {
        ...invoice,
        template: templateId,
        theme: { ...theme, accent, accentInk: accentInkFor(accent) },
    };
}

// ── Accent colour (2026-12-04) ───────────────────────────────────────────
// The colour Modern uses for its band, table header and total. Calm
// business colours to pick from, or any colour.

export const DEFAULT_ACCENT = "#2f4a6d";

// The old default (a bright purple) that earlier invoices saved.
const OLD_DEFAULT_ACCENT = "#681eff";

export const INVOICE_ACCENTS: { name: string; color: string }[] = [
    { name: "Slate blue", color: DEFAULT_ACCENT },
    { name: "Charcoal", color: "#33393f" },
    { name: "Forest", color: "#2f5d4f" },
    { name: "Teal", color: "#1f6670" },
    { name: "Burgundy", color: "#743040" },
    { name: "Bronze", color: "#82652f" },
    { name: "Plum", color: "#5a4a7d" },
];

// The invoice's accent; the old purple default reads as the new default.
export function getInvoiceAccent(invoice: InvoiceData): string {
    const accent = invoice.theme?.accent;
    return !accent || accent.toLowerCase() === OLD_DEFAULT_ACCENT ? DEFAULT_ACCENT : accent;
}

// White or near-black text, whichever reads better on the colour.
export function accentInkFor(color: string): string {
    const hex = color.replace("#", "");
    const value = parseInt(hex.length === 3 ? hex.replace(/./g, "$&$&") : hex, 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    return luminance > 0.6 ? "#1a1a1a" : "#ffffff";
}

// The invoice with another accent colour; nothing else changes.
export function withAccent(invoice: InvoiceData, color: string): InvoiceData {
    return {
        ...invoice,
        theme: {
            ...(invoice.theme ?? getTemplateTheme(getTemplateId(invoice))),
            accent: color,
            accentInk: accentInkFor(color),
        },
    };
}

// The theme to draw with: the old purple default shows as the new one.
export function getDrawTheme(invoice: InvoiceData): InvoiceTheme {
    const theme = invoice.theme ?? getDefaultTheme();
    const accent = getInvoiceAccent(invoice);

    return accent === theme.accent ? theme : { ...theme, accent, accentInk: accentInkFor(accent) };
}

// ── Sums ─────────────────────────────────────────────────────────────────
// Same maths the preview always used (quantity × unit price, added up).

export function lineTotal(item: InvoiceItem): number {
    return item.quantity * item.unitPrice;
}

// 2026-12-12 (Shaq, round 9): the amount due, after any discount and
// tax (invoiceFields.ts). Same as before when there are neither.
export function invoiceTotal(invoice: InvoiceData): number {
    return invoiceSums(invoice).total;
}

// Two decimals, as before.
export function formatMoney(value: number): string {
    return value.toFixed(2);
}

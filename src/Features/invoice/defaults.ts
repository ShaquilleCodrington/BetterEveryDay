import type { InvoiceData } from "./types";
import { getDefaultTheme } from "./invoiceTheme";
// 2026-12-12 (Shaq, round 9): new invoices start from the user's own
// template, with the next number.
import { getMyTemplate, nextInvoiceNumber } from "./invoiceFields";
import { getInvoices } from "./invoiceStorage";


export function defaultInvoice(): InvoiceData {
    const blank: InvoiceData = {
        id: crypto.randomUUID(),
        invoiceNumber: nextInvoiceNumber(getInvoices()),
        date: new Date().toISOString().split("T")[0],

        business: {
            name: "",
            address: "",
            city: "",
            number: "",
        },

        customer: {
            name: "",
            address: "",
            city: "",
            number:"",
        },

        items: [
            {
                id: crypto.randomUUID(),
                description: "",
                quantity: 1,
                unitPrice: 0,
            },
        ],

        template: "classic",
        theme: getDefaultTheme(),
    };

    const mine = getMyTemplate();
    return mine ? { ...blank, ...mine } : blank;
}

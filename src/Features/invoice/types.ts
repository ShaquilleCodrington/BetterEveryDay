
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
}

import type { InvoiceData } from "./types";
// 2026-12-03: for the theme.
import { useLayoutEffect, useRef, useState } from "react";
import { applyTheme } from "./invoiceTheme";
// 2026-12-04: templates and the shared sums.
import { formatMoney, getDrawTheme, getTemplateId, invoiceTotal, lineTotal } from "./invoiceTemplates";

// 2026-12-04: the invoice as a document: a white letter-size sheet,
// laid out by its template (Classic, Modern or Minimal) with the
// template's colours, the same as it prints and exports. It always
// uses the invoice's theme now (it used to be see-through on the
// page; only the list's hover preview had the theme).
//
// One set of parts for every template; invoice.css arranges them
// per template (invoice-preview--classic / --modern / --minimal).

// A letter page is 8.5in wide (816 CSS pixels).
const SHEET_WIDTH = 816;

interface InvoicePreviewProps {
    invoice: InvoiceData;
    // 2026-12-04: the logo picture (a data URL), when it's loaded.
    logo?: string | null;
    // 2026-12-04: shrink the sheet to fit the space it's in, like a
    // document viewer (the invoice page). The list's hover preview
    // sizes it itself.
    fit?: boolean;
}

export default function InvoicePreview({
    invoice,
    logo = null,
    fit = false,
}: InvoicePreviewProps) {
    // 2026-12-03
    const sheet = useRef<HTMLElement>(null);
    // 2026-12-04
    const frame = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    const template = getTemplateId(invoice);

    useLayoutEffect(() => {
        // 2026-12-04: getDrawTheme shows the old purple as the new default.
        if (sheet.current) applyTheme(sheet.current, getDrawTheme(invoice));
    }, [invoice.theme]);

    // 2026-12-04: fit to the column's width (never larger than 100%).
    useLayoutEffect(() => {
        if (!fit || !frame.current) return;

        const element = frame.current;
        const observer = new ResizeObserver(() =>
            setScale(Math.min(1, element.clientWidth / SHEET_WIDTH)),
        );

        observer.observe(element);
        return () => observer.disconnect();
    }, [fit]);

    const total = invoiceTotal(invoice);

    const article = (
        <article
            ref={sheet}
            className={`invoice-preview invoice-preview--${template}`}
            style={fit ? { zoom: scale } : undefined}
        >
            {/* Header */}
            <header className="invoice-header">
                <div className="invoice-person">
                    {/* 2026-12-04: the logo keeps its shape (never stretched). */}
                    {logo && (
                        <img className="invoice-logo" src={logo} alt="" />
                    )}
                    <div className="invoice-person-name">{invoice.business.name}</div>
                    <div>{invoice.business.address}</div>
                    <div>{invoice.business.city}</div>
                    <div>{invoice.business.number}</div>
                </div>

                <div className="invoice-information">
                    <h1>INVOICE</h1>

                    <div>
                        Invoice #{invoice.invoiceNumber}
                    </div>

                    <div>
                        {invoice.date}
                    </div>
                </div>
            </header>

            {/* Receiver */}
            <section className="invoice-receiver">
                <div className="invoice-section-label">
                    {template === "classic" ? "TO:" : "Bill to"}
                </div>

                <div className="invoice-person-name">{invoice.customer.name}</div>
                <div>{invoice.customer.address}</div>
                <div>{invoice.customer.city}</div>
                <div>{invoice.customer.number}</div>
            </section>

            {/* Items */}
            <table className="invoice-items">
                <thead>
                    <tr>
                        <th>Description</th>
                        <th>Quantity</th>
                        <th>Unit Price</th>
                        <th>Amount</th>
                    </tr>
                </thead>

                <tbody>
                    {invoice.items.map((item) => (
                        <tr key={item.id}>
                            <td>{item.description}</td>
                            <td>{item.quantity}</td>
                            <td>{formatMoney(item.unitPrice)}</td>
                            <td>
                                {formatMoney(lineTotal(item))}
                            </td>
                        </tr>
                    ))}
                </tbody>

                <tfoot>
                    <tr>
                         <td colSpan={3}>Total</td>
                        <td>{formatMoney(total)}</td>
                    </tr>
                </tfoot>
            </table>
        </article>
    );

    return fit ? (
        <div ref={frame} className="invoice-preview-fit">
            {article}
        </div>
    ) : article;
}

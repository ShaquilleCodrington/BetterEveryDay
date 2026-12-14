import type { InvoiceData } from "./types";
// 2026-12-03: for the theme.
import { useLayoutEffect, useRef, useState } from "react";
import { applyTheme } from "./invoiceTheme";
// 2026-12-04: templates and the shared sums.
import { formatMoney, getDrawTheme, getTemplateId, lineTotal } from "./invoiceTemplates";
// 2026-12-12 (Shaq, round 9): arranged sections, details, totals.
import { contactLines, detailRows, labelOf, totalRows, visibleSections } from "./invoiceFields";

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
                    {contactLines(invoice.business).map((line, i) => <div key={i}>{line}</div>)}
                </div>

                <div className="invoice-information">
                    <h1>{labelOf(invoice, "title")}</h1>

                    <div>
                        Invoice #{invoice.invoiceNumber}
                    </div>

                    <div>
                        {invoice.date}
                    </div>
                </div>
            </header>

            {/* 2026-12-12 (Shaq, round 9): the parts under the header, in
                the order the user arranged them (invoiceFields.ts). */}
            {visibleSections(invoice).map((section, index) => {
                if (section === "to") return (
                    <section key="to" className={index === 0 ? "invoice-receiver" : "invoice-receiver invoice-receiver--later"}>
                        <div className="invoice-section-label">
                            {invoice.layout?.labels?.to?.trim() || (template === "classic" ? "TO:" : labelOf(invoice, "to"))}
                        </div>

                        <div className="invoice-person-name">{invoice.customer.name}</div>
                        {contactLines(invoice.customer).map((line, i) => <div key={i}>{line}</div>)}
                    </section>
                );

                if (section === "details") return (
                    <section key="details" className="invoice-details">
                        <div className="invoice-section-label">{labelOf(invoice, "details")}</div>
                        <dl>
                            {detailRows(invoice).map((row, i) => (
                                <div key={i} className="invoice-details__row">
                                    <dt>{row.label}</dt>
                                    <dd>{row.value}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                );

                if (section === "notes" || section === "payment") return (
                    <section key={section} className={`invoice-note invoice-note--${section}`}>
                        <div className="invoice-section-label">{labelOf(invoice, section)}</div>
                        <p>{section === "notes" ? invoice.notes : invoice.paymentDetails}</p>
                    </section>
                );

                return (
                    <table key="items" className="invoice-items">
                        <thead>
                            <tr>
                                <th>{labelOf(invoice, "description")}</th>
                                <th>{labelOf(invoice, "quantity")}</th>
                                <th>{labelOf(invoice, "unitPrice")}</th>
                                <th>{labelOf(invoice, "amount")}</th>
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
                            {totalRows(invoice).map((row) => (
                                <tr key={row.label} className={row.total ? "invoice-total-row" : "invoice-sum-row"}>
                                    <td colSpan={3}>{row.label}</td>
                                    <td>{formatMoney(row.value)}</td>
                                </tr>
                            ))}
                        </tfoot>
                    </table>
                );
            })}
        </article>
    );

    return fit ? (
        <div ref={frame} className="invoice-preview-fit">
            {article}
        </div>
    ) : article;
}

import { FilePlus, ChevronLeft, ChevronRight } from "lucide-react";
import type { InvoiceData } from "./types";
// 2026-12-03: hover a saved invoice to preview it.
import HoverPreview from "../document/HoverPreview";
import InvoicePreview from "./invoicePreview";

interface InvoiceSidebarProps {
    invoices: InvoiceData[];
    currentInvoiceId: string;
    collapsed: boolean;
    onToggle: () => void;
    onCreateInvoice: () => void;
    onSelectInvoice: (invoice: InvoiceData) => void;
    // 2026-12-04: deletes a saved invoice (the × beside it).
    onDeleteInvoice: (invoice: InvoiceData) => void;
}

export default function InvoiceSidebar({
    invoices,
    currentInvoiceId,
    collapsed,
    onToggle,
    onCreateInvoice,
    onSelectInvoice,
    onDeleteInvoice,
}: InvoiceSidebarProps) {
    return (
        <aside className={`invoice-sidebar ${collapsed ? "collapsed" : ""}`}>
            <div className="invoice-sidebar-header">
                {!collapsed && <h2>Invoices</h2>}

                <button
                    type="button"
                    className="invoice-sidebar-toggle"
                    onClick={onToggle}
                    aria-label={
                        collapsed
                            ? "Expand invoice sidebar"
                            : "Collapse invoice sidebar"
                    }
                >
                    {collapsed ? (
                        <ChevronRight size={18} />
                    ) : (
                        <ChevronLeft size={18} />
                    )}
                </button>
            </div>

            <button
                type="button"
                className="invoice-create-button"
                onClick={onCreateInvoice}
            >
                <FilePlus size={18} />

                {!collapsed && (
                    <span>Create Invoice</span>
                )}
            </button>

            {!collapsed && (
                <div className="invoice-list">
                    {invoices.map((savedInvoice) => (
                        // 2026-12-04: a row: the invoice, and an × to delete it
                        // (like the × beside notebooks and journeys).
                        <div key={savedInvoice.id} className="invoice-list-row">
                        {/* 2026-12-03: the same hover preview as page links;
                            Open in the card opens the invoice for editing. */}
                        <HoverPreview
                            key={savedInvoice.id}
                            render={() => ({
                                title: `Invoice ${savedInvoice.invoiceNumber}`,
                                body: <InvoicePreview invoice={savedInvoice} />,
                            })}
                            onOpen={() => onSelectInvoice(savedInvoice)}
                        >
                        <button
                            type="button"
                            className={`invoice-list-item ${
                                savedInvoice.id === currentInvoiceId
                                    ? "active"
                                    : ""
                            }`}
                            onClick={() =>
                                onSelectInvoice(savedInvoice)
                            }
                        >
                            <span>
                                {savedInvoice.invoiceNumber}
                            </span>

                            <small>
                                {savedInvoice.customer.name ||
                                    "No customer"}
                            </small>
                        </button>
                        </HoverPreview>

                        <button
                            type="button"
                            className="invoice-delete-button"
                            onClick={() => onDeleteInvoice(savedInvoice)}
                            title={`Delete invoice ${savedInvoice.invoiceNumber}`}
                            aria-label={`Delete invoice ${savedInvoice.invoiceNumber}`}
                        >
                            ×
                        </button>
                        </div>
                    ))}
                </div>
            )}
        </aside>
    );
}
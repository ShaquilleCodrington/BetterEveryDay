import { useState } from "react";
import InvoiceEditor from "../Features/invoice/invoiceEditor";
import InvoicePreview from "../Features/invoice/invoicePreview";
import { defaultInvoice } from "../Features/invoice/defaults";
import type { InvoiceData } from "../Features/invoice/types";
import InvoiceSidebar from "../Features/invoice/invoiceSidebar";
import { getInvoices, saveInvoice as saveInvoiceToStorage, } from "../Features/invoice/invoiceStorage";
import { ChevronRight } from "lucide-react";
import "../Features/invoice/invoice.css";
// 2026-12-03: print and PDF.
import { FileDown, Printer } from "lucide-react";
import { downloadInvoicePdf } from "../Features/document/exportPdf";

export default function InvoicePage() {
    const [invoice, setInvoice] = useState<InvoiceData>(
        defaultInvoice()
    );
     const [invoices, setInvoices] = useState<InvoiceData[]>(
        getInvoices()
    );

    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

    function createInvoice() {
        setInvoice(defaultInvoice());
    }

    function selectInvoice(savedInvoice: InvoiceData) {
        setInvoice(savedInvoice);
    }

    function saveInvoice() {
        saveInvoiceToStorage(invoice);
    setInvoices(getInvoices());
    }

    // 2026-12-03: the browser's print dialog, showing only the invoice
    // (print rules in invoice.css). "Save as PDF" is offered there too.
    function printInvoice() {
        window.print();
    }

    // 2026-12-03: a PDF file of the invoice (Save As, or a download).
    const [pdfStatus, setPdfStatus] = useState<string | null>(null);

    async function exportInvoicePdf() {
        setPdfStatus("Making the PDF…");
        try {
            const result = await downloadInvoicePdf(invoice);
            setPdfStatus(result === "cancelled" ? null : result === "saved" ? "PDF saved." : "PDF downloaded.");
        } catch {
            setPdfStatus("The PDF couldn't be made. Try again.");
        }
    }

    return (

         <div className="invoice-page">
            <InvoiceSidebar
                invoices={invoices}
                currentInvoiceId={invoice.id}
                collapsed={sidebarCollapsed}
                onToggle={() =>
                    setSidebarCollapsed(!sidebarCollapsed)
                }
                onCreateInvoice={createInvoice}
                onSelectInvoice={selectInvoice}
            />

        <main className="invoice-workspace">
            {sidebarCollapsed && (
                <div className="invoice-workspace-sidebar-control">
                    <button
                        type="button"
                        className="invoice-workspace-sidebar-toggle"
                        onClick={() => setSidebarCollapsed(false)}
                        aria-label="Expand invoice sidebar"
                    >
                        <ChevronRight size={18} />
                    </button>
                    </div>
                )}

            <div className="invoice-editor-area">
            <InvoiceEditor
                invoice={invoice}
                onChange={setInvoice}
            />
            </div>
                        
            <div className="invoice-preview-area">
                <div className="invoice-actions">
             <button
                    type="button"
                    className="invoice-save-button"
                     onClick={saveInvoice}
                >
                    Save Invoice
                </button>

                {/* 2026-12-03 */}
                <button type="button" className="invoice-save-button" onClick={printInvoice}>
                    <Printer size={16} aria-hidden="true" /> Print
                </button>
                <button type="button" className="invoice-save-button" onClick={exportInvoicePdf}>
                    <FileDown size={16} aria-hidden="true" /> Export PDF
                </button>
                {pdfStatus && <span role="status" className="invoice-pdf-status">{pdfStatus}</span>}

                </div>
            <InvoicePreview
                invoice={invoice}
            />
            
         </div>
        </main>
     </div>
    );
}
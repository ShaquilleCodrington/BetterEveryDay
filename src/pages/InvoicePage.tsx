import { useState } from "react";
import InvoiceEditor from "../Features/invoice/invoiceEditor";
import InvoicePreview from "../Features/invoice/invoicePreview";
import { defaultInvoice } from "../Features/invoice/defaults";
import type { InvoiceData } from "../Features/invoice/types";
import InvoiceSidebar from "../Features/invoice/invoiceSidebar";
import { getInvoices, saveInvoice as saveInvoiceToStorage, } from "../Features/invoice/invoiceStorage";
// 2026-12-04: deleting saved invoices.
import { deleteInvoice } from "../Features/invoice/invoiceStorage";
import { ChevronRight } from "lucide-react";
import "../Features/invoice/invoice.css";
// 2026-12-03: print and PDF.
import { FileDown, Printer } from "lucide-react";
import { downloadInvoicePdf } from "../Features/document/exportPdf";
// 2026-12-04: the logo, and the phone's side switch (as in Research).
import { deleteLogo, useInvoiceLogo } from "../Features/invoice/invoiceLogo";
import { useResearchMobile } from "../Features/research/researchStorage";
import { ArrowLeftRight } from "lucide-react";

export default function InvoicePage() {
    const [invoice, setInvoice] = useState<InvoiceData>(
        defaultInvoice()
    );
     const [invoices, setInvoices] = useState<InvoiceData[]>(
        getInvoices()
    );

    // 2026-12-04: on a phone one side shows at a time (as in Research):
    // the fields, or the document. The switch button flips them.
    const isMobile = useResearchMobile();
    const [mobileSide, setMobileSide] = useState<"edit" | "preview">("edit");

    // 2026-12-04: on a phone the invoice list starts closed (it took
    // most of the screen), and closes again once an invoice is picked.
    const [sidebarCollapsed, setSidebarCollapsed] = useState(isMobile);

    // 2026-12-04: the open invoice's logo, read only now that it's open.
    const logo = useInvoiceLogo(invoice.logoId);

    function createInvoice() {
        setInvoice(defaultInvoice());
        if (isMobile) setSidebarCollapsed(true);
    }

    function selectInvoice(savedInvoice: InvoiceData) {
        setInvoice(savedInvoice);
        if (isMobile) setSidebarCollapsed(true);
    }

    // 2026-12-04: deletes a saved invoice, and its logo from this device.
    // If it's the one open, a new blank invoice takes its place.
    function deleteSavedInvoice(savedInvoice: InvoiceData) {
        deleteInvoice(savedInvoice.id);
        if (savedInvoice.logoId) deleteLogo(savedInvoice.logoId);
        setInvoices(getInvoices());

        if (savedInvoice.id === invoice.id) setInvoice(defaultInvoice());
    }

    function saveInvoice() {
        // 2026-12-04: a logo that was replaced or removed is deleted
        // from this device once the change is saved.
        const previousLogoId = invoices.find((saved) => saved.id === invoice.id)?.logoId;
        if (previousLogoId && previousLogoId !== invoice.logoId) deleteLogo(previousLogoId);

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
            // 2026-12-04: with its template and logo.
            const result = await downloadInvoicePdf(invoice, logo ?? null);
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
                onDeleteInvoice={deleteSavedInvoice}
            />

        <main className={`invoice-workspace${isMobile ? ` invoice-workspace--mobile-${mobileSide}` : ""}`}>
            {/* 2026-12-04: phone only. */}
            {isMobile && (
                <div className="invoice-side-switch">
                    <button
                        type="button"
                        className="invoice-save-button"
                        onClick={() => setMobileSide(mobileSide === "edit" ? "preview" : "edit")}
                    >
                        <ArrowLeftRight size={16} aria-hidden="true" />
                        {mobileSide === "edit" ? "Show Invoice" : "Edit Fields"}
                    </button>
                </div>
            )}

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
                logo={logo}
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
            {/* 2026-12-04: the document, updated as you type. */}
            <InvoicePreview
                invoice={invoice}
                logo={logo}
                fit
            />
            
         </div>
        </main>
     </div>
    );
}
// ======================================================
// DocumentPreviewPane.tsx       (added 2026-11-30)
// ------------------------------------------------------
// The preview side of the editor's split view, like the
// invoice page: you edit on the left and see the document
// on the right. It reads the editor's live state, so each
// edit (and each right-click format) shows straight away.
//
// "This page" or the whole notebook / journey, then
// Download PDF (exportPdf.ts) or Print (the browser's
// print dialog, showing only the document).
// ======================================================

import { useEffect, useMemo, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Download, Printer, X, Copy } from "lucide-react";

import type { Task } from "../../Data/tasks";
import type { Block, Notebook, Page } from "../notes/types";
import DocumentPreview from "./DocumentPreview";
import { buildDocPage, sourceFromState } from "./documentModel";
import { downloadPdf } from "./exportPdf";

export default function DocumentPreviewPane({
    page, notebook, pages, blocks, tasks, wholeLabel, onClose,
}: {
    page: Page;
    // The page's notebook, for "Whole notebook" in page order.
    notebook?: Notebook;
    pages: Page[];
    blocks: Block[];
    tasks: Task[];
    // "Whole notebook" or "Whole journey".
    wholeLabel: string;
    onClose: () => void;
}) {
    const [whole, setWhole] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    // While true, a copy of the document is placed for printing.
    const [printing, setPrinting] = useState(false);
    const bodyRef = useRef<HTMLDivElement>(null);

    // 2026-12-16 (Shaq): copy the whole page (or notebook) in one go, with
    // its headings, lists and bold kept, to paste into a page, an email or a doc.
    async function handleCopy() {
        const body = bodyRef.current;
        if (!body) return;
        const text = body.innerText;
        try {
            if (window.ClipboardItem && navigator.clipboard?.write) {
                await navigator.clipboard.write([new ClipboardItem({
                    "text/html": new Blob([body.innerHTML], { type: "text/html" }),
                    "text/plain": new Blob([text], { type: "text/plain" }),
                })]);
            } else {
                await navigator.clipboard.writeText(text);
            }
            setMessage(whole ? "The whole notebook is copied. Paste it anywhere." : "The page is copied. Paste it anywhere.");
        } catch (error) {
            console.error("[document] copy failed:", error);
            setMessage("Couldn't copy. Your browser may have blocked it; try again.");
        }
    }

    const docPages = useMemo(() => {
        const chosen = whole && notebook
            ? notebook.pageIds.flatMap(id => pages.find(item => item.id === id) ?? [])
            : [page];

        return chosen.map(item => buildDocPage(sourceFromState(item, blocks, tasks)));
    }, [whole, notebook, pages, page, blocks, tasks]);

    const title = whole && notebook ? notebook.title : page.title;

    async function handleDownload() {
        setBusy(true);
        setMessage(null);

        try {
            // 2026-11-30: Save As where available; says what happened.
            const result = await downloadPdf(docPages, title);
            setMessage(
                result === "saved" ? "PDF saved."
                : result === "downloaded" ? "PDF downloaded."
                : null);
        } catch (error) {
            console.error("[document] PDF export failed:", error);
            setMessage("The PDF couldn't be made. Please try again.");
        } finally {
            setBusy(false);
        }
    }

    // Only the document is printed (Css/research-documents.css, "Document printing").
    // The copy is placed first, then the print dialog opens.
    useEffect(() => {
        if (!printing) return;

        const done = () => {
            document.body.classList.remove("printing-document");
            setPrinting(false);
        };

        document.body.classList.add("printing-document");
        window.addEventListener("afterprint", done, { once: true });
        window.print();

        return () => {
            window.removeEventListener("afterprint", done);
            document.body.classList.remove("printing-document");
        };
    }, [printing]);

    return (
        <aside className="document-pane" aria-label="Document preview">
            <div className="document-pane-bar">
                <div role="group" aria-label="What to preview" style={{ display: "flex", gap: "8px" }}>
                    <button type="button" aria-pressed={!whole}
                        className={!whole ? "btn-primary" : undefined}
                        onClick={() => setWhole(false)}>
                        This page
                    </button>
                    <button type="button" aria-pressed={whole}
                        className={whole ? "btn-primary" : undefined}
                        disabled={!notebook}
                        onClick={() => setWhole(true)}>
                        {wholeLabel}
                    </button>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginLeft: "auto" }}>
                    <button type="button" onClick={handleCopy}
                        style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <Copy size={16} aria-hidden="true" /> {whole ? "Copy all" : "Copy page"}
                    </button>
                    <button type="button" onClick={handleDownload} disabled={busy}
                        style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <Download size={16} aria-hidden="true" />
                        {busy ? "Making PDF…" : "Download PDF"}
                    </button>
                    <button type="button" onClick={() => setPrinting(true)}
                        style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <Printer size={16} aria-hidden="true" /> Print
                    </button>
                    <button type="button" onClick={onClose} aria-label="Close preview" title="Close preview">
                        <X size={16} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {message && <p role="status" className="document-pane-message">{message}</p>}

            <div className="document-pane-body" ref={bodyRef}>
                <DocumentPreview pages={docPages} />
            </div>

            {printing && createPortal(
                <div className="doc-print-root">
                    <DocumentPreview pages={docPages} />
                </div>,
                document.body,
            )}
        </aside>
    );
}

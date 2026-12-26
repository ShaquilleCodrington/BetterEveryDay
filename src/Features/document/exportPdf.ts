// ======================================================
// exportPdf.ts                  (added 2026-11-30)
// ------------------------------------------------------
// Saves pages as a PDF file with real, selectable text.
// Built with pdfmake (MIT), which lays out text, breaks
// pages and embeds fonts. Both pdfmake and the fonts are
// loaded only when you export.
//
// Content comes from documentModel.ts, the same source as
// the preview, and each item is drawn the same way:
// same fonts, sizes, bold / italic / underline, margins.
// Each page of the notebook starts on a new PDF page, and
// a heading is never left alone at the bottom of a page.
//
// 2026-12-03: formatted parts of a block's text (runs) are
// written as pdfmake inline text, each with its own style.
//
// 2026-12-03: invoices export here too (downloadInvoicePdf),
// laid out like the invoice preview, and saved the same way
// as documents (Save As where available, else a download).
// ======================================================

import { findFont } from "./documentFonts";
import type { DocItem, DocPage, DocRun, DocStyle } from "./documentModel";
import { TITLE_STYLE } from "./documentModel";
// 2026-12-03: for the invoice PDF.
import type { InvoiceData } from "../invoice/types";
// 2026-12-04: templates and the shared sums.
import { formatMoney, getDrawTheme, getTemplateId, invoiceTotal, lineTotal } from "../invoice/invoiceTemplates";
import { taskStatusLabel } from "../../Data/tasks";

// US Letter, with the preview's 0.65in margins.
const PAGE_WIDTH = 612;
const MARGIN = 0.65 * 72;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const INK_MUTE = "#4a4a4a";   // the invoice theme's muted ink

function textStyle(style: DocStyle) {
    return {
        font: findFont(style.font).pdf,
        fontSize: style.size,
        bold: style.bold,
        italics: style.italic,
        ...(style.underline ? { decoration: "underline" } : {}),
    };
}

// A drawn box, so it looks the same in every font.
// 2026-12-04: text may be inline runs (formatted parts).
function checkRow(text: string | unknown[], checked: boolean, size: number) {
    const box = size * 0.7;

    return {
        columns: [
            {
                width: box + 2,
                canvas: [{
                    type: "rect", x: 0, y: size * 0.25, w: box, h: box, r: 1,
                    lineWidth: 0.8, lineColor: "#000000",
                    ...(checked ? { color: "#000000" } : {}),
                }],
            },
            { width: "*", text },
        ],
        columnGap: 6,
    };
}

// 2026-12-03: plain text, or one inline piece per run.
function textOf(item: { text: string; runs?: DocRun[] }) {
    return item.runs
        ? item.runs.map(run => ({ text: run.text, ...textStyle(run.style) }))
        : item.text;
}

function itemContent(item: DocItem): unknown {
    switch (item.kind) {
        // 2026-12-03: textOf writes formatted parts.
        case "heading":
            // headlineLevel lets pageBreakBefore keep it with what follows.
            return { text: textOf(item), ...textStyle(item.style), margin: [0, 10, 0, 4], headlineLevel: 1 };

        case "paragraph":
            return { text: textOf(item), ...textStyle(item.style), margin: [0, 0, 0, 4] };

        case "space":
            return { text: " ", fontSize: 11 };

        case "list":
            // 2026-12-04: each line with its formatted parts, if any.
            // 2026-12-25 (Shaq): an empty line is a gap, with no dot.
            return { ul: item.items.map(line => line.text.trim() === ""
                ? { text: " ", listType: "none" }
                : { text: textOf(line) }), ...textStyle(item.style), margin: [0, 0, 0, 4] };

        case "checklist":
            return {
                stack: item.items.map(entry => checkRow(textOf(entry), entry.checked, item.style.size)),
                ...textStyle(item.style),
                margin: [0, 0, 0, 4],
            };

        case "divider":
            return {
                canvas: [{ type: "line", x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.75, lineColor: INK_MUTE }],
                margin: [0, 8, 0, 8],
            };

        case "task": {
            const { task } = item;
            const meta = [
                task.dueDate ? `Due ${task.dueDate}` : "",
                taskStatusLabel(task),
                task.priority ? `Priority ${task.priority}` : "",
            ].filter(Boolean).join(" · ");

            return {
                table: {
                    widths: ["*"],
                    body: [[{
                        stack: [
                            { text: task.title || "Untitled task", bold: true, fontSize: 11 },
                            { text: meta, color: INK_MUTE },
                            // 2026-12-04: with formatted parts.
                            ...task.checklist.map((entry, index) =>
                                checkRow(textOf({ text: entry.text, runs: item.checklistRuns?.[index] }), entry.checked, 10)),
                            ...(task.notes ? [{ text: task.notes, margin: [0, 4, 0, 0] }] : []),
                        ],
                        margin: [4, 4, 4, 4],
                    }]],
                },
                layout: {
                    hLineColor: () => INK_MUTE, vLineColor: () => INK_MUTE,
                    hLineWidth: () => 0.75, vLineWidth: () => 0.75,
                },
                fontSize: 10,
                margin: [0, 4, 0, 4],
            };
        }
    }
}

export function pdfDefinition(pages: DocPage[]) {
    return {
        pageSize: "LETTER",
        pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
        defaultStyle: { font: findFont(undefined).pdf, fontSize: 11, lineHeight: 1.15 },
        content: pages.flatMap((page, index) => [
            {
                text: page.title,
                ...textStyle(TITLE_STYLE),
                margin: [0, 0, 0, 12],
                // Each notebook page starts a new PDF page.
                ...(index > 0 ? { pageBreak: "before" } : {}),
            },
            ...page.items.map(itemContent),
        ]),
        // A heading with nothing after it on this page moves to the next.
        pageBreakBefore: (node: { headlineLevel?: number }, following: unknown[]) =>
            node.headlineLevel === 1 && following.length === 0,
    };
}

// 2026-12-03: pdfmake and the fonts, loaded on first use. Shared by
// documents and invoices.
async function createPdfFrom(definition: unknown) {
    const [{ default: pdfMake }, fonts] = await Promise.all([
        import("pdfmake/build/pdfmake"),
        import("./pdfFonts"),
    ]);

    for (const container of fonts.standardFonts) pdfMake.addFontContainer(container);
    pdfMake.addVirtualFileSystem(fonts.fontFiles);
    pdfMake.addFonts(fonts.embeddedFonts);

    return pdfMake.createPdf(definition as Parameters<typeof pdfMake.createPdf>[0]);
}

async function createPdf(pages: DocPage[]) {
    // pdfmake writes its layout into the objects it is given (list items
    // become objects), so it gets its own copy. Otherwise the preview,
    // which shares these pages, breaks after an export.
    return createPdfFrom(pdfDefinition(structuredClone(pages)));
}

// 2026-12-03: an invoice laid out like its preview: business on the
// left and INVOICE, number and date on the right, a line, the "TO:"
// box, then the items with their total. Colours come from the
// invoice's theme (white paper, dark ink).
//
// 2026-12-04: drawn by the invoice's template (Classic as above,
// Modern, Minimal), matching the preview, with the logo when there is
// one. Sums come from invoiceTemplates.ts, the same as the preview.
export function invoicePdfDefinition(invoice: InvoiceData, logo: string | null = null) {
    // 2026-12-04: with the invoice's accent colour.
    const theme = getDrawTheme(invoice);
    const template = getTemplateId(invoice);
    const lines = (contact: InvoiceData["business"]) =>
        [contact.address, contact.city, contact.number].filter(line => line.trim() !== "");
    const total = invoiceTotal(invoice);
    const cell = { margin: [0, 6, 0, 6] };
    const right = { ...cell, alignment: "right" };
    const head = { bold: true, fontSize: 8, color: theme.inkMute, characterSpacing: 0.8 };
    // The logo keeps its shape inside this box (never stretched).
    const logoBlock = logo ? [{ image: logo, fit: [170, 64], margin: [0, 0, 0, 10] }] : [];

    const itemRows = (cellStyle: object, rightStyle: object) =>
        invoice.items.map(item => [
            { text: item.description, ...cellStyle },
            { text: String(item.quantity), ...rightStyle },
            { text: formatMoney(item.unitPrice), ...rightStyle },
            { text: formatMoney(lineTotal(item)), ...rightStyle },
        ]);

    const base = {
        pageSize: "LETTER",
        pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
        defaultStyle: { font: findFont(undefined).pdf, fontSize: 10.5, lineHeight: 1.3, color: theme.ink },
    };

    if (template === "modern") {
        // A colour band across the top with INVOICE, its number and
        // date; From and Bill to side by side; a coloured table header
        // and total.
        const label = { text: "", bold: true, fontSize: 8, color: theme.accent, characterSpacing: 1, margin: [0, 0, 0, 6] };
        const bandHeight = MARGIN + 92;

        return {
            ...base,
            background: (page: number) => page === 1
                ? { canvas: [{ type: "rect", x: 0, y: 0, w: PAGE_WIDTH, h: bandHeight, color: theme.accent }] }
                : null,
            content: [
                {
                    stack: [
                        { text: "INVOICE", fontSize: 26, bold: true, color: theme.accentInk, margin: [0, 0, 0, 6] },
                        { text: `Invoice #${invoice.invoiceNumber}`, color: theme.accentInk },
                        { text: invoice.date, color: theme.accentInk },
                    ],
                    margin: [0, 0, 0, bandHeight - MARGIN - 80 + 34],
                },
                {
                    columns: [
                        { stack: [
                            { ...label, text: "FROM" },
                            ...logoBlock,
                            { text: invoice.business.name, fontSize: 14, bold: true },
                            ...lines(invoice.business),
                        ] },
                        { stack: [
                            { ...label, text: "BILL TO" },
                            { text: invoice.customer.name, fontSize: 14, bold: true },
                            ...lines(invoice.customer),
                        ] },
                    ],
                    columnGap: 24,
                    margin: [0, 0, 0, 28],
                },
                {
                    table: {
                        headerRows: 1,
                        widths: ["40%", "*", "*", "*"],
                        body: [
                            [
                                { text: "DESCRIPTION", ...head, color: theme.accentInk, fillColor: theme.accent, margin: [8, 7, 0, 7] },
                                { text: "QUANTITY", ...head, color: theme.accentInk, fillColor: theme.accent, ...right, margin: [0, 7, 0, 7] },
                                { text: "UNIT PRICE", ...head, color: theme.accentInk, fillColor: theme.accent, ...right, margin: [0, 7, 0, 7] },
                                { text: "AMOUNT", ...head, color: theme.accentInk, fillColor: theme.accent, ...right, margin: [0, 7, 8, 7] },
                            ],
                            ...itemRows({ margin: [8, 7, 0, 7] }, { alignment: "right", margin: [0, 7, 0, 7] })
                                .map(row => [row[0], row[1], row[2], { ...row[3], margin: [0, 7, 8, 7] }]),
                            [
                                { text: "Total", colSpan: 3, bold: true, fontSize: 12, alignment: "right", margin: [0, 10, 14, 10] },
                                {}, {},
                                { text: formatMoney(total), bold: true, fontSize: 12, alignment: "right",
                                    color: theme.accentInk, fillColor: theme.accent, margin: [0, 10, 8, 10] },
                            ],
                        ],
                    },
                    layout: {
                        hLineWidth: (row: number, node: { table: { body: unknown[] } }) =>
                            row <= 1 || row >= node.table.body.length - 1 ? 0 : 0.5,
                        hLineColor: () => theme.inkSoft,
                        vLineWidth: () => 0,
                        paddingLeft: () => 0,
                        paddingRight: () => 0,
                        paddingTop: () => 0,
                        paddingBottom: () => 0,
                    },
                },
            ],
        };
    }

    if (template === "minimal") {
        // Plenty of space, small labels, hairlines only.
        const label = { bold: true, fontSize: 7.5, color: theme.inkMute, characterSpacing: 1.2, margin: [0, 0, 0, 6] };
        const muted = { color: theme.inkMute };

        return {
            ...base,
            content: [
                {
                    columns: [
                        { stack: [
                            ...logoBlock,
                            { text: invoice.business.name, fontSize: 12, bold: true },
                            ...lines(invoice.business).map(line => ({ text: line, ...muted })),
                        ] },
                        { stack: [
                            { text: "INVOICE", fontSize: 22, characterSpacing: 4, margin: [0, 0, 0, 8] },
                            { text: `Invoice #${invoice.invoiceNumber}`, ...muted },
                            { text: invoice.date, ...muted },
                        ], alignment: "right" },
                    ],
                    margin: [0, 0, 0, 40],
                },
                {
                    stack: [
                        { text: "BILL TO", ...label },
                        { text: invoice.customer.name, bold: true },
                        ...lines(invoice.customer).map(line => ({ text: line, ...muted })),
                    ],
                    margin: [0, 0, 0, 36],
                },
                {
                    table: {
                        headerRows: 1,
                        widths: ["40%", "*", "*", "*"],
                        body: [
                            [
                                { text: "DESCRIPTION", ...head, ...cell },
                                { text: "QUANTITY", ...head, ...right },
                                { text: "UNIT PRICE", ...head, ...right },
                                { text: "AMOUNT", ...head, ...right },
                            ],
                            ...itemRows({ ...cell, margin: [0, 8, 0, 8] }, { ...right, margin: [0, 8, 0, 8] }),
                            [
                                { text: "Total", colSpan: 3, fontSize: 11, ...right, margin: [0, 12, 14, 0], ...muted },
                                {}, {},
                                { text: formatMoney(total), bold: true, fontSize: 13, ...right, margin: [0, 10, 0, 0] },
                            ],
                        ],
                    },
                    // Hairlines between rows and above the total.
                    layout: {
                        hLineWidth: (row: number, node: { table: { body: unknown[] } }) =>
                            row === 0 || row === node.table.body.length ? 0 : 0.5,
                        hLineColor: () => theme.inkSoft,
                        vLineWidth: () => 0,
                        paddingLeft: () => 0,
                        paddingRight: () => 0,
                    },
                },
            ],
        };
    }

    // Classic (the layout invoices already had), plus the logo.
    return {
        ...base,
        content: [
            {
                columns: [
                    { stack: [
                        ...logoBlock,
                        { text: invoice.business.name, fontSize: 18, bold: true },
                        ...lines(invoice.business),
                    ] },
                    { stack: [
                        { text: "INVOICE", fontSize: 24, bold: true, margin: [0, 0, 0, 6] },
                        `Invoice #${invoice.invoiceNumber}`,
                        invoice.date,
                    ], alignment: "right" },
                ],
            },
            { canvas: [{ type: "line", x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.75, lineColor: theme.inkSoft }],
                margin: [0, 18, 0, 22] },
            {
                table: { widths: ["*"], body: [[{ stack: [
                    { text: "TO:", bold: true, margin: [0, 0, 0, 4] },
                    invoice.customer.name,
                    ...lines(invoice.customer),
                ], margin: [10, 8, 10, 8] }]] },
                layout: { hLineColor: () => theme.inkSoft, vLineColor: () => theme.inkSoft,
                    hLineWidth: () => 0.75, vLineWidth: () => 0.75 },
                margin: [0, 0, 0, 24],
            },
            {
                table: {
                    headerRows: 1,
                    widths: ["40%", "*", "*", "*"],
                    body: [
                        [
                            { text: "DESCRIPTION", ...head, ...cell },
                            { text: "QUANTITY", ...head, ...right },
                            { text: "UNIT PRICE", ...head, ...right },
                            { text: "AMOUNT", ...head, ...right },
                        ],
                        ...itemRows(cell, right),
                        [
                            { text: "Total", colSpan: 3, bold: true, fontSize: 12, ...right, margin: [0, 10, 14, 0] },
                            {}, {},
                            { text: formatMoney(total), bold: true, fontSize: 12, ...right, margin: [0, 10, 0, 0] },
                        ],
                    ],
                },
                // A heavier line under the header, light lines between
                // items, none around the total (as in the preview).
                layout: {
                    hLineWidth: (row: number, node: { table: { body: unknown[] } }) =>
                        row === 1 ? 1.5 : row === 0 || row >= node.table.body.length - 1 ? 0 : 0.5,
                    hLineColor: (row: number) => (row === 1 ? theme.ink : theme.inkSoft),
                    vLineWidth: () => 0,
                    paddingLeft: () => 0,
                    paddingRight: () => 0,
                },
            },
        ],
    };
}

// A safe file name from the document's title.
export function pdfFileName(title: string): string {
    const name = title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
    return `${name || "Document"}.pdf`;
}

// 2026-11-30: the system's Save As dialog, where the browser or
// desktop app offers it (Chrome, Edge, the Electron app).
interface SaveTarget {
    createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
}

type SavePicker = (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<SaveTarget>;

export type SaveResult = "saved" | "downloaded" | "cancelled";

// 2026-11-30: opens Save As so you choose the folder and name (for
// example your Desktop). The dialog has to open right after the
// click, so it comes first and the PDF is made after you choose.
// Where Save As isn't available (Firefox, Safari, the phone app),
// the PDF downloads the usual way instead.
export async function downloadPdf(pages: DocPage[], title: string): Promise<SaveResult> {
    return savePdf(pdfFileName(title), () => pdfBlob(pages));
}

// 2026-12-03: an invoice as a PDF, named after its number.
// 2026-12-04: with its logo, when it has one.
export async function downloadInvoicePdf(invoice: InvoiceData, logo: string | null = null): Promise<SaveResult> {
    return savePdf(
        pdfFileName(`Invoice ${invoice.invoiceNumber}`),
        async () => (await createPdfFrom(invoicePdfDefinition(invoice, logo))).getBlob(),
    );
}

// 2026-12-03: the saving part of downloadPdf, shared with invoices.
async function savePdf(name: string, makeBlob: () => Promise<Blob>): Promise<SaveResult> {
    const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
    let target: SaveTarget | null = null;

    if (typeof picker === "function") {
        try {
            target = await picker({
                suggestedName: name,
                types: [{ description: "PDF document", accept: { "application/pdf": [".pdf"] } }],
            });
        } catch (error) {
            // Closing the dialog is a choice, not an error.
            if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
            // Anything else (e.g. not allowed here): download instead.
            target = null;
        }
    }

    const blob = await makeBlob();

    if (target) {
        const file = await target.createWritable();
        await file.write(blob);
        await file.close();
        return "saved";
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return "downloaded";
}

// The PDF file itself.
export async function pdfBlob(pages: DocPage[]): Promise<Blob> {
    return (await createPdf(pages)).getBlob();
}

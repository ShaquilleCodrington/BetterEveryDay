// ======================================================
// DocumentPreview.tsx           (added 2026-11-30)
// ------------------------------------------------------
// Draws pages as a document on paper, the way they will
// export. Reuses the invoice preview's paper (the
// .invoice-preview sheet from invoice.css, coloured by
// the invoice's Classic theme) instead of a second one.
//
// Content comes from documentModel.ts, the same source
// the PDF export uses. Each page is its own sheet.
//
// 2026-12-03: headings and paragraphs with formatted parts
// draw each run with its own style.
// ======================================================

import { useLayoutEffect, useRef } from "react";
import type { CSSProperties } from "react";

// 2026-11-30: styles live with the other CSS files.
import { applyTheme, getDefaultTheme } from "../invoice/invoiceTheme";
import { findFont } from "./documentFonts";
import type { DocItem, DocPage, DocRun, DocStyle } from "./documentModel";
import { TITLE_STYLE } from "./documentModel";
import { taskStatusLabel } from "../../Data/tasks";

function cssFor(style: DocStyle): CSSProperties {
    return {
        fontFamily: findFont(style.font).css,
        fontSize: `${style.size}pt`,
        fontWeight: style.bold ? 700 : 400,
        fontStyle: style.italic ? "italic" : "normal",
        textDecoration: style.underline ? "underline" : "none",
    };
}

// 2026-12-03: the item's text, or its runs when it has formatted parts.
function textOf(item: { text: string; runs?: DocRun[] }) {
    return item.runs
        ? item.runs.map((run, index) => <span key={index} style={cssFor(run.style)}>{run.text}</span>)
        : item.text;
}

function Item({ item }: { item: DocItem }) {
    switch (item.kind) {
        // 2026-12-03: textOf draws formatted parts.
        case "heading":
            return <h2 className="doc-heading" style={cssFor(item.style)}>{textOf(item)}</h2>;

        case "paragraph":
            return <p className="doc-paragraph" style={cssFor(item.style)}>{textOf(item)}</p>;

        case "space":
            return <div className="doc-space" aria-hidden="true" />;

        case "list":
            return (
                <ul className="doc-list" style={cssFor(item.style)}>
                    {/* 2026-12-04: textOf draws formatted parts. */}
                    {/* 2026-12-25 (Shaq): an empty line is a gap, with no dot. */}
                    {item.items.map((line, index) => line.text.trim() === ""
                        ? <li key={index} className="doc-list-gap" aria-hidden="true" />
                        : <li key={index}>{textOf(line)}</li>)}
                </ul>
            );

        case "checklist":
            return (
                <ul className="doc-checklist" style={cssFor(item.style)}>
                    {item.items.map((entry, index) => (
                        <li key={index}>
                            <span className={`doc-box${entry.checked ? " doc-box--checked" : ""}`} aria-hidden="true" />
                            <span>{textOf(entry)}</span>
                        </li>
                    ))}
                </ul>
            );

        case "divider":
            return <hr className="doc-divider" />;

        case "task": {
            const { task } = item;

            return (
                <div className="doc-task">
                    <div className="doc-task-title">{task.title || "Untitled task"}</div>
                    <div className="doc-task-meta">
                        {task.dueDate && <>Due {task.dueDate} · </>}
                        {taskStatusLabel(task)}
                        {task.priority && <> · Priority {task.priority}</>}
                    </div>
                    {task.checklist.length > 0 && (
                        <ul className="doc-checklist">
                            {task.checklist.map((entry, index) => (
                                <li key={entry.id}>
                                    <span className={`doc-box${entry.checked ? " doc-box--checked" : ""}`} aria-hidden="true" />
                                    {/* 2026-12-04: with its formatted parts. */}
                                    <span>{textOf({ text: entry.text, runs: item.checklistRuns?.[index] })}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    {task.notes && <p className="doc-task-notes">{task.notes}</p>}
                </div>
            );
        }
    }
}

export default function DocumentPreview({ pages, compact = false }: {
    pages: DocPage[];
    // 2026-11-30: true for the small hover preview (no letter-size height).
    compact?: boolean;
}) {
    const sheets = useRef<HTMLDivElement>(null);

    // The invoice theme sets its colours and fonts as CSS variables.
    useLayoutEffect(() => {
        if (sheets.current) applyTheme(sheets.current, getDefaultTheme());
    }, []);

    return (
        <div ref={sheets} className={`doc-sheets${compact ? " doc-sheets--compact" : ""}`}>
            {pages.map(page => (
                <article key={page.pageId} className="invoice-preview doc-preview">
                    <h1 className="doc-title" style={cssFor(TITLE_STYLE)}>{page.title}</h1>
                    {page.items.map(item => <Item key={item.blockId} item={item} />)}
                </article>
            ))}
        </div>
    );
}

// ======================================================
// AboutEditor.tsx               (added 2026-12-11)
// ------------------------------------------------------
// An open group's About page, written like a notebook
// page (Shaq: no Markdown). It's the notes editor's own
// rich text: type, then highlight and right-click for
// bold, italic, underline, size and font, or use Ctrl/Cmd
// + B, I, U. Enter is a new line. Web links in the text
// turn into links when people read it.
//   AboutEditor  for the owner (Business Hub > Public page)
//   AboutView    what everyone reads
// ======================================================

import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import RichText, { getRichTextSelection } from "../notes/editor/RichText";
import FormatMenu, { spanStyle } from "../notes/editor/FormatMenu";
import { textSegments } from "../document/documentModel";
import { clearSpans, formatAt, setSpanField, shiftSpans } from "../notes/utils/blockFormat";
import type { FormatSpan } from "../notes/types";
import { safeUrl } from "../business/openGroups";

// A starting point that says what to write in each part. Headings are
// bold and a little bigger, set the same way a person would.
export function aboutExample(): { text: string; spans: FormatSpan[] } {
    const parts: [string, string][] = [
        ["Who it's for", "People in Toronto looking for their next job, at any level and in any field."],
        ["What we do together", "Share job leads, review each other's résumés and practise interviews."],
        ["When we meet", "A 30-minute video check-in every Monday at 6:30 PM. See Upcoming meetings."],
        ["How to take part", "Join, say hi in our WhatsApp, and post one lead you found this week."],
        ["Group rules", "Be kind, no selling, and keep other people's details private."],
    ];
    let text = "";
    const spans: FormatSpan[] = [];
    parts.forEach(([heading, body], index) => {
        if (index > 0) text += "\n\n";
        spans.push({ start: text.length, end: text.length + heading.length, format: { bold: true, size: 14 } });
        text += `${heading}\n${body}`;
    });
    return { text, spans };
}

export function AboutEditor({ text, spans, onChange }: {
    text: string;
    spans: FormatSpan[] | undefined;
    onChange: (text: string, spans: FormatSpan[] | undefined) => void;
}) {
    const box = useRef<HTMLDivElement>(null);
    const [menu, setMenu] = useState<{ x: number; y: number; start: number; end: number } | null>(null);

    function openMenu(event: React.MouseEvent<HTMLDivElement>) {
        if (event.shiftKey) return; // Shift + right-click: the browser's own menu
        event.preventDefault();
        const range = getRichTextSelection(event.currentTarget);
        // Nothing highlighted: the whole About page.
        setMenu({ x: event.clientX, y: event.clientY, start: range?.start ?? 0, end: range?.end ?? text.length });
    }

    return (
        <div ref={box} className="about-editor" onContextMenu={openMenu}>
            <RichText
                text={text}
                spans={spans}
                placeholder="Tell people who the group is for, what you do together, when you meet and how to take part."
                onChange={(next) => onChange(next, shiftSpans(spans, text, next))}
                onFormatSpans={(next) => onChange(text, next)}
            />
            {menu && createPortal(
                <FormatMenu
                    x={menu.x}
                    y={menu.y}
                    blockType="text"
                    onChange={() => { /* the whole page is changed through selection below */ }}
                    selection={{
                        format: formatAt(spans, menu.start),
                        onField: (key, value) => onChange(text, setSpanField(spans, menu.start, menu.end, key, value)),
                        onReset: () => onChange(text, clearSpans(spans, menu.start, menu.end)),
                    }}
                    onClose={() => setMenu(null)}
                />,
                document.body,
            )}
        </div>
    );
}

// Web links inside a piece of text.
function linkify(text: string, key: string): ReactNode[] {
    const out: ReactNode[] = [];
    const pattern = /https?:\/\/[^\s)]+/g;
    let last = 0;
    let match: RegExpExecArray | null;
    let n = 0;
    while ((match = pattern.exec(text))) {
        if (match.index > last) out.push(text.slice(last, match.index));
        const url = safeUrl(match[0]);
        out.push(url ? <a key={`${key}-${n++}`} href={url} target="_blank" rel="noreferrer noopener">{match[0]}</a> : match[0]);
        last = match.index + match[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
}

export function AboutView({ text, spans, limit }: { text: string; spans?: FormatSpan[]; limit?: number }) {
    if (!text.trim()) return <p className="business-muted">No About page yet.</p>;
    const cut = limit && text.length > limit ? limit : text.length;
    const segments = textSegments(text.slice(0, cut), (spans ?? [])
        .filter((s) => s.start < cut)
        .map((s) => ({ ...s, end: Math.min(s.end, cut) })));
    return (
        <div className="open-about">
            {segments.map((segment, index) => (
                <span key={index} style={segment.format ? spanStyle(segment.format) : undefined}>
                    {linkify(segment.text, String(index))}
                </span>
            ))}
            {cut < text.length && "…"}
        </div>
    );
}

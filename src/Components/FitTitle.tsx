// ======================================================
// FitTitle.tsx                  (added 2026-12-09)
// ------------------------------------------------------
// An editable page title that fits its box instead of
// getting cut off (Shaq, Dec 9):
//   1. It starts big (MAX_PX).
//   2. As the title gets longer it shrinks so it still fits
//      on one line, but never below MIN_PX, which is about
//      1.4 times the normal 14px text, so it still reads
//      as a title.
//   3. Past that it wraps onto new lines at MIN_PX and the
//      box grows with it, so the rest of the page moves
//      down instead of being covered.
// Enter doesn't add a line; it finishes editing.
// Used by the Notebook and Journey page titles.
// ======================================================

import { useLayoutEffect, useRef, useState } from "react";

const MAX_PX = 40;
const MIN_PX = 20;

let measureCanvas: HTMLCanvasElement | null = null;

// How wide `text` is at `px`, in the textarea's own font.
function textWidth(text: string, px: number, el: HTMLElement): number {
    measureCanvas ??= document.createElement("canvas");
    const ctx = measureCanvas.getContext("2d");
    if (!ctx) return 0;
    const style = getComputedStyle(el);
    ctx.font = `${style.fontWeight} ${px}px ${style.fontFamily}`;
    const spacing = parseFloat(style.letterSpacing) || 0;
    return ctx.measureText(text).width + spacing * text.length;
}

type Props = {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
};

export default function FitTitle({ value, onChange, placeholder, className }: Props) {
    const ref = useRef<HTMLTextAreaElement>(null);
    const [fontPx, setFontPx] = useState(MAX_PX);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fit = () => {
            // A little slack so rounding never pushes the last letter over.
            const room = (el.clientWidth - 4) * 0.97;
            const text = value || placeholder || "";
            let px = MAX_PX;
            if (room > 0) {
                const wide = textWidth(text, MAX_PX, el);
                if (wide > room) px = Math.max(MIN_PX, Math.floor((MAX_PX * room) / wide));
            }
            setFontPx(px);
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(el);
        return () => observer.disconnect();
    }, [value, placeholder]);

    // Grow or shrink the box to the wrapped height, once the size is applied.
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight}px`;
    }, [value, fontPx]);

    return (
        <textarea
            ref={ref}
            rows={1}
            className={`fit-title${className ? ` ${className}` : ""}`}
            style={{ fontSize: `${fontPx}px` }}
            value={value}
            placeholder={placeholder}
            aria-label={placeholder || "Title"}
            onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
            onKeyDown={(e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                }
            }}
        />
    );
}

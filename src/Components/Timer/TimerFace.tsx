// ======================================================
// TimerFace.tsx                (added 2026-12-24 (Shaq))
// ------------------------------------------------------
// What the floating timer's face looks like, and the
// looping side-to-side picker for it.
//
// Faces:
// - Paper: the colour of the page you write on (the light
//   page in light mode, black in dark mode).
// - Your background: a window onto whatever background
//   the app shows right now (star field, city, gradient,
//   or light mode's), lined up with what's behind it.
// - Star field, City, Gradient: the app's real backgrounds
//   with your settings (public/timer-face.html runs the
//   same scripts), playing on their own inside the timer.
// - Your colour: any colour you pick.
//
// The picker loops: keep swiping or pressing the arrows
// one way and it comes back round to the start, so you
// never have to go back to find one.
// ======================================================
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type FaceKind = "paper" | "yours" | "stars" | "city" | "gradient" | "colour";
export type TimerFace = { kind: FaceKind; colour: string };

const KEY = "bettereveryday:timerFace";
export const FACES: { kind: FaceKind; label: string }[] = [
    { kind: "paper", label: "Paper" },
    { kind: "yours", label: "Your background" },
    { kind: "stars", label: "Star field" },
    { kind: "city", label: "City" },
    { kind: "gradient", label: "Gradient" },
    { kind: "colour", label: "Your colour" },
];

function loadFace(): TimerFace
{
    try
    {
        const saved = JSON.parse(localStorage.getItem(KEY) || "null");
        if (saved && FACES.some((f) => f.kind === saved.kind)) return { colour: "#3b2a7a", ...saved };
    }
    catch { /* start fresh */ }
    return { kind: "paper", colour: "#3b2a7a" };
}

export function useTimerFace()
{
    const [face, setFace] = useState<TimerFace>(loadFace);
    useEffect(() => {
        try { localStorage.setItem(KEY, JSON.stringify(face)); } catch { /* full */ }
    }, [face]);
    return [face, setFace] as const;
}

function isDarkColour(hex: string): boolean
{
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return true;
    const v = parseInt(m[1], 16);
    const lum = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
    return lum < 0.55;
}

// Whether the words on this face should be light (dark face) or dark.
export function faceTone(face: TimerFace): "light" | "dark"
{
    // Paper is the page colour: light in light mode, dark in dark mode.
    if (face.kind === "paper") return document.documentElement.dataset.theme === "light" ? "dark" : "light";
    if (face.kind === "colour") return isDarkColour(face.colour) ? "light" : "dark";
    if (face.kind === "yours") return document.documentElement.dataset.theme === "light" ? "dark" : "light";
    return "light";
}

// The app background that is showing right now: a canvas (star field or
// city) or the gradient layer.
function activeBackground(): HTMLCanvasElement | HTMLElement | null
{
    for (const id of ["star-canvas", "city-canvas", "gradient-bg"])
    {
        const el = document.getElementById(id);
        if (el && getComputedStyle(el).display !== "none") return el;
    }
    return null;
}

// "Your background": copies the part of the live background that sits
// behind the timer, every frame while it shows, so the stars and the
// city keep moving in the face.
function LiveWindow({ faceRef }: { faceRef: RefObject<HTMLDivElement | null> })
{
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [gradient, setGradient] = useState<string | null>(null);

    useEffect(() => {
        let raf = 0;
        const draw = () => {
            raf = requestAnimationFrame(draw);
            const src = activeBackground();
            const face = faceRef.current, out = canvasRef.current;
            if (!src || !face || !out) return;
            if (!(src instanceof HTMLCanvasElement))
            {
                // The gradient layer: show the same gradient, fixed to the
                // window, so the face lines up with what's around it.
                const bg = (src as HTMLElement).style.background || getComputedStyle(src).backgroundImage;
                setGradient((g) => (g === bg ? g : bg));
                return;
            }
            setGradient(null);
            const r = face.getBoundingClientRect();
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
            if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
            const sx = src.width / window.innerWidth, sy = src.height / window.innerHeight;
            const ctx = out.getContext("2d");
            if (!ctx) return;
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(src, r.left * sx, r.top * sy, r.width * sx, r.height * sy, 0, 0, w, h);
        };
        raf = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(raf);
    }, [faceRef]);

    if (gradient) return <div className="timer-face-art" style={{ background: gradient, backgroundAttachment: "fixed" }} />;
    return <canvas ref={canvasRef} className="timer-face-art" aria-hidden="true" />;
}

// The art behind the numbers.
const SCENE_MODE: Partial<Record<FaceKind, string>> = { stars: "starfield", city: "city", gradient: "gradient" };

export function FaceBackdrop({ face, faceRef }: { face: TimerFace; faceRef: RefObject<HTMLDivElement | null> })
{
    if (face.kind === "yours") return <LiveWindow faceRef={faceRef} />;
    if (face.kind === "paper") return null;   // the face's own colour (CSS)
    if (face.kind === "colour") return <div className="timer-face-art" style={{ background: face.colour }} aria-hidden="true" />;
    // The real background, running in a small page of its own.
    return (
        <iframe
            key={face.kind}
            className="timer-face-art timer-face-scene"
            src={`/timer-face.html?mode=${SCENE_MODE[face.kind]}`}
            title=""
            aria-hidden="true"
            tabIndex={-1}
        />
    );
}

// The dark-mode gradient colours from Appearance (same keys and
// defaults as public/gradient-bg.js), for the picker swatch.
function gradientCss(): string
{
    const n = (k: string, d: number) => parseFloat(localStorage.getItem(`gradient-${k}`) ?? String(d));
    return `linear-gradient(${n("angle", 160)}deg, hsl(${n("h1", 220)}, ${n("s1", 70)}%, ${n("l1", 18)}%), hsl(${n("h2", 280)}, ${n("s2", 60)}%, ${n("l2", 8)}%))`;
}

// A small swatch of each face for the picker.
function Swatch({ face }: { face: TimerFace })
{
    const style: CSSProperties = face.kind === "colour" ? { background: face.colour }
        : face.kind === "gradient" ? { background: gradientCss() } : {};
    return <span className={`timer-face-swatch timer-face-art--${face.kind}`} style={style} aria-hidden="true" />;
}

// The looping picker. The list is drawn three times; when you scroll into
// the first or last copy it quietly jumps to the same spot in the middle
// one, so it never reaches an end.
export function FacePicker({ face, onPick }: { face: TimerFace; onPick: (f: TimerFace) => void })
{
    const rowRef = useRef<HTMLDivElement>(null);
    const colourRef = useRef<HTMLInputElement>(null);
    const items = [...FACES, ...FACES, ...FACES];

    const setWidth = () => (rowRef.current ? rowRef.current.scrollWidth / 3 : 0);

    // Start on the chosen face, in the middle copy.
    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!row) return;
        const i = FACES.length + Math.max(0, FACES.findIndex((f) => f.kind === face.kind));
        const el = row.children[i] as HTMLElement | undefined;
        if (el) row.scrollLeft = el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
        // Only when it opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function onScroll()
    {
        const row = rowRef.current;
        const set = setWidth();
        if (!row || !set) return;
        if (row.scrollLeft < set * 0.5) row.scrollLeft += set;
        else if (row.scrollLeft > set * 1.5) row.scrollLeft -= set;
    }

    function nudge(dir: 1 | -1)
    {
        const row = rowRef.current;
        if (!row) return;
        const first = row.children[0] as HTMLElement | undefined;
        row.scrollBy({ left: dir * ((first?.offsetWidth ?? 80) + 6), behavior: "smooth" });
    }

    function pick(kind: FaceKind)
    {
        if (kind === "colour")
        {
            onPick({ ...face, kind });
            colourRef.current?.click();
            return;
        }
        onPick({ ...face, kind });
    }

    return (
        <div className="timer-face-picker">
            <button className="timer-face-nudge" onClick={() => nudge(-1)} aria-label="Previous faces">
                <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <div className="timer-face-row" ref={rowRef} onScroll={onScroll} role="listbox" aria-label="Timer face">
                {items.map((f, i) => {
                    const look: TimerFace = { kind: f.kind, colour: face.colour };
                    const chosen = f.kind === face.kind;
                    return (
                        <button
                            key={`${f.kind}-${i}`}
                            className={`timer-face-option${chosen ? " is-chosen" : ""}`}
                            role="option"
                            aria-selected={chosen}
                            // Only the middle copy is read out.
                            aria-hidden={i < FACES.length || i >= FACES.length * 2 ? true : undefined}
                            tabIndex={i < FACES.length || i >= FACES.length * 2 ? -1 : 0}
                            onClick={() => pick(f.kind)}
                        >
                            <Swatch face={look} />
                            <span>{f.label}</span>
                        </button>
                    );
                })}
            </div>
            <button className="timer-face-nudge" onClick={() => nudge(1)} aria-label="More faces">
                <ChevronRight size={14} aria-hidden="true" />
            </button>
            <input
                ref={colourRef}
                type="color"
                className="timer-face-colour-input"
                value={face.colour}
                onChange={(e) => onPick({ kind: "colour", colour: e.target.value })}
                aria-label="Pick your colour"
            />
        </div>
    );
}

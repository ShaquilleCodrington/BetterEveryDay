// ======================================================
// FloatingTimer.tsx            (added 2026-12-24 (Shaq))
// ------------------------------------------------------
// The countdown timer floating on top of your page.
//
// - Shaped like a stopwatch: a round face in a 3D metal
//   bezel, a knob on top and a small button on the side.
//   Drag it to move it; drag the corner grip to make it
//   bigger or smaller. It keeps its shape (everything
//   grows in proportion).
// - The knob opens all the options: quick times, the face
//   (TimerFace.tsx: paper, your background, star field,
//   city, gradient or your colour, in a looping picker),
//   "Open in a tab" and "Hide". The side button (–) hides
//   it too. Clicking a number lets you type it; the
//   arrows, Play and Reset show while the pointer is over.
// - Hidden, it keeps counting; the Timer button shows the
//   time left and brings it back.
// - Uses the same clock, numbers and buttons as the timer
//   tab (timerClock.ts, TimerControls.tsx), so both show
//   the same countdown.
// - Where it sits, its size and whether it shows are kept
//   on this device (bettereveryday:floatingTimer). It is
//   always kept fully inside the window.
// ======================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Minus, Watch } from "lucide-react";
import TimerCase from "./TimerCase";
import { useClickAway } from "../useClickAway";
import TimerControls from "./TimerControls";
import { pauseClock, resetClock, setDuration, setMode, shownSeconds, startClock, stopAlarm, useTimerClock } from "./timerClock";
import { useTimerFinish } from "./timerFinish";
import { FaceBackdrop, FacePicker, faceTone, useTimerFace } from "./TimerFace";
import { formatTime } from "./FormatTime";
import { FLOATING_TIMER_EVENT, openTimerTab } from "./openTimer";

type Box = { open: boolean; x: number; y: number; w: number; h: number };

const KEY = "bettereveryday:floatingTimer";
// 2026-12-24 (Shaq): a rounder stopwatch that keeps its shape:
// always this much wider than tall.
const RATIO = 1.1;
// 2026-12-25 (Shaq): shrinks as small as you like. Below SMALL it folds
// down to the time and a Play button; below TINY, the time alone (Play
// and Reset move into the knob's options).
const MIN_W = 56;
const SMALL = 200;
const TINY = 130;
// 2026-12-24 (Shaq): the quick times live in the knob's options now.
const PRESETS = [
    { label: "5m", seconds: 5 * 60 }, { label: "10m", seconds: 10 * 60 },
    { label: "20m", seconds: 20 * 60 }, { label: "30m", seconds: 30 * 60 },
    { label: "1h", seconds: 60 * 60 },
];
const EDGE = 8;
const KNOB = 30;   // the crown sticks out this far above the case (2026-12-29: taller crown)

function defaultBox(): Box
{
    const w = Math.min(300, window.innerWidth - EDGE * 2);
    return { open: false, x: window.innerWidth - w - 24, y: 96, w, h: w / RATIO };
}

// Keep the whole timer inside the window, at its own shape.
function fit(b: Box): Box
{
    const maxW = Math.max(MIN_W, Math.min(window.innerWidth - EDGE * 2, (window.innerHeight - EDGE * 2 - KNOB) * RATIO));
    const w = Math.min(Math.max(b.w, Math.min(MIN_W, maxW)), maxW);
    const h = w / RATIO;
    const x = Math.min(Math.max(b.x, EDGE), Math.max(EDGE, window.innerWidth - w - EDGE));
    const top = EDGE + KNOB;
    const y = Math.min(Math.max(b.y, top), Math.max(top, window.innerHeight - h - EDGE));
    return { ...b, x, y, w, h };
}

function loadBox(): Box
{
    try
    {
        const saved = JSON.parse(localStorage.getItem(KEY) || "null");
        if (saved && typeof saved.x === "number") return fit({ ...defaultBox(), ...saved });
    }
    catch { /* start fresh */ }
    return fit(defaultBox());
}

// The words on the Timer button: the time left while it counts down.
// Its own small piece, so only the button redraws each second.
// 2026-12-29 (Shaq): the stopwatch counts up on the button too.
export function TimerButtonLabel()
{
    const { clock, left, running } = useTimerClock();
    if (clock.ringing) return <>⏰ Time's up</>;
    if (!running) return <>Timer</>;
    return clock.mode === "stopwatch"
        ? <>Stopwatch {formatTime(shownSeconds(clock, left))}</>
        : <>Timer {formatTime(left)}</>;
}

// 2026-12-29 (Shaq): the knob, the – button and the size grip say what
// they do as soon as the mouse is on them (a browser's own title waits
// about a second, and the knob had moved by then).
function useHint()
{
    const [hint, setHint] = useState<{ text: string; x: number; y: number } | null>(null);
    const on = (text: string) => ({
        onPointerEnter: (e: React.PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setHint({ text, x: r.left + r.width / 2, y: r.top });
        },
        onPointerLeave: () => setHint(null),
        onPointerDown: () => setHint(null),
    });
    const bubble = hint && createPortal(
        <span
            className="tooltip-bubble floating-timer-hint"
            role="tooltip"
            style={{ left: Math.min(Math.max(hint.x, 90), window.innerWidth - 90), top: Math.max(8, hint.y - 8) }}
        >
            {hint.text}
        </span>,
        document.body,
    );
    return { on, bubble };
}

export default function FloatingTimer()
{
    const [box, setBox] = useState<Box>(loadBox);
    const { clock, left, running } = useTimerClock();
    const stopwatch = clock.mode === "stopwatch";
    const { on: hintOn, bubble: hintBubble } = useHint();
    const [flash, setFlash] = useState(false);
    const [face, setFace] = useTimerFace();
    const faceRef = useRef<HTMLDivElement>(null);
    // The knob's options (closes on a click anywhere else, or Escape).
    const [menu, setMenu] = useState(false);
    const wrapRef = useRef<HTMLDivElement>(null);
    const closeMenu = useCallback(() => setMenu(false), []);
    useClickAway(wrapRef, menu, closeMenu);

    // Rings once when the time is up, even while the timer is hidden.
    const onFlash = useCallback((on: boolean) => {
        setFlash(on);
        // Show it when it finishes, so you see what rang.
        if (on) setBox((b) => ({ ...b, open: true }));
    }, []);
    useTimerFinish(onFlash);
    useEffect(() => {
        if (!flash) return;
        const t = window.setTimeout(() => setFlash(false), 4500);
        return () => window.clearTimeout(t);
    }, [flash]);

    useEffect(() => {
        try { localStorage.setItem(KEY, JSON.stringify(box)); } catch { /* full */ }
    }, [box]);

    // The Timer button (toolbar, round button) shows and hides it.
    useEffect(() => {
        const onEvent = (e: Event) => {
            const how = (e as CustomEvent).detail;
            setBox((b) => fit({ ...b, open: how === "show" ? true : how === "hide" ? false : !b.open }));
        };
        const onResize = () => setBox((b) => fit(b));
        window.addEventListener(FLOATING_TIMER_EVENT, onEvent);
        window.addEventListener("resize", onResize);
        return () => {
            window.removeEventListener(FLOATING_TIMER_EVENT, onEvent);
            window.removeEventListener("resize", onResize);
        };
    }, []);

    // Moving and resizing (mouse, pen or finger).
    const drag = useRef<{ kind: "move" | "size"; px: number; py: number; start: Box } | null>(null);
    function begin(kind: "move" | "size", e: React.PointerEvent)
    {
        if (e.button !== 0) return;
        // Numbers, arrows and buttons keep their own clicks.
        if (kind === "move" && (e.target as HTMLElement).closest("button, input, .timer-unit-value")) return;
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { kind, px: e.clientX, py: e.clientY, start: box };
    }
    function move(e: React.PointerEvent)
    {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.px, dy = e.clientY - d.py;
        setBox(fit(d.kind === "move"
            ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy }
            // Resizing keeps the shape: whichever way you pull further wins.
            : { ...d.start, w: d.start.w + Math.max(dx, dy * RATIO) }));
    }
    function end() { drag.current = null; }

    if (!box.open) return null;

    // The options open above the knob, or below the face when there is
    // no room above (so they are always fully on screen).
    const menuBelow = box.y < 210;
    // Kept inside the window sideways too: lined up with the face's
    // right or left edge when centring it would run off the screen.
    const centre = box.x + box.w / 2;
    const menuSide = centre + 165 > window.innerWidth ? " is-right" : centre - 165 < 0 ? " is-left" : "";
    const hide = () => { setMenu(false); setBox((b) => ({ ...b, open: false })); };
    const size = box.w < TINY ? " is-small is-tiny" : box.w < SMALL ? " is-small" : "";
    // The knob, side button and size grip shrink with it (never past half).
    const parts = { "--timer-parts": Math.min(1, Math.max(0.5, box.w / 230)) } as React.CSSProperties;

    // 2026-12-25 (Shaq): drawn at the top level of the app (not inside the
    // page area), so it can sit over the sidebar and the page browser too.
    return createPortal(
        <div
            ref={wrapRef}
            className={`floating-timer${flash ? " timer-complete" : ""}${running ? " is-running" : ""}${size}`}
            style={{ left: box.x, top: box.y, width: box.w, height: box.h, ...parts }}
            role="dialog"
            aria-label="Timer"
        >
            {hintBubble}
            {/* 2026-12-29 (Shaq): the crown: a stem and a ribbed cap, like a
                real stopwatch. Opens the options. */}
            <button
                className="floating-timer-knob"
                onClick={() => setMenu((m) => !m)}
                aria-expanded={menu}
                aria-label="Timer options"
                {...hintOn("Options: quick times, stopwatch, face")}
            >
                <span className="floating-timer-knob-stem" aria-hidden="true" />
            </button>

            <button
                className="floating-timer-pusher"
                onClick={hide}
                aria-label="Hide the timer (it keeps counting)"
                {...hintOn("Hide (it keeps counting)")}
            >
                <Minus size={12} aria-hidden="true" />
            </button>

            {menu && (
                <div className={`floating-timer-menu${menuBelow ? " is-below" : ""}${menuSide}`} role="menu">
                    <div className="floating-timer-menu-row">
                        {PRESETS.map((p) => (
                            <button
                                key={p.label}
                                className="timer-pill"
                                role="menuitem"
                                onClick={() => { setFlash(false); setDuration(p.seconds); setMenu(false); }}
                                title={stopwatch ? `Ring at ${p.label}` : undefined}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                    {size && (
                        <div className="floating-timer-menu-row">
                            <button
                                className="timer-pill"
                                role="menuitem"
                                onClick={() => { setFlash(false); if (clock.ringing) stopAlarm(); else if (running) pauseClock(); else startClock(); }}
                            >
                                {clock.ringing ? "Stop" : running ? "Pause" : "Play"}
                            </button>
                            <button className="timer-pill" role="menuitem" onClick={() => { setFlash(false); resetClock(); }}>
                                Reset
                            </button>
                        </div>
                    )}
                    <div className="floating-timer-menu-label">Face</div>
                    <FacePicker face={face} onPick={setFace} />
                    {/* 2026-12-29 (Shaq): Stopwatch, Open in a tab and Hide along the bottom. */}
                    <div className="floating-timer-menu-row floating-timer-menu-row--bottom">
                        <button
                            className={`timer-pill${stopwatch ? " timer-pill--active" : ""}`}
                            role="menuitem"
                            aria-pressed={stopwatch}
                            onClick={() => { setFlash(false); setMode(stopwatch ? "timer" : "stopwatch"); setMenu(false); }}
                        >
                            <Watch size={12} aria-hidden="true" /> {stopwatch ? "Timer" : "Stopwatch"}
                        </button>
                        <button className="timer-pill" role="menuitem" onClick={() => { setMenu(false); openTimerTab(); }}>
                            <ExternalLink size={12} aria-hidden="true" /> Open in a tab
                        </button>
                        <button className="timer-pill" role="menuitem" onClick={hide} title="It keeps counting">
                            <Minus size={12} aria-hidden="true" /> Hide
                        </button>
                    </div>
                </div>
            )}

            <div
                className="floating-timer-bezel"
                onPointerDown={(e) => begin("move", e)}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
            >
              <TimerCase />
              <div className="floating-timer-face" ref={faceRef} data-tone={faceTone(face)} data-face={face.kind}>
                <FaceBackdrop face={face} faceRef={faceRef} />
                <div className="floating-timer-numbers">
                <TimerControls
                    totalSeconds={shownSeconds(clock, left)}
                    caption={stopwatch ? (clock.started ? "Stopwatch" : "Stopwatch · ring at (optional)") : undefined}
                    locked={stopwatch && clock.started}
                    ringing={clock.ringing}
                    onStopAlarm={stopAlarm}
                    isRunning={running}
                    onTimeChange={(s) => { setFlash(false); setDuration(s); }}
                    onStart={() => { setFlash(false); startClock(); }}
                    onPause={pauseClock}
                    onReset={() => { setFlash(false); resetClock(); }}
                />
                </div>
              </div>
            </div>

            <div
                className="floating-timer-size"
                {...hintOn("Drag to resize")}
                onPointerDown={(e) => begin("size", e)}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                aria-hidden="true"
            />
        </div>,
        document.getElementById("root") ?? document.body,
    );
}

// ======================================================
// DateTimeFields.tsx
// ------------------------------------------------------
// 2026-12-15 (Shaq): the app's own date and time boxes, in place of the
// browser's.
//   - Click the numbers to type in them; Backspace clears, and the cursor
//     moves on by itself when a part is full.
//   - Click anywhere else on the box (or its icon) for the pop-up: a small
//     month for dates, three wheels for times.
//   - Time wheels: clicking a value turns that wheel so the value goes to
//     the top, so hour, minute and AM/PM line up along the top row. The
//     mouse wheel, a swipe or the arrow keys turn them too. OK saves;
//     clicking away saves too; Escape leaves it as it was.
// Values stay the same as before: dates "YYYY-MM-DD", times "HH:MM" (24 hour).
// ======================================================

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";

const pad = (n: number) => String(n).padStart(2, "0");
const mod = (n: number, m: number) => ((n % m) + m) % m;

// ── Typing in the numbers ────────────────────────────────────────────────
type Part = { text: string; size: number; label: string; placeholder: string; letters?: boolean; sep?: string };

// The boxes of one field (month/day/year, or hour/minute/AM-PM).
function Parts({ parts, onText, onDone }: {
    parts: Part[];
    onText: (index: number, text: string) => void;
    onDone: () => void;
}) {
    const refs = useRef<(HTMLInputElement | null)[]>([]);
    const go = (index: number) => {
        const next = refs.current[index];
        if (next) { next.focus(); next.select(); }
    };
    return (
        <span className="dt-field__parts">
            {parts.map((part, index) => (
                <span key={part.label} className="dt-field__part-wrap">
                    {part.sep && <span className="dt-field__sep" aria-hidden="true">{part.sep}</span>}
                    <input
                        ref={(el) => { refs.current[index] = el; }}
                        className="dt-field__part"
                        aria-label={part.label}
                        inputMode={part.letters ? "text" : "numeric"}
                        size={part.size}
                        style={{ width: `${part.size + 0.6}ch` }}
                        placeholder={part.placeholder}
                        value={part.text}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                            if (part.letters) {
                                const last = e.target.value.slice(-1).toLowerCase();
                                if (last === "a" || last === "p") { onText(index, last === "a" ? "AM" : "PM"); }
                                else if (e.target.value === "") onText(index, "");
                                return;
                            }
                            const digits = e.target.value.replace(/\D/g, "").slice(0, part.size);
                            onText(index, digits);
                            if (digits.length === part.size) {
                                if (index < parts.length - 1) go(index + 1); else onDone();
                            }
                        }}
                        onKeyDown={(e) => {
                            if (e.key === "Backspace" && part.text === "" && index > 0) { e.preventDefault(); go(index - 1); }
                            if (e.key === "ArrowRight" && index < parts.length - 1 && e.currentTarget.selectionStart === part.text.length) { e.preventDefault(); go(index + 1); }
                            if (e.key === "ArrowLeft" && index > 0 && e.currentTarget.selectionStart === 0) { e.preventDefault(); go(index - 1); }
                            if (e.key === "/" || e.key === ":" || (e.key === " " && !part.letters)) { e.preventDefault(); if (index < parts.length - 1) go(index + 1); }
                        }}
                    />
                </span>
            ))}
        </span>
    );
}

// The box itself: numbers you can type in, the rest opens the pop-up.
function FieldBox({ icon, label, open, onOpen, children, boxRef }: {
    icon: ReactNode;
    label: string;
    open: boolean;
    onOpen: () => void;
    children: ReactNode;
    boxRef: React.RefObject<HTMLSpanElement | null>;
}) {
    return (
        <span
            ref={boxRef}
            className={`dt-field${open ? " dt-field--open" : ""}`}
            role="group"
            aria-label={label}
            onClick={(e) => {
                // The numbers take the click; anywhere else opens the pop-up
                // (and doesn't let a <label> around it jump to the first number).
                if ((e.target as HTMLElement).closest(".dt-field__part")) return;
                e.preventDefault();
                onOpen();
            }}
        >
            {children}
            <button type="button" className="dt-field__icon" tabIndex={-1} aria-label={`Open the ${label.toLowerCase()} picker`}>
                {icon}
            </button>
        </span>
    );
}

// Where the pop-up goes: under the box, or above it if there's no room.
function usePlace(boxRef: React.RefObject<HTMLSpanElement | null>, open: boolean, height: number) {
    const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
    useLayoutEffect(() => {
        if (!open || !boxRef.current) { setPlace(null); return; }
        const r = boxRef.current.getBoundingClientRect();
        const below = r.bottom + 6;
        const top = below + height > window.innerHeight - 8 ? Math.max(8, r.top - height - 6) : below;
        const left = Math.min(Math.max(8, r.left), window.innerWidth - 8 - 280);
        setPlace({ left, top });
    }, [open, boxRef, height]);
    return place;
}

// The pop-up sits over a see-through layer: a click on that layer is the
// "click away" (and goes no further, so a form behind it stays open).
function PopUp({ place, onAway, onKey, children, label }: {
    place: { left: number; top: number } | null;
    onAway: () => void;
    onKey: (e: ReactKeyboardEvent) => void;
    children: ReactNode;
    label: string;
}) {
    if (!place) return null;
    return createPortal(
        <div className="dt-pop-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onAway(); } }}>
            <div className="dt-pop" role="dialog" aria-label={label} style={{ left: place.left, top: place.top }} onKeyDown={onKey}>
                {children}
            </div>
        </div>,
        document.body,
    );
}

// ── Date ─────────────────────────────────────────────────────────────────
function dateParts(value: string): string[] {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return m ? [m[2], m[3], m[1]] : ["", "", ""];
}

function realDate(month: string, day: string, year: string): string | null {
    if (year.length !== 4 || !month || !day) return null;
    const y = Number(year), mo = Number(month), d = Number(day);
    if (mo < 1 || mo > 12 || d < 1) return null;
    const date = new Date(y, mo - 1, d);
    if (date.getMonth() !== mo - 1) return null;
    return `${year}-${pad(mo)}-${pad(d)}`;
}

const todayValue = () => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export function DateField({ value, onChange, label = "Day" }: {
    value: string;
    onChange: (value: string) => void;
    label?: string;
}) {
    const [parts, setParts] = useState(() => dateParts(value));
    const [open, setOpen] = useState(false);
    const boxRef = useRef<HTMLSpanElement>(null);
    const place = usePlace(boxRef, open, 300);
    useEffect(() => setParts(dateParts(value)), [value]);

    const [month, setMonth] = useState(() => {
        const d = value ? new Date(`${value}T12:00:00`) : new Date();
        return { year: d.getFullYear(), month: d.getMonth() };
    });
    function openPicker() {
        const d = value ? new Date(`${value}T12:00:00`) : new Date();
        setMonth({ year: d.getFullYear(), month: d.getMonth() });
        setOpen(true);
    }

    function type(index: number, text: string) {
        const next = [...parts];
        next[index] = text;
        setParts(next);
        const full = realDate(next[0], next[1], next[2]);
        if (full && full !== value) onChange(full);
    }

    const first = new Date(month.year, month.month, 1);
    const daysIn = new Date(month.year, month.month + 1, 0).getDate();
    const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
    const step = (by: number) => setMonth((m) => {
        const d = new Date(m.year, m.month + by, 1);
        return { year: d.getFullYear(), month: d.getMonth() };
    });
    const pick = (day: string) => { onChange(day); setOpen(false); };

    return (
        <>
            <FieldBox icon={<CalendarDays size={15} aria-hidden="true" />} label={label} open={open} onOpen={openPicker} boxRef={boxRef}>
                <Parts
                    parts={[
                        { text: parts[0], size: 2, label: "Month", placeholder: "mm" },
                        { text: parts[1], size: 2, label: "Day of the month", placeholder: "dd", sep: "/" },
                        { text: parts[2], size: 4, label: "Year", placeholder: "yyyy", sep: "/" },
                    ]}
                    onText={type}
                    onDone={() => undefined}
                />
            </FieldBox>
            {open && (
                <PopUp place={place} label={`Pick a ${label.toLowerCase()}`} onAway={() => setOpen(false)} onKey={(e) => { if (e.key === "Escape") setOpen(false); }}>
                    <div className="dt-month">
                        <div className="dt-month__head">
                            <button type="button" aria-label="Month before" onClick={() => step(-1)}><ChevronLeft size={15} aria-hidden="true" /></button>
                            <b>{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b>
                            <button type="button" aria-label="Next month" onClick={() => step(1)}><ChevronRight size={15} aria-hidden="true" /></button>
                        </div>
                        <div className="dt-month__grid">
                            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="dt-month__weekday">{d}</span>)}
                            {cells.map((d, i) => {
                                if (d === null) return <span key={`e${i}`} />;
                                const day = `${month.year}-${pad(month.month + 1)}-${pad(d)}`;
                                return (
                                    <button
                                        key={day}
                                        type="button"
                                        autoFocus={day === value}
                                        className={`dt-month__day${day === value ? " dt-month__day--picked" : ""}${day === todayValue() ? " dt-month__day--today" : ""}`}
                                        onClick={() => pick(day)}
                                    >
                                        {d}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="dt-pop__actions">
                            <button type="button" onClick={() => pick(todayValue())}>Today</button>
                        </div>
                    </div>
                </PopUp>
            )}
        </>
    );
}

// ── Time ─────────────────────────────────────────────────────────────────
function timeParts(value: string): string[] {
    const m = /^(\d{1,2}):(\d{2})/.exec(value);
    if (!m) return ["", "", "AM"];
    const h = Number(m[1]);
    return [String(h % 12 === 0 ? 12 : h % 12), m[2], h < 12 ? "AM" : "PM"];
}

function realTime(hour: string, minute: string, half: string): string | null {
    const h = Number(hour), m = Number(minute);
    if (!hour || minute.length !== 2 || h < 1 || h > 12 || m > 59 || (half !== "AM" && half !== "PM")) return null;
    return `${pad((h % 12) + (half === "PM" ? 12 : 0))}:${pad(m)}`;
}

const ROW = 34;   // px per row of a wheel
const SHOWN = 5;  // rows you see

// One wheel. Values go round in a loop; the picked one sits on the top row.
function Wheel({ items, value, onPick, label }: {
    items: string[];
    value: string;
    onPick: (value: string) => void;
    label: string;
}) {
    const n = items.length;
    const shown = Math.min(SHOWN, n);
    const [pos, setPos] = useState(() => Math.max(0, items.indexOf(value)));
    // Typed or changed elsewhere: turn to it the short way round.
    useEffect(() => {
        if (items[mod(pos, n)] === value) return;
        const target = items.indexOf(value);
        if (target < 0) return;
        let diff = mod(target - mod(pos, n), n);
        if (diff > n / 2) diff -= n;
        setPos((p) => p + diff);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, items.join(",")]);
    const turn = (to: number) => { setPos(to); onPick(items[mod(to, n)]); };
    const touchY = useRef<number | null>(null);

    const rows: number[] = [];
    // One row above and one below the window, so a turn slides in smoothly.
    for (let r = pos - 1; r < pos + shown + 1; r += 1) rows.push(r);
    return (
        <div
            className="dt-wheel"
            role="listbox"
            aria-label={label}
            tabIndex={0}
            style={{ height: shown * ROW }}
            onWheel={(e) => { if (Math.abs(e.deltaY) > 2) turn(pos + (e.deltaY > 0 ? 1 : -1)); }}
            onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); turn(pos + 1); }
                if (e.key === "ArrowUp") { e.preventDefault(); turn(pos - 1); }
            }}
            onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
            onTouchMove={(e) => {
                if (touchY.current === null) return;
                const moved = touchY.current - e.touches[0].clientY;
                if (Math.abs(moved) >= ROW) { turn(pos + Math.round(moved / ROW)); touchY.current = e.touches[0].clientY; }
            }}
            onTouchEnd={() => { touchY.current = null; }}
        >
            <div className="dt-wheel__track" style={{ transform: `translateY(${-pos * ROW}px)` }}>
                {rows.map((r) => {
                    const item = items[mod(r, n)];
                    return (
                        <button
                            key={r}
                            type="button"
                            role="option"
                            aria-selected={r === pos}
                            aria-hidden={r < pos || r >= pos + shown}
                            tabIndex={-1}
                            className={`dt-wheel__item${r === pos ? " dt-wheel__item--picked" : ""}`}
                            style={{ top: r * ROW, height: ROW }}
                            onClick={() => turn(r)}
                        >
                            {item}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const FIVES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

export function TimeField({ value, onChange, label = "Time" }: {
    value: string;
    onChange: (value: string) => void;
    label?: string;
}) {
    const [parts, setParts] = useState(() => timeParts(value));
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(() => timeParts(value || "09:00"));
    const boxRef = useRef<HTMLSpanElement>(null);
    const place = usePlace(boxRef, open, 250);
    useEffect(() => setParts(timeParts(value)), [value]);

    function type(index: number, text: string) {
        const next = [...parts];
        next[index] = text;
        setParts(next);
        const full = realTime(next[0], next[1], next[2]);
        if (full && full !== value) onChange(full);
    }
    function openPicker() {
        setDraft(timeParts(value || "09:00"));
        setOpen(true);
    }
    function save() {
        const full = realTime(draft[0], draft[1], draft[2]);
        if (full && full !== value) onChange(full);
        setOpen(false);
    }
    // Minutes go by 5 on the wheel; a typed 6:07 still shows its 07.
    const minutes = FIVES.includes(draft[1]) || !draft[1] ? FIVES : [...FIVES, draft[1]].sort();

    return (
        <>
            <FieldBox icon={<Clock size={15} aria-hidden="true" />} label={label} open={open} onOpen={openPicker} boxRef={boxRef}>
                <Parts
                    parts={[
                        { text: parts[0], size: 2, label: "Hour", placeholder: "--" },
                        { text: parts[1], size: 2, label: "Minute", placeholder: "--", sep: ":" },
                        { text: parts[2], size: 2, label: "AM or PM", placeholder: "AM", letters: true, sep: "\u00a0" },
                    ]}
                    onText={type}
                    onDone={() => undefined}
                />
            </FieldBox>
            {open && (
                <PopUp
                    place={place}
                    label={`Pick a ${label.toLowerCase()}`}
                    onAway={save}
                    onKey={(e) => {
                        if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
                        if (e.key === "Enter") { e.preventDefault(); save(); }
                    }}
                >
                    <div className="dt-wheels">
                        <span className="dt-wheels__band" aria-hidden="true" />
                        <Wheel label="Hour" items={HOURS} value={draft[0]} onPick={(h) => setDraft((d) => [h, d[1] || "00", d[2]])} />
                        <Wheel label="Minute" items={minutes} value={draft[1] || "00"} onPick={(m) => setDraft((d) => [d[0] || "12", m, d[2]])} />
                        <Wheel label="AM or PM" items={["AM", "PM"]} value={draft[2]} onPick={(a) => setDraft((d) => [d[0] || "12", d[1] || "00", a])} />
                    </div>
                    <div className="dt-pop__actions">
                        <span className="dt-pop__shows">{draft[0] || "12"}:{draft[1] || "00"} {draft[2]}</span>
                        <button type="button" className="btn-primary" onClick={save}>OK</button>
                    </div>
                </PopUp>
            )}
        </>
    );
}

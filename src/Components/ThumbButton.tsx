// ======================================================
// ThumbButton.tsx
// ------------------------------------------------------
// 2026-12-16 (Shaq): a small round button that floats over every page,
// bottom right to start, like Apple's AssistiveTouch: a companion for
// your thumb on a phone and your mouse on a computer.
//   Click / tap            back to the top of the page (always)
//   Hover, right-click     three shortcuts in a ring around it
//   Long press (phone)     the same ring, with the screen dimmed behind it
//   Drag                   move it anywhere; it stays there
// The three shortcuts are yours to pick in Settings > General (the small
// gear in the ring goes there): bring back the toolbar, open the sidebar,
// find on this page, back, dark/light, the timer, or a page.
// While you type it gets out of the way: hidden on phones (the keyboard
// is up), faded on computers until you point at it.
// ======================================================

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowUp, House, LibraryBig, Moon, PanelLeft, PanelTop, Search, SearchCode, Settings, Sun, Timer, X } from "lucide-react";
import { QUICK_FIND_EVENT } from "./QuickFind";
import { pagesForMode, useTheme, useWorkspaceMode, type ModePage } from "../Data/workspaceMode";
import { openTimer } from "./Timer/openTimer";
import { GENERAL_SETTINGS_KEYS } from "../Data/generalSettings";
import { CLOSE_PAGE_BROWSER_EVENT, CLOSE_SIDEBAR_EVENT, usePanelState } from "./panelState";

// ── What's saved ─────────────────────────────────────────────────────────
const KEY = "bettereveryday:thumbButton";
export const THUMB_CHANGED = "bettereveryday:thumbButtonChange";
export const OPEN_SIDEBAR_EVENT = "bettereveryday:openSidebar";
// 2026-12-16 (Shaq, round 17): opens a notebook's or journey's page browser.
export const OPEN_PAGE_BROWSER_EVENT = "bettereveryday:openPageBrowser";
export const SHOW_TOOLBAR_EVENT = "bettereveryday:showToolbar";

type ThumbSettings = {
    on: boolean;
    presets: [string, string, string];
    right: number;   // px from the right edge
    bottom: number;  // px from the bottom edge
};
// 2026-12-16 (Shaq, round 17): left to right, Home (Dashboard, or the Team
// Hub in Business), the page browser in a notebook or the sidebar anywhere
// else, and Find on this page.
// 2026-12-18 (Shaq): left to right, open the page browser, open the sidebar, find on this page.
const DEFAULTS: ThumbSettings = { on: true, presets: ["browser", "sidebar", "find"], right: 20, bottom: 24 };

export function loadThumb(): ThumbSettings {
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<ThumbSettings>;
        return { ...DEFAULTS, ...saved, presets: (saved.presets?.length === 3 ? saved.presets : DEFAULTS.presets) as ThumbSettings["presets"] };
    } catch {
        return DEFAULTS;
    }
}
export function saveThumb(next: ThumbSettings) {
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(THUMB_CHANGED));
}
function useThumbSettings() {
    const [settings, setSettings] = useState(loadThumb);
    useEffect(() => {
        const reload = () => setSettings(loadThumb());
        window.addEventListener(THUMB_CHANGED, reload);
        window.addEventListener("storage", reload);
        return () => { window.removeEventListener(THUMB_CHANGED, reload); window.removeEventListener("storage", reload); };
    }, []);
    return settings;
}

// ── The shortcuts it can hold ────────────────────────────────────────────
type Choice = { id: string; label: string; icon: ReactNode };
const ICON = 16;

// Every page in either mode, once (Calendar is in both).
function allPages(): ModePage[] {
    const seen = new Set<string>();
    return [...pagesForMode("personal"), ...pagesForMode("business")]
        .filter((page) => page.path && !seen.has(page.id) && seen.add(page.id));
}

export function thumbChoices(): Choice[] {
    return [
        { id: "home", label: "Home (Dashboard, or the Hub in Teams)", icon: <House size={ICON} aria-hidden="true" /> },
        { id: "browser", label: "Open or close the browser (pages in a notebook, the sidebar elsewhere)", icon: <LibraryBig size={ICON} aria-hidden="true" /> },
        { id: "toolbar", label: "Bring back the toolbar", icon: <PanelTop size={ICON} aria-hidden="true" /> },
        { id: "sidebar", label: "Open or close the sidebar", icon: <PanelLeft size={ICON} aria-hidden="true" /> },
        { id: "find", label: "Find on this page", icon: <Search size={ICON} aria-hidden="true" /> },
        // 2026-12-16 (Shaq): Ctrl+K quick find, from the round button too.
        { id: "quick", label: "Find in everything", icon: <SearchCode size={ICON} aria-hidden="true" /> },
        { id: "back", label: "Back", icon: <ArrowLeft size={ICON} aria-hidden="true" /> },
        { id: "theme", label: "Dark or light", icon: <Moon size={ICON} aria-hidden="true" /> },
        { id: "timer", label: "Timer", icon: <Timer size={ICON} aria-hidden="true" /> },
        ...allPages().map((page) => {
            const Icon = page.icon;
            return { id: `page:${page.id}`, label: `Go to ${page.label}`, icon: <Icon size={ICON} aria-hidden="true" /> };
        }),
    ];
}

// ── Typing: get out of the way ───────────────────────────────────────────
function isTypingTarget(el: Element | null): boolean {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
    if (el.tagName !== "INPUT") return false;
    return ["text", "search", "email", "number", "tel", "url", "password", ""].includes((el as HTMLInputElement).type);
}
function useTyping() {
    const [typing, setTyping] = useState(() => isTypingTarget(document.activeElement));
    useEffect(() => {
        const check = () => window.setTimeout(() => setTyping(isTypingTarget(document.activeElement)), 0);
        document.addEventListener("focusin", check);
        document.addEventListener("focusout", check);
        return () => { document.removeEventListener("focusin", check); document.removeEventListener("focusout", check); };
    }, []);
    return typing;
}

// ── Back to the top: whatever is scrolled on this page ───────────────────
function scrollEverythingUp() {
    const smooth = localStorage.getItem(GENERAL_SETTINGS_KEYS.smoothScroll) !== "false";
    const scrolled: Element[] = [];
    if (document.scrollingElement && document.scrollingElement.scrollTop > 0) scrolled.push(document.scrollingElement);
    document.querySelectorAll(".main-content, .main-content *").forEach((el) => {
        if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight + 20) scrolled.push(el);
    });
    scrolled.forEach((el) => el.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" }));
}

// 2026-12-22 (Shaq): at the top of a page the button turns around and
// goes to the bottom instead.
function scrollables(): Element[] {
    const found: Element[] = [];
    const root = document.scrollingElement;
    if (root && root.scrollHeight > root.clientHeight + 20) found.push(root);
    document.querySelectorAll(".main-content, .main-content *").forEach((el) => {
        if (el.scrollHeight <= el.clientHeight + 20) return;
        const overflow = getComputedStyle(el).overflowY;
        if (overflow === "auto" || overflow === "scroll") found.push(el);
    });
    return found;
}

function isAtTop(): boolean {
    return scrollables().every((el) => el.scrollTop <= 4);
}

function scrollEverythingDown() {
    const smooth = localStorage.getItem(GENERAL_SETTINGS_KEYS.smoothScroll) !== "false";
    scrollables().forEach((el) => el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" }));
}

function useAtTop(): boolean {
    const [atTop, setAtTop] = useState(false);
    const location = useLocation();
    useEffect(() => {
        let frame = 0;
        const check = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => setAtTop(isAtTop()));
        };
        check();
        // Pages fill in after they open, so look again shortly after.
        const later = window.setTimeout(check, 800);
        document.addEventListener("scroll", check, true);
        window.addEventListener("resize", check);
        return () => {
            cancelAnimationFrame(frame);
            window.clearTimeout(later);
            document.removeEventListener("scroll", check, true);
            window.removeEventListener("resize", check);
        };
    }, [location.pathname, location.search]);
    return atTop;
}

// ── Find on this page ────────────────────────────────────────────────────
// 2026-12-20 (Shaq): the browser's own find (window.find) didn't light up
// the words or scroll to them. Now it's ours: every match on the page is
// lit up, the one you're on is brighter, and the page scrolls to it.
// Enter / down arrow = next, Shift+Enter / up arrow = previous.
const FIND_ALL = "bed-find";
const FIND_NOW = "bed-find-now";
type HighlightsApi = { set: (name: string, value: unknown) => void; delete: (name: string) => void };
function highlights(): HighlightsApi | null {
    const css = (window as unknown as { CSS?: { highlights?: HighlightsApi } }).CSS;
    const Highlight = (window as unknown as { Highlight?: unknown }).Highlight;
    return css?.highlights && Highlight ? css.highlights : null;
}
function makeHighlight(ranges: Range[]): unknown {
    const Highlight = (window as unknown as { Highlight: new (...r: Range[]) => unknown }).Highlight;
    return new Highlight(...ranges);
}
function clearFound() {
    const api = highlights();
    api?.delete(FIND_ALL);
    api?.delete(FIND_NOW);
}

function findRanges(text: string): Range[] {
    const needle = text.trim().toLowerCase();
    if (!needle) return [];
    const root = document.querySelector(".main-content") ?? document.body;
    const ranges: Range[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
            const parent = node.parentElement;
            if (!parent || parent.closest(".thumb-find, script, style, [aria-hidden='true']")) return NodeFilter.FILTER_REJECT;
            if (!node.nodeValue || !node.nodeValue.toLowerCase().includes(needle)) return NodeFilter.FILTER_SKIP;
            // Skip words nobody can see (folded panels, hidden pages).
            if (parent.getClientRects().length === 0) return NodeFilter.FILTER_SKIP;
            return NodeFilter.FILTER_ACCEPT;
        },
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const value = node.nodeValue!.toLowerCase();
        for (let at = value.indexOf(needle); at !== -1; at = value.indexOf(needle, at + needle.length)) {
            const range = document.createRange();
            range.setStart(node, at);
            range.setEnd(node, at + needle.length);
            ranges.push(range);
        }
    }
    return ranges;
}

function showMatch(range: Range) {
    const el = range.startContainer.parentElement;
    if (!el) return;
    const smooth = localStorage.getItem(GENERAL_SETTINGS_KEYS.smoothScroll) !== "false";
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: smooth ? "smooth" : "auto" });
}

function FindBar({ onClose }: { onClose: () => void }) {
    const [text, setText] = useState("");
    const [ranges, setRanges] = useState<Range[]>([]);
    const [at, setAt] = useState(0);

    // Look again as you type (a beat after the last key).
    useEffect(() => {
        const timer = window.setTimeout(() => {
            const found = findRanges(text);
            setRanges(found);
            setAt(0);
        }, 150);
        return () => window.clearTimeout(timer);
    }, [text]);

    // Light them up and go to the current one.
    useEffect(() => {
        const api = highlights();
        if (!ranges.length) { clearFound(); return; }
        const now = ranges[at] ?? ranges[0];
        if (api) {
            api.set(FIND_ALL, makeHighlight(ranges));
            api.set(FIND_NOW, makeHighlight([now]));
        }
        showMatch(now);
    }, [ranges, at]);

    useEffect(() => () => clearFound(), []);

    const step = (by: number) => {
        if (!ranges.length) {
            // The page may have changed since; look again.
            const found = findRanges(text);
            setRanges(found);
            setAt(0);
            return;
        }
        setAt((current) => (current + by + ranges.length) % ranges.length);
    };
    const close = () => { clearFound(); onClose(); };

    return createPortal(
        <div className="thumb-find" role="search">
            <Search size={15} aria-hidden="true" />
            <input
                autoFocus
                aria-label="Find on this page"
                placeholder="Find on this page"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
                    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
                    if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
                    if (e.key === "Escape") close();
                }}
            />
            {text.trim() && (
                <span className="thumb-find__count" aria-live="polite">
                    {ranges.length ? `${at + 1} of ${ranges.length}` : "Not found"}
                </span>
            )}
            <button type="button" onClick={() => step(-1)} aria-label="Previous match" disabled={!ranges.length}>↑</button>
            <button type="button" onClick={() => step(1)} aria-label="Next match" disabled={!ranges.length}>↓</button>
            <button type="button" onClick={close} aria-label="Close find"><X size={14} aria-hidden="true" /></button>
        </div>,
        document.body,
    );
}

// ── The button ───────────────────────────────────────────────────────────
const SIZE = 48;
const STEP = 44;          // px between the shortcuts
const LONG_PRESS = 450;   // ms
const HOVER_OPEN = 350;   // ms

export default function ThumbButton() {
    const settings = useThumbSettings();
    const navigate = useNavigate();
    const [mode] = useWorkspaceMode();
    const [theme, setTheme] = useTheme();
    const typing = useTyping();
    const panels = usePanelState();
    const atTop = useAtTop();
    const goEnd = () => (isAtTop() ? scrollEverythingDown() : scrollEverythingUp());
    const touchOnly = typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

    // Where it sits (px from the right and bottom), kept on screen.
    const [spot, setSpot] = useState({ right: settings.right, bottom: settings.bottom });
    useEffect(() => setSpot({ right: settings.right, bottom: settings.bottom }), [settings.right, settings.bottom]);
    const [, setViewport] = useState(0);
    useEffect(() => {
        const onResize = () => setViewport((n) => n + 1);
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);
    const right = Math.min(Math.max(4, spot.right), window.innerWidth - SIZE - 4);
    const bottom = Math.min(Math.max(4, spot.bottom), window.innerHeight - SIZE - 4);

    // The ring: closed, open by hover (no dimming) or by press (dimmed).
    const [ring, setRing] = useState<null | "hover" | "press">(null);
    const [finding, setFinding] = useState(false);
    const hoverTimer = useRef<number | undefined>(undefined);
    const closeTimer = useRef<number | undefined>(undefined);
    const press = useRef<{ x: number; y: number; right: number; bottom: number; dragging: boolean; longDone: boolean; timer?: number } | null>(null);

    const keepOpen = () => window.clearTimeout(closeTimer.current);
    const closeSoon = () => {
        window.clearTimeout(hoverTimer.current);
        window.clearTimeout(closeTimer.current);
        closeTimer.current = window.setTimeout(() => setRing((r) => (r === "hover" ? null : r)), 320);
    };
    useEffect(() => () => { window.clearTimeout(hoverTimer.current); window.clearTimeout(closeTimer.current); }, []);
    useEffect(() => {
        if (!ring) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setRing(null); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [ring]);

    const run = useCallback((id: string) => {
        setRing(null);
        if (id === "toolbar") window.dispatchEvent(new Event(SHOW_TOOLBAR_EVENT));
        else if (id === "settings") navigate("/settings/general#thumb-button");
        // 2026-12-20 (Shaq): each one opens what's closed and closes what's open.
        else if (id === "sidebar") window.dispatchEvent(new Event(panels.sidebar ? CLOSE_SIDEBAR_EVENT : OPEN_SIDEBAR_EVENT));
        else if (id === "home") navigate(mode === "business" ? "/business" : "/dashboard");
        else if (id === "browser") window.dispatchEvent(new Event(
            panels.browser !== null
                ? (panels.browser ? CLOSE_PAGE_BROWSER_EVENT : OPEN_PAGE_BROWSER_EVENT)
                : (panels.sidebar ? CLOSE_SIDEBAR_EVENT : OPEN_SIDEBAR_EVENT)));
        else if (id === "find") setFinding(true);
        else if (id === "quick") window.dispatchEvent(new Event(QUICK_FIND_EVENT));
        else if (id === "back") navigate(-1);
        else if (id === "theme") setTheme(theme === "dark" ? "light" : "dark");
        else if (id === "timer") openTimer();
        else if (id.startsWith("page:")) {
            const page = allPages().find((p) => `page:${p.id}` === id);
            if (page?.path) navigate(page.path);
        }
    }, [navigate, setTheme, theme, mode, panels]);

    if (!settings.on) return finding ? <FindBar onClose={() => setFinding(false)} /> : null;

    // 2026-12-16: the shortcuts fan out from the button in a gentle curve,
    // up when it's in the lower half of the screen and down in the upper
    // half, on the side of the screen it's on, so they never cover each
    // other or go off screen (a plain circle did, in the corners).
    const cx = window.innerWidth - right - SIZE / 2;
    const cy = window.innerHeight - bottom - SIZE / 2;
    const goUp = cy > window.innerHeight / 2;
    const onRight = cx > window.innerWidth / 2;
    const choices = thumbChoices();
    const picked = settings.presets.map((id) => {
        const found = choices.find((c) => c.id === id) ?? choices[0];
        if (found.id === "theme") {
            return { ...found, icon: theme === "dark" ? <Sun size={ICON} aria-hidden="true" /> : <Moon size={ICON} aria-hidden="true" />, label: theme === "dark" ? "Light mode" : "Dark mode", small: false };
        }
        // 2026-12-20 (Shaq): say what it will do now.
        if (found.id === "sidebar") return { ...found, label: panels.sidebar ? "Close sidebar" : "Open sidebar", small: false };
        if (found.id === "browser") {
            const label = panels.browser !== null
                ? (panels.browser ? "Close browser" : "Open browser")
                : (panels.sidebar ? "Close sidebar" : "Open sidebar");
            return { ...found, label, small: false };
        }
        if (found.id.startsWith("page:")) {
            return { ...found, label: pagesForMode(mode).find((p) => `page:${p.id}` === found.id)?.label ?? found.label.replace(/^Go to /, ""), small: false };
        }
        return { ...found, small: false };
    });
    // A small gear with them goes to Settings > General to change the three,
    // so the ring itself stays simple.
    picked.push({ id: "settings", label: "Change these", icon: <Settings size={14} aria-hidden="true" />, small: true });
    const shortcuts = picked.map((choice, i) => {
        const middle = cy + (goUp ? -1 : 1) * (SIZE / 2 + 30 + i * STEP);
        const top = Math.min(Math.max(6, middle - 17), window.innerHeight - 40);
        const curve = 8 + i * i * 7; // each one a little further in
        const edge = onRight ? window.innerWidth - (cx + SIZE / 2) + curve : cx - SIZE / 2 + curve;
        return { ...choice, place: onRight ? { right: edge, top } : { left: edge, top } };
    });

    const hidden = typing && touchOnly && !ring;

    return (
        <>
            {ring === "press" && createPortal(
                <div className="thumb-dim" onPointerDown={(e) => { e.preventDefault(); setRing(null); }} aria-hidden="true" />,
                document.body,
            )}
            {ring && createPortal(
                <div className="thumb-ring" role="menu" aria-label="Shortcuts">
                    {shortcuts.map((s, i) => (
                        <button
                            key={`${s.id}-${i}`}
                            type="button"
                            role="menuitem"
                            className={`thumb-ring__item${s.small ? " thumb-ring__item--small" : ""}`}
                            aria-label={s.label}
                            title={s.small ? s.label : undefined}
                            style={{ ...s.place, animationDelay: `${i * 30}ms`, transformOrigin: onRight ? "right center" : "left center" }}
                            onPointerEnter={(e) => { if (e.pointerType === "mouse") keepOpen(); }}
                            onPointerLeave={(e) => { if (e.pointerType === "mouse") closeSoon(); }}
                            onClick={() => run(s.id)}
                        >
                            {s.icon}
                            {!s.small && <span>{s.label}</span>}
                        </button>
                    ))}
                </div>,
                document.body,
            )}
            {finding && <FindBar onClose={() => setFinding(false)} />}
            <button
                type="button"
                className={`thumb-button${atTop ? " thumb-button--down" : ""}${typing ? " thumb-button--typing" : ""}${ring ? " thumb-button--open" : ""}${press.current?.dragging ? " thumb-button--dragging" : ""}`}
                style={{ right, bottom, display: hidden ? "none" : undefined }}
                aria-label={`${atTop ? "To the bottom" : "Back to the top"} (hold, hover or right-click for shortcuts)`}
                aria-haspopup="menu"
                aria-expanded={!!ring}
                onContextMenu={(e) => { e.preventDefault(); setRing("hover"); }}
                onPointerEnter={(e) => {
                    if (e.pointerType !== "mouse") return;
                    keepOpen();
                    window.clearTimeout(hoverTimer.current);
                    hoverTimer.current = window.setTimeout(() => { if (!press.current?.dragging) setRing("hover"); }, HOVER_OPEN);
                }}
                onPointerLeave={(e) => { if (e.pointerType === "mouse") closeSoon(); }}
                onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    press.current = { x: e.clientX, y: e.clientY, right, bottom, dragging: false, longDone: false };
                    if (e.pointerType !== "mouse") {
                        press.current.timer = window.setTimeout(() => {
                            if (press.current && !press.current.dragging) {
                                press.current.longDone = true;
                                navigator.vibrate?.(10);
                                setRing("press");
                            }
                        }, LONG_PRESS);
                    }
                }}
                onPointerMove={(e) => {
                    const p = press.current;
                    if (!p) return;
                    const dx = e.clientX - p.x, dy = e.clientY - p.y;
                    if (!p.dragging && Math.hypot(dx, dy) > (e.pointerType === "mouse" ? 5 : 9) && !p.longDone) {
                        p.dragging = true;
                        window.clearTimeout(p.timer);
                        window.clearTimeout(hoverTimer.current);
                        setRing(null);
                    }
                    if (p.dragging) setSpot({ right: p.right - dx, bottom: p.bottom - dy });
                }}
                onPointerUp={() => {
                    const p = press.current;
                    press.current = null;
                    if (!p) return;
                    window.clearTimeout(p.timer);
                    if (p.dragging) {
                        saveThumb({ ...loadThumb(), right, bottom });
                        return;
                    }
                    if (p.longDone) return; // the ring is open; pick from it
                    setRing(null);
                    goEnd();
                }}
                onPointerCancel={() => { if (press.current) window.clearTimeout(press.current.timer); press.current = null; }}
                onKeyDown={(e) => {
                    // Keyboard: Enter goes to the top, the menu key or Shift+F10 opens the ring.
                    if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); setRing("hover"); }
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goEnd(); }
                }}
            >
                <ArrowUp size={20} aria-hidden="true" className="thumb-button__arrow" />
            </button>
        </>
    );
}

// ── Settings > General ───────────────────────────────────────────────────
export function ThumbButtonSettings() {
    const settings = useThumbSettings();
    const choices = thumbChoices();
    const set = (patch: Partial<ThumbSettings>) => saveThumb({ ...settings, ...patch });
    return (
        <div id="thumb-button" className="glass-panel thumb-settings" style={{ padding: "20px", marginTop: "20px", maxWidth: "500px" }}>
            <h2>Back to the top button</h2>
            <hr />
            <label className="thumb-settings__row">
                <input type="checkbox" checked={settings.on} onChange={(e) => set({ on: e.target.checked })} />
                Show the back to the top button
            </label>
            <p className="thumb-settings__help">
                Click it to go back to the top. Hover or right-click it on a computer, or hold it on a phone,
                for three shortcuts. Drag it to move it.
            </p>
            {(["First", "Second", "Third"] as const).map((name, i) => (
                <label key={name} className="thumb-settings__pick">
                    {name} shortcut
                    <select
                        value={settings.presets[i]}
                        onChange={(e) => {
                            const presets = [...settings.presets] as ThumbSettings["presets"];
                            presets[i] = e.target.value;
                            set({ presets });
                        }}
                    >
                        {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                </label>
            ))}
            <button type="button" onClick={() => set({ right: DEFAULTS.right, bottom: DEFAULTS.bottom })}>
                Put it back in the corner
            </button>
        </div>
    );
}

// ======================================================
// wakeAt.ts                    (added 2026-12-29 (Shaq))
// ------------------------------------------------------
// Calls you back at a set time, even while the app's tab
// isn't the one you're looking at.
//
// Browsers slow down timers in background tabs. After a
// few minutes Chrome only runs a page's chained timers
// about once a minute, so a timer or reminder could ring
// up to a minute late. Timers inside a Web Worker aren't
// slowed that way, so the wait happens in a tiny worker
// that sends a message back when the time comes. Nothing
// runs in between: it is one sleeping timer, not a loop,
// so it doesn't keep the computer busy.
//
// Falls back to a plain setTimeout where workers aren't
// available.
// ======================================================

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, () => void>();

function getWorker(): Worker | null
{
    if (worker || typeof Worker === "undefined") return worker;
    try
    {
        const code = "const t={};onmessage=(e)=>{const d=e.data;if(d.cancel){clearTimeout(t[d.id]);delete t[d.id];return;}t[d.id]=setTimeout(()=>{delete t[d.id];postMessage(d.id)},d.ms)}";
        worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
        worker.onmessage = (e: MessageEvent<number>) => {
            const done = waiting.get(e.data);
            waiting.delete(e.data);
            done?.();
        };
    }
    catch { worker = null; }
    return worker;
}

// Runs `callback` at time `at` (ms since 1970). Returns a cancel function.
export function wakeAt(at: number, callback: () => void): () => void
{
    const ms = Math.max(0, at - Date.now());
    const w = getWorker();
    if (!w)
    {
        const t = window.setTimeout(callback, ms);
        return () => window.clearTimeout(t);
    }
    const id = nextId++;
    waiting.set(id, callback);
    w.postMessage({ id, ms });
    return () => { waiting.delete(id); w.postMessage({ id, cancel: true }); };
}

// The same, `ms` from now (handy where the clock is read elsewhere).
export function wakeIn(ms: number, callback: () => void): () => void
{
    return wakeAt(Date.now() + ms, callback);
}

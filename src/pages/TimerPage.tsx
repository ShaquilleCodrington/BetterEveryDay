// ======================================================
// TimerPage.tsx
// ------------------------------------------------------
// The timer in its own tab (2026-12-24: next to your other tabs,
// not a pop-up window).
// Owns timer state and connects the display and controls.
//
// Also broadcasts countdown progress so the background
// (starfield.js) can grow the black hole effect as the
// timer approaches zero. Progress is published two ways:
//   - a same-window CustomEvent ("timer-progress"), since
//     localStorage "storage" events don't fire in the tab
//     that wrote them
//   - localStorage keys, so the effect also syncs if the
//     timer is opened in its own Electron window
// ======================================================
import { useState, useEffect, useCallback } from "react";
import TimerControls from "../Components/Timer/TimerControls";
// 2026-12-24 (Shaq): the time lives in one shared clock (timerClock.ts),
// so this tab and the floating timer on your page show the same
// countdown, and a tab the browser puts to sleep doesn't lose time.
import { pauseClock, resetClock, setDuration, setMode, shownSeconds, startClock, stopAlarm, useTimerClock } from "../Components/Timer/timerClock";
import { useTimerFinish } from "../Components/Timer/timerFinish";

function broadcastTimerProgress(running: boolean, progress: number) {
    localStorage.setItem("timer-running", String(running));
    localStorage.setItem("timer-progress-value", String(progress));
    window.dispatchEvent(
        new CustomEvent("timer-progress", { detail: { running, progress } })
    );
}

// ── Timer background hook ─────────────────────────────────────────────────
function useTimerBg() {
    const [timerBg, setTimerBgState] = useState(() => localStorage.getItem("timer-background") ?? "starfield");
    const set = useCallback((v: string) => {
        setTimerBgState(v);
        localStorage.setItem("timer-background", v);
        window.dispatchEvent(new CustomEvent("timer-background-update"));
    }, []);
    return [timerBg, set] as const;
}

// ── Timer black hole hooks ────────────────────────────────────────────────
function useTimerBlackHoleSetting(key: string, defaultValue: string) {
    const [value, setValue] = useState(() => localStorage.getItem(key) ?? defaultValue);
    const set = useCallback((v: string) => {
        setValue(v);
        localStorage.setItem(key, v);
        window.dispatchEvent(new CustomEvent("timer-blackhole-update"));
    }, [key]);
    return [value, set] as const;
}

export default function TimerPage() {
    const { clock, left: remainingSeconds, running: isRunning } = useTimerClock();
    // 2026-12-29 (Shaq): the stopwatch's run length (an open one counts to 99:59:59).
    const originalDuration = clock.mode === "stopwatch" && clock.duration === 0 ? 0 : clock.duration;
    const stopwatch = clock.mode === "stopwatch";

    // Brief "just finished" visual state -- drives a few seconds of
    // flash/glow, then settles back down on its own (.timer-complete).
    const [justCompleted, setJustCompleted] = useState(false);
    useTimerFinish(setJustCompleted);

    // Timer background & effects settings
    const [timerBg, setTimerBg] = useTimerBg();
    const [timerBlackHole, setTimerBlackHole] = useTimerBlackHoleSetting("timer-blackhole", "true");
    const [timerBlackHoleParticles, setTimerBlackHoleParticles] = useTimerBlackHoleSetting("timer-blackhole-particles", "true");

    // Broadcast progress whenever running state or remaining time changes
    useEffect(() => {
        const progress = originalDuration > 0
            ? 1 - remainingSeconds / originalDuration
            : 0;
        broadcastTimerProgress(isRunning, progress);
    }, [isRunning, remainingSeconds, originalDuration]);

    // Reset broadcast when window closes
    useEffect(() => {
        return () => broadcastTimerProgress(false, 0);
    }, []);

    function handleTimeChange(newTotalSeconds: number) { setJustCompleted(false); setDuration(newTotalSeconds); }
    function handleStart() { setJustCompleted(false); startClock(); }
    function handlePause() { pauseClock(); }
    function handleReset() { setJustCompleted(false); resetClock(); }

    const bgOptions = [
        { value: "starfield", label: "Starfield" },
        { value: "city",      label: "City" },
        { value: "gradient",  label: "Gradient" },
    ];

    return (
        <div className={`timer-page${justCompleted ? " timer-complete" : ""}`}>
            {/* ── Settings top bar ── */}
            <div className="timer-settings-bar">
                {/* 2026-12-29 (Shaq): timer or stopwatch, same as the floating timer. */}
                <div className="timer-settings-group">
                    <div className="timer-settings-pills">
                        <button className={`timer-pill${!stopwatch ? " timer-pill--active" : ""}`} onClick={() => setMode("timer")}>Timer</button>
                        <button className={`timer-pill${stopwatch ? " timer-pill--active" : ""}`} onClick={() => setMode("stopwatch")}>Stopwatch</button>
                    </div>
                </div>
                <div className="timer-settings-sep" />
                {/* Background selector */}
                <div className="timer-settings-group">
                    <span className="timer-settings-label">Bg</span>
                    <div className="timer-settings-pills">
                        {bgOptions.map(opt => (
                            <button
                                key={opt.value}
                                className={`timer-pill${timerBg === opt.value ? " timer-pill--active" : ""}`}
                                onClick={() => setTimerBg(opt.value)}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

               {/* Black hole + particles — only relevant for starfield */}
                {timerBg === "starfield" && (
                    <>
                        <div className="timer-settings-sep" />

                        <div className="timer-settings-group">
                            <span className="timer-settings-label">Black Hole</span>
                            <button
                                className={`timer-pill${timerBlackHole === "true" ? " timer-pill--active" : ""}`}
                                onClick={() => setTimerBlackHole(timerBlackHole === "true" ? "false" : "true")}
                            >
                                {timerBlackHole === "true" ? "On" : "Off"}
                            </button>
                        </div>

                        {timerBlackHole === "true" && (
                            <>
                                <div className="timer-settings-sep" />
                                <div className="timer-settings-group">
                                    <span className="timer-settings-label">Particles</span>
                                    <button
                                        className={`timer-pill${timerBlackHoleParticles === "true" ? " timer-pill--active" : ""}`}
                                        onClick={() => setTimerBlackHoleParticles(timerBlackHoleParticles === "true" ? "false" : "true")}
                                    >
                                        {timerBlackHoleParticles === "true" ? "On" : "Off"}
                                    </button>
                                </div>
                            </>
                        )}
                    </>
                )}

                {/* Window controls — outside the starfield conditional,
                    so these always render regardless of background */}
                {window.electron && <div className="timer-settings-group timer-window-controls">
                    <button
                        className="timer-pill"
                        onClick={() => window.electron?.minimizeWindow()}
                    >
                        _
                    </button>
                    <button
                        className="timer-pill"
                        onClick={() => window.electron?.maximizeWindow()}
                    >
                        ▢
                    </button>
                </div>}
            </div>

            <TimerControls
                totalSeconds={shownSeconds(clock, remainingSeconds)}
                caption={stopwatch ? (clock.started ? "Stopwatch" : "Stopwatch · ring at (optional)") : undefined}
                locked={stopwatch && clock.started}
                ringing={clock.ringing}
                onStopAlarm={stopAlarm}
                isRunning={isRunning}
                onTimeChange={handleTimeChange}
                onStart={handleStart}
                onPause={handlePause}
                onReset={handleReset}
            />
        </div>
    );
}

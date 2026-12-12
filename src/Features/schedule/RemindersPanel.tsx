// ======================================================
// RemindersPanel.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq): Settings > Notifications panels for reminders: the
// browser alert, the default reminder sound, the clock they go off by,
// and the Google Calendar connection. Each panel folds away under its
// divider (CollapsibleSection).
// ======================================================

import { useEffect, useState } from "react";
import { PRESET_LIST, PRESETS, type NotificationSoundPreset } from "../../Data/soundPresets";
import { REMINDER_SOUND_KEY, getReminderPreset, playReminderSound } from "../../Data/notificationSound";
import { clockOffsetMs, syncTrueTime } from "../../Data/trueTime";
import CollapsibleSection from "../../Components/CollapsibleSection";
import {
    connectGoogleCalendar,
    disconnectGoogleCalendar,
    preloadGoogle,
    useGoogleCalendar,
} from "../../Services/google/googleCalendar";

export default function RemindersPanel() {
    const google = useGoogleCalendar();
    const [preset, setPreset] = useState<NotificationSoundPreset>(getReminderPreset);
    const [permission, setPermission] = useState<string>(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    const [error, setError] = useState("");

    useEffect(() => preloadGoogle(), []);

    // How far this computer's clock is off the real time.
    const [offset, setOffset] = useState<number | null>(null);
    useEffect(() => { void syncTrueTime().then(() => setOffset(clockOffsetMs())); }, []);

    function choose(p: NotificationSoundPreset) {
        setPreset(p);
        localStorage.setItem(REMINDER_SOUND_KEY, p);
        playReminderSound();
    }

    async function askPermission() {
        if (typeof Notification === "undefined") return;
        setPermission(await Notification.requestPermission());
    }

    function connect() {
        setError("");
        connectGoogleCalendar().catch((e: Error) => setError(e.message));
    }

    return (
        <>
            <CollapsibleSection label="Reminders" storageKey="settings.reminders">
            <div className="glass-panel reminders-panel">
                <h2>Reminders</h2>
                <hr />
                <p className="reminders-note">
                    Reminders ring here like an alarm while BetterEveryDay is open: the words, the time and their sound, until you press Stop. Anything that went off while it was closed shows up the next time you open it. Make them from a task or on the Calendar.
                </p>
                <div className="reminders-row">
                    <span>Browser alerts</span>
                    {permission === "granted" && <span className="reminders-ok">On</span>}
                    {permission === "default" && <button onClick={askPermission}>Allow alerts</button>}
                    {permission === "denied" && <span className="reminders-warn">Blocked in your browser settings</span>}
                    {permission === "unsupported" && <span className="reminders-warn">Not supported in this browser</span>}
                </div>
                <div className="reminders-row">
                    <span>Reminder sound</span>
                    <select aria-label="Reminder sound" value={preset} onChange={(e) => choose(e.target.value as NotificationSoundPreset)}>
                        {PRESET_LIST.map((p) => <option key={p} value={p}>{PRESETS[p].label}</option>)}
                    </select>
                    <button onClick={() => playReminderSound()}>Play</button>
                </div>
                <div className="reminders-row">
                    <span>Clock</span>
                    {offset === null && <span>Checking…</span>}
                    {offset !== null && Math.abs(offset) < 2000 && <span className="reminders-ok">Your clock is right</span>}
                    {offset !== null && Math.abs(offset) >= 2000 && (
                        <span className="reminders-warn">
                            Your computer is {Math.round(Math.abs(offset) / 1000)} s {offset > 0 ? "behind" : "ahead"}. Reminders use the real time.
                        </span>
                    )}
                </div>
            </div>
            </CollapsibleSection>

            <CollapsibleSection label="Google Calendar" storageKey="settings.googleCalendar">
            <div className="glass-panel reminders-panel">
                <h2>Google Calendar</h2>
                <hr />
                <p className="reminders-note">
                    Reminders with "Also add to Google Calendar" go on your main Google Calendar at the same times, so Google alerts you even when BetterEveryDay is closed. BetterEveryDay only changes the events it adds.
                </p>
                {google.status === "unavailable" && (
                    <p className="reminders-warn">
                        Google Calendar isn't switched on in this copy of the app. It needs the Google client ID (VITE_GOOGLE_CLIENT_ID) when the app is built.
                    </p>
                )}
                {google.status === "disconnected" && <button className="btn-primary" onClick={connect}>Connect Google Calendar</button>}
                {google.status === "connected" && (
                    <div className="reminders-row">
                        <span className="reminders-ok">Connected{google.tokenOk ? "" : " (sync again to send new changes)"}</span>
                        {!google.tokenOk && <button onClick={connect}>Sync now</button>}
                        <button onClick={disconnectGoogleCalendar}>Disconnect</button>
                    </div>
                )}
                {error && <p className="reminders-warn">{error}</p>}
            </div>
            </CollapsibleSection>
        </>
    );
}

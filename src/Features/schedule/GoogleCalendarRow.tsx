// ======================================================
// GoogleCalendarRow.tsx
// ------------------------------------------------------
// 2026-12-12 (Shaq, round 8): the Google Calendar line inside the
// reminder popup. Shaq: "I got no alert to set it up." So the popup asks
// right here instead of sending people to Settings:
//   not connected  -> "Connect Google Calendar" button (opens Google's
//                     window; the click counts as the user gesture
//                     Google needs). Once connected, the box is ticked.
//   connected      -> "Also put it on my Google Calendar" checkbox.
//   connected, the hour-long Google pass ran out -> same checkbox plus
//                     "Sync now" (one click, no new consent screen).
//   unavailable    -> this copy of the app was built without
//                     VITE_GOOGLE_CLIENT_ID: the row is hidden, so
//                     nobody sees a switch that can't work.
// ======================================================

import { useEffect, useState } from "react";
import { connectGoogleCalendar, preloadGoogle, useGoogleCalendar } from "../../Services/google/googleCalendar";

type Props = {
    checked: boolean;
    onChange: (checked: boolean) => void;
};

export default function GoogleCalendarRow({ checked, onChange }: Props) {
    const google = useGoogleCalendar();
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    // Load Google's script while the popup is open, so the button opens
    // Google's window at once (browsers block windows opened after a wait).
    useEffect(() => { preloadGoogle(); }, []);

    if (google.status === "unavailable") return null;

    function connect() {
        setError("");
        setBusy(true);
        connectGoogleCalendar()
            .then(() => onChange(true))
            .catch((e: Error) => setError(e.message))
            .finally(() => setBusy(false));
    }

    if (google.status === "disconnected") {
        return (
            <div className="schedule-google is-off">
                <div className="schedule-google__text">
                    <strong>Put it on your Google Calendar too?</strong>
                    <span>Google will alert you even when BetterEveryDay is closed.</span>
                </div>
                <button type="button" className="btn-primary" onClick={connect} disabled={busy}>
                    {busy ? "Waiting for Google…" : "Connect Google Calendar"}
                </button>
                {error && <span className="schedule-google__error">{error}</span>}
            </div>
        );
    }

    return (
        <div className="schedule-google">
            <label className="schedule-check">
                <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
                Also put it on my Google Calendar
            </label>
            {!google.tokenOk && checked && (
                <button type="button" onClick={connect} disabled={busy}>
                    {busy ? "Waiting for Google…" : "Sync now"}
                </button>
            )}
            {error && <span className="schedule-google__error">{error}</span>}
        </div>
    );
}

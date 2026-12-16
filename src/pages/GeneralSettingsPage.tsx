// ======================================================
// GeneralSettingsPage.tsx
// ------------------------------------------------------
// Settings > General.
// Two panels: "Confirm before deleting", which guards
// deleting a notebook, page, block, or task from within
// the Notebook/Journey editors and the task list pages,
// and "Motion", which controls whether navigation and
// UI transitions (Help page quick-nav, accordions,
// dropdowns) animate or snap instantly. Follows the same
// page layout / local-hook conventions as
// AppearancePage.tsx / NotificationsPage.tsx.
// ======================================================
import { useState, useCallback, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { GENERAL_SETTINGS_KEYS, GENERAL_SETTINGS_DEFAULTS, TOOLBAR_SETTING_EVENT } from "../Data/generalSettings";
import { SMOOTH_SCROLL_CHANGE_EVENT } from "../Data/useSmoothScroll";
import { auth } from "../Services/firebase/config";
import { ThumbButtonSettings } from "../Components/ThumbButton";
import { deleteMyAccount, NeedsFreshSignIn } from "../Services/firebase/deleteAccount";

// ── Local setting hook (mirrors AppearancePage's / NotificationsPage's pattern) ─
function useLocalSetting(key: string, defaultValue: string) {
    const [value, setValue] = useState(() => localStorage.getItem(key) ?? defaultValue);
    const set = useCallback((v: string) => {
        setValue(v);
        localStorage.setItem(key, v);
    }, [key]);
    return [value, set] as const;
}

// ── Reusable toggle row (same look as AppearancePage's / NotificationsPage's ToggleRow) ─
function ToggleRow({ label, description, checked, onChange }: {
    label: string;
    description: string;
    checked: boolean;
    onChange: (v: boolean) => void;
}) {
    return (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
                <p style={{ margin: 0, color: "var(--text-base)", fontSize: "13px" }}>{label}</p>
                <p style={{ margin: "2px 0 0", fontSize: "11px", color: "var(--text-faint)" }}>{description}</p>
            </div>
            <label style={{ cursor: "pointer", flexShrink: 0 }}>
                <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ display: "none" }} />
                <span style={{
                    display: "inline-flex", alignItems: "center",
                    width: "44px", height: "24px", borderRadius: "12px",
                    background: checked ? "rgba(120,160,255,0.7)" : "rgba(255,255,255,0.12)",
                    transition: "background 0.2s", position: "relative",
                }}>
                    <span style={{
                        position: "absolute", width: "20px", height: "20px", borderRadius: "50%",
                        background: "#fff", transition: "transform 0.2s",
                        transform: checked ? "translateX(20px)" : "translateX(2px)",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
                    }} />
                </span>
            </label>
        </div>
    );
}

export default function GeneralSettingsPage() {
    const navigate = useNavigate();
    // 2026-12-16 (Shaq): the thumb button's gear opens this page at its panel.
    const { hash } = useLocation();
    useEffect(() => {
        if (hash) window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }), 50);
    }, [hash]);

    const [confirmBeforeDelete, setConfirmBeforeDelete] = useLocalSetting(
        GENERAL_SETTINGS_KEYS.confirmBeforeDelete,
        GENERAL_SETTINGS_DEFAULTS.confirmBeforeDelete
    );

    const [smoothScroll, setSmoothScrollRaw] = useLocalSetting(
        GENERAL_SETTINGS_KEYS.smoothScroll,
        GENERAL_SETTINGS_DEFAULTS.smoothScroll
    );

    // Wrap the setter so other mounted pages (e.g. Help's quick-nav, any
    // open accordion) pick up the change immediately instead of only on
    // next visit/reload.
    // 2026-12-16 (Shaq, round 17): the toolbar stays unless you turn this on.
    const [hideToolbar, setHideToolbarRaw] = useLocalSetting(
        GENERAL_SETTINGS_KEYS.hideToolbarOnScroll,
        GENERAL_SETTINGS_DEFAULTS.hideToolbarOnScroll
    );
    function setHideToolbar(v: string) {
        setHideToolbarRaw(v);
        window.dispatchEvent(new Event(TOOLBAR_SETTING_EVENT));
    }

    function setSmoothScroll(v: string) {
        setSmoothScrollRaw(v);
        window.dispatchEvent(new CustomEvent(SMOOTH_SCROLL_CHANGE_EVENT));
    }

    return (
        <div>
            {/* Back button */}
            <button
                onClick={() => navigate("/settings")}
                style={{
                    background: "transparent", border: "none",
                    color: "var(--text-faint)", fontSize: "13px",
                    cursor: "pointer", padding: "0 0 18px 0",
                    display: "flex", alignItems: "center", gap: "6px", boxShadow: "none",
                }}
            >
                ‹ Back to Settings
            </button>

            <h1>General</h1>

            {/* ── Deletion panel ───────────────────────────────────────── */}
            <div className="glass-panel" style={{ padding: "20px", marginTop: "20px", maxWidth: "500px" }}>
                <h2>Deletion</h2>
                <hr />
                <ToggleRow
                    label="Confirm before deleting"
                    description="Ask for confirmation before deleting a notebook, page, block, or task"
                    checked={confirmBeforeDelete === "true"}
                    onChange={v => setConfirmBeforeDelete(String(v))}
                />
            </div>

            {/* 2026-12-12 (Shaq, round 9): Delete my account (both app stores require it). */}
            <DeleteAccountPanel />

            {/* 2026-12-16 (Shaq): the thumb button's shortcuts. */}
            <ThumbButtonSettings />

            {/* ── Motion panel ─────────────────────────────────────────── */}
            <div className="glass-panel" style={{ padding: "20px", marginTop: "20px", maxWidth: "500px" }}>
                <h2>Motion</h2>
                <hr />
                <ToggleRow
                    label="Smooth scrolling"
                    description="Animate scrolling to a section (like the Help page's quick-nav) and the opening of accordions and dropdowns, instead of having them snap into place instantly"
                    checked={smoothScroll === "true"}
                    onChange={v => setSmoothScroll(String(v))}
                />
                <ToggleRow
                    label="Hide the toolbar while scrolling"
                    description="Slide the toolbar away as you scroll down a page, and bring it back when you scroll up or point at the top edge. Off keeps the toolbar on show all the time"
                    checked={hideToolbar === "true"}
                    onChange={v => setHideToolbar(String(v))}
                />
            </div>
        </div>
    );
}

// ── Delete my account (2026-12-12, Shaq, round 9) ────────────────────────
function DeleteAccountPanel() {
    const user = auth.currentUser;
    const [asking, setAsking] = useState(false);
    const [typed, setTyped] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    if (!user) return null;
    return (
        <div className="glass-panel business-danger" style={{ padding: "20px", marginTop: "20px", maxWidth: "500px" }}>
            <h2>Delete my account</h2>
            <hr />
            {!asking ? (
                <>
                    <p style={{ color: "var(--text-faint)", fontSize: "13px" }}>
                        Removes your account and everything synced with it: notes, tasks, journeys, reminders,
                        your @username and anything you published to Community. Businesses you own are deleted
                        for their members. This can't be undone.
                    </p>
                    <button className="business-danger__btn" onClick={() => setAsking(true)}>Delete my account…</button>
                </>
            ) : (
                <div className="business-danger__ask" role="alertdialog" aria-label="Are you sure?">
                    <strong>Are you sure?</strong>
                    <p>Your account and all of its data will be removed for good. Type DELETE to confirm.</p>
                    <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type DELETE to confirm" />
                    {error && <p style={{ color: "#e0707a", margin: 0 }}>{error}</p>}
                    <div className="space-grow__buttons">
                        <button
                            className="business-danger__btn"
                            disabled={typed.trim() !== "DELETE" || busy}
                            onClick={() => {
                                setBusy(true);
                                setError("");
                                deleteMyAccount()
                                    .then(() => { window.location.hash = "#/"; window.location.reload(); })
                                    .catch((e: Error) => setError(e instanceof NeedsFreshSignIn ? e.message : `That didn't go through: ${e.message}`))
                                    .finally(() => setBusy(false));
                            }}
                        >
                            {busy ? "Deleting…" : "Delete my account"}
                        </button>
                        <button onClick={() => { setAsking(false); setTyped(""); setError(""); }}>Cancel</button>
                    </div>
                </div>
            )}
        </div>
    );
}

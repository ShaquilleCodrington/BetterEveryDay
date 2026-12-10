import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getProfile } from "../Data/profileStorage";
import ContextHelpButton from "./ContextHelpButton";
import Tooltip from "./Tooltip";
// 2026-12-04: the timer opens on the web too (not only in Electron).
import { openTimer } from "./Timer/openTimer";
import { sync } from "../Services/Snapshot/syncManager";
import type { User } from "firebase/auth";
import { Moon, PanelLeft, Sun } from "lucide-react";
import { homeForMode, useTheme, useWorkspaceMode } from "../Data/workspaceMode";

// ── Default person icon shown when no profile photo has been set ─────────
function DefaultAvatarIcon() {
  return (
    <svg width="60%" height="60%" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="4" stroke="rgba(200,220,255,0.6)" strokeWidth="1.6" />
      <path
        d="M4 20c0-3.6 3.6-6 8-6s8 2.4 8 6"
        stroke="rgba(200,220,255,0.6)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

// ── Profile button: circular avatar (photo or default icon), links to /profile ─
function ProfileButton() {
  const [photo, setPhoto] = useState("");

  useEffect(() => {
    let cancelled = false;

    function refresh() {
      getProfile().then((profile) => {
        if (!cancelled) setPhoto(profile.photo);
      });
    }

    refresh();
    window.addEventListener("profile-update", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("profile-update", refresh);
    };
  }, []);

  return (
    <Tooltip text="Profile">
      <Link to="/profile" aria-label="Profile">
        <button
          className="toolbar-profile-btn"
          style={{
            width: "34px",
            height: "34px",
            borderRadius: "50%",
            padding: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {photo ? (
            <img
              src={photo}
              alt="Profile"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <DefaultAvatarIcon />
          )}
        </button>
      </Link>
    </Tooltip>
  );
}
// CHANGED: reverted — Toolbar no longer needs collapsed/onToggleSidebar props
export default function Toolbar({
     currentUser, onLogin, onLogout, onToggleSidebar, sidebarState,
    }: {
   currentUser: User | null;
   onLogin: () => void;
   onLogout: () => Promise<void>;
   onToggleSidebar: () => void;
   // 2026-12-04: for the toggle's tooltip (same wording as the sidebar's).
   sidebarState: "closed" | "collapsed" | "open";
      })
    {

  const navigate = useNavigate();
  // 2026-12-08: the Dashboard button goes to this mode's home.
  const [mode] = useWorkspaceMode();
  // 2026-12-08: light or dark, in either mode.
  const [theme, setTheme] = useTheme();
  
  // Run Continuity synchronization and reconciliation.
async function handleSync() {
  if (!currentUser) {
    return;
  }

  try {
    const resolvedSnapshot = await sync(currentUser.uid);

    if (!resolvedSnapshot) {
      return;
    }

    window.dispatchEvent(
      new Event("continuity-sync-complete")
    );
  }
  catch (error) {
    console.error(
      "Continuity sync failed:",
      error
    );
  }
}

   async function handleLogout() {
    await onLogout();
  }

  return (
    <div className="toolbar">

          {/* Sidebar toggle */}
      {/* 2026-12-04: says what the next click does, like the sidebar's own
          button (words -> icons -> hidden -> words). Was "Toggle sidebar". */}
      <Tooltip text={
        sidebarState === "open" ? "Show icons only"
          : sidebarState === "collapsed" ? "Hide sidebar"
          : "Show sidebar"
      }>
        <button
          className="toolbar-icon-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
        >
          <PanelLeft size={18} />
        </button>
      </Tooltip>

   
      {/* Profile button */}
      <ProfileButton />

      {/* back button */}
      <Tooltip text="Go back to the previous page">
        <button onClick={() => navigate(-1)}>Back</button>
      </Tooltip>

      {/* Dashboard Button */}
      <Tooltip text="Jump to your dashboard">
        {/* 2026-12-08: our Dashboard (Business Hub in Business mode).
            It was "/", the website, which left the app. */}
        <Link to={homeForMode(mode)}>
          <button>Dashboard</button>
        </Link>
      </Tooltip>

      {/* 2026-12-08: light / dark switch. */}
      <Tooltip text={theme === "dark" ? "Switch to light" : "Switch to dark"}>
        <button
          className="toolbar-icon-btn theme-toggle"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="Switch light or dark"
        >
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </Tooltip>

      {/* Timer button — now sits next to Dashboard */}
      <Tooltip text="Open the floating countdown timer">
        {/* 2026-12-04: was window.electron.openTimer(), which only
            exists in the desktop app; on the web the button did nothing. */}
        <button onClick={openTimer}>
          Timer
        </button>
      </Tooltip>

       {/* Logout remains persistent beside the Help control. */}
     
      <div
  style={{
    marginLeft: "auto",
    display: "flex",
    alignItems: "center",
    gap: "8px",
  }}
>
  {currentUser && (
    <Tooltip text="Synchronize your data across devices">
  <button type="button" onClick={handleSync}>
    Sync
  </button>
</Tooltip>
  )}

  {currentUser ? (
    <button type="button" onClick={handleLogout}>
      Logout
    </button>
  ) : (
    <button type="button" onClick={onLogin}>
      Login
    </button>
  )}
</div>

      {/* Help stays pinned to the right edge on its own */}
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "8px" }}>
        <ContextHelpButton />
      </div>
    </div>

  );
}
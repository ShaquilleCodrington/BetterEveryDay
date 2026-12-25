import { makeScrollUpTimer } from "../Data/scrollReveal";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getProfile } from "../Data/profileStorage";
import ContextHelpButton from "./ContextHelpButton";
import Tooltip from "./Tooltip";
// 2026-12-04: the timer opens on the web too (not only in Electron).
import { openTimer } from "./Timer/openTimer";
// 2026-12-24 (Shaq): the button shows the time left while it counts down.
import { TimerButtonLabel } from "./Timer/FloatingTimer";
import { SHOW_TOOLBAR_EVENT } from "./ThumbButton";
import { getHideToolbarOnScroll, TOOLBAR_SETTING_EVENT } from "../Data/generalSettings";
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
// 2026-12-10 (Shaq): the toolbar gets out of the way while you read.
// Scrolling down a page slides it up; scrolling up, reaching the top, or
// moving the pointer to the top edge of the window brings it back. There is
// no way to close it for good. Same feel as the page tabs.
// 2026-12-16 (Shaq, round 17): only when Settings > General > "Hide the
// toolbar while scrolling" is on. By default it stays on show.
function useToolbarHidden(): boolean {
  const location = useLocation();
  const [hidden, setHidden] = useState(false);
  const hiddenRef = useRef(false);
  hiddenRef.current = hidden;

  useEffect(() => {
    const last = new WeakMap<EventTarget, number>();
    let lockedUntil = 0;
    let travel = 0;
    // 2026-12-14 (Shaq): back only after about 2 seconds of scrolling up.
    const upTimer = makeScrollUpTimer();
    const set = (next: boolean) => {
      if (hiddenRef.current === next) return;
      // The page moves when the toolbar slides; ignore the scroll that causes.
      lockedUntil = performance.now() + 350;
      travel = 0;
      upTimer.reset();
      setHidden(next);
    };
    const onScroll = (event: Event) => {
      // 2026-12-16 (Shaq, round 17): stays on show unless Settings says hide.
      if (!getHideToolbarOnScroll()) return;
      const target = event.target;
      const element = target instanceof Document ? target.scrollingElement : target instanceof Element ? target : null;
      if (!element || element.closest(".toolbar, .sidebar, .focus-tabs")) return;
      const top = element.scrollTop;
      const before = last.get(element) ?? 0;
      last.set(element, top);
      if (performance.now() < lockedUntil) return;
      // Smooth scrolling arrives in small steps: add them up per direction.
      const step = top - before;
      if (step === 0) return; // sideways scrolling doesn't count
      travel = Math.sign(step) === Math.sign(travel) ? travel + step : step;
      const heldUp = upTimer.step(step);
      if (top <= 4) set(false);
      else if (travel > 24 && top > 48) set(true);
      // 2026-12-12 (Shaq, round 9): only a long, steady scroll up brings it
      // back, not every small flick. 2026-12-14: measured in time (scrollReveal.ts).
      else if (heldUp) set(false);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (hiddenRef.current && event.clientY <= 12) set(false);
    };
    // 2026-12-16 (Shaq): the thumb button's "Bring back the toolbar".
    const onShow = () => set(false);
    window.addEventListener(SHOW_TOOLBAR_EVENT, onShow);
    window.addEventListener(TOOLBAR_SETTING_EVENT, onShow);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("pointermove", onPointerMove);
    return () => {
      window.removeEventListener(SHOW_TOOLBAR_EVENT, onShow);
      window.removeEventListener(TOOLBAR_SETTING_EVENT, onShow);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  // A new page starts with the toolbar on show.
  useEffect(() => setHidden(false), [location.pathname]);
  // 2026-12-12 (round 9): the page tabs move up into its place while it's away.
  useEffect(() => {
    document.documentElement.dataset.toolbarHidden = String(hidden);
  }, [hidden]);
  return hidden;
}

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

  const toolbarHidden = useToolbarHidden();

   async function handleLogout() {
    await onLogout();
  }

  return (
    <div className={`toolbar${toolbarHidden ? " toolbar--hidden" : ""}`}>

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
      <Tooltip text="Show or hide the countdown timer">
        {/* 2026-12-04: was window.electron.openTimer(), which only
            exists in the desktop app; on the web the button did nothing. */}
        <button onClick={openTimer} className="toolbar-timer-btn">
          <TimerButtonLabel />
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

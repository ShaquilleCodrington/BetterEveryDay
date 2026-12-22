// ======================================================
// pages/ResearchPage.tsx
// ------------------------------------------------------
// The Research page: what fills the Research side of the
// workspace.
//
// Two views (state lives in researchStorage):
//   home: our search bar + shortcuts above the home page
//   page: the compact toolbar above the current page
//
// The page owns the single iframe. It gets everything it
// needs from researchStorage; it is rendered by App.tsx
// into ResearchWorkspace's `pane`, so it only exists while
// Research is open.
//
// 2026-12-03: the shortcuts hide while you're in the page
// so it gets the whole pane, and come back when you go back
// to the search bar. Everything (words, addresses, shortcuts)
// is tried in the pane first; a site that refuses can be
// popped out with "Open in a new tab".
// ======================================================

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  // 2026-12-03: Internet Archive
  Archive,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Calculator,
  GraduationCap,
  Globe,
  Home,
  // 2026-12-22: BetterEveryDay in the pane (Sigma went with WolframAlpha)
  LayoutDashboard,
  // 2026-12-04: the Timer shortcut
  Timer,
} from "lucide-react";
// 2026-12-04: the desktop app's packaged build has no web address for
// the timer, so there it opens the floating timer window instead.
import { openTimer } from "../Components/Timer/openTimer";
import type { LucideIcon } from "lucide-react";
import {
  RESEARCH_IFRAME_ALLOW,
  RESEARCH_IFRAME_SANDBOX,
  RESEARCH_SEARCH_PROVIDER,
  RESEARCH_SHORTCUTS,
} from "../Features/research/types";
// 2026-12-04: Research additions (the reveal strip).
import type { ResearchShortcut, ResearchShortcutId } from "../Features/research/types";
import {
  closeResearch,
  switchResearchSides,
  describeResolveError,
  goHomeResearch,
  navigateResearch,
  useResearch,
  useResearchMobile,
} from "../Features/research/researchStorage";

const SEARCH_PLACEHOLDER = `Search ${RESEARCH_SEARCH_PROVIDER.label} or enter a URL`;

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

function ExternalIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

// lucide-react is already used by the sidebar. No brand logos.
const SHORTCUT_ICONS: Record<ResearchShortcutId, LucideIcon> = {
  web: Globe,
  wiki: BookOpen,
  // 2026-12-04: was github (code icon)
  timer: Timer,
  desmos: Calculator,
  // 2026-12-22 (Shaq): a second BetterEveryDay; WolframAlpha removed.
  app: LayoutDashboard,
  khan: GraduationCap,
  // 2026-12-03
  archive: Archive,
};

/* ------------------------------------------------------------------ */
/* Switch button                                                       */
/* ------------------------------------------------------------------ */

// 2026-12-22 (Shaq): always there, at any screen size. On a phone it shows
// the app side; on a bigger screen it moves Research to the other side.
function SwitchButton({ isMobile }: { isMobile: boolean }) {
  const label = isMobile ? "Switch to BetterEveryDay" : "Switch sides";
  return (
    <button
      type="button"
      className="toolbar-icon-btn research-cycle-btn"
      onClick={() => switchResearchSides(isMobile)}
      title={label}
      aria-label={label}
    >
      <ArrowLeftRight size={16} aria-hidden="true" />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Home view: search bar + shortcuts                                   */
/* ------------------------------------------------------------------ */

// 2026-12-03: shortcutsHidden = you're in the page; the shortcuts make
// way. Pointing at or tapping the search bar brings them back.
function ResearchHome({ isMobile, shortcutsHidden, onShowShortcuts }: {
  isMobile: boolean;
  shortcutsHidden: boolean;
  onShowShortcuts: () => void;
}) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = navigateResearch(query);
    setError(!result.ok && result.reason !== "empty" ? describeResolveError(result.reason) : null);
  }

  function openShortcut(shortcut: ResearchShortcut) {
    // 2026-12-04: the timer only has an http address on the web and the
    // dev server; in the packaged desktop app it opens the timer window.
    if (shortcut.id === "timer" && !/^https?:/.test(shortcut.url)) openTimer();
    else if (shortcut.embeddable) navigateResearch(shortcut.url);
    else window.open(shortcut.url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="research-home" onPointerEnter={onShowShortcuts} onPointerDown={onShowShortcuts}>
      <div className="research-home__bar">
        <SwitchButton isMobile={isMobile} />
        <form className="research-home__search" role="search" onSubmit={handleSubmit} data-invalid={error ? "true" : undefined}>
          <input
            className="research-home__input"
            type="text"
            inputMode="url"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setError(null);
            }}
            placeholder={SEARCH_PLACEHOLDER}
            aria-label={SEARCH_PLACEHOLDER}
            aria-invalid={error ? true : undefined}
            spellCheck={false}
            autoComplete="off"
            autoFocus
          />
          <button type="submit" className="btn-primary research-home__submit" aria-label="Go">
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
        <button
          type="button"
          className="toolbar-icon-btn"
          onClick={closeResearch}
          title="Close Research"
          aria-label="Close Research"
        >
          <CloseIcon />
        </button>
      </div>
      {error && (
        <div className="research-home__error" role="alert">
          {error}
        </div>
      )}
      {/* 2026-12-03: hidden while you're in the page. */}
      {!shortcutsHidden && (
      <div className="research-home__shortcuts">
        {RESEARCH_SHORTCUTS.map((shortcut) => {
          const ShortcutIcon = SHORTCUT_ICONS[shortcut.id];
          const hint = shortcut.embeddable ? shortcut.label : `${shortcut.label} (opens in a new tab)`;
          return (
            <button
              key={shortcut.id}
              type="button"
              className="research-home__shortcut"
              onClick={() => openShortcut(shortcut)}
              title={hint}
              aria-label={hint}
            >
              <ShortcutIcon size={26} strokeWidth={1.8} aria-hidden="true" />
              <span>{shortcut.label}</span>
            </button>
          );
        })}
      </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page view: compact toolbar                                          */
/* ------------------------------------------------------------------ */

function ResearchToolbar({ url, isMobile }: { url: string; isMobile: boolean }) {
  const [draft, setDraft] = useState(url);
  const [error, setError] = useState<string | null>(null);

  // Keep the address bar in step with the destination (one source of truth: `url`).
  useEffect(() => {
    setDraft(url);
    setError(null);
  }, [url]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = navigateResearch(draft);
    setError(!result.ok && result.reason !== "empty" ? describeResolveError(result.reason) : null);
  }

  function openExternally() {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <form className="research-toolbar" onSubmit={handleSubmit}>
        <SwitchButton isMobile={isMobile} />
        <button
          type="button"
          className="toolbar-icon-btn"
          onClick={goHomeResearch}
          title="Research home"
          aria-label="Research home"
        >
          <Home size={16} aria-hidden="true" />
        </button>
        <input
          className="research-toolbar__input"
          type="text"
          inputMode="url"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          placeholder={SEARCH_PLACEHOLDER}
          aria-label={SEARCH_PLACEHOLDER}
          aria-invalid={error ? true : undefined}
          spellCheck={false}
          autoComplete="off"
        />
        <button
          type="button"
          className="toolbar-icon-btn"
          onClick={openExternally}
          title="Open in a new tab (some sites block embedding)"
          aria-label="Open in a new tab"
        >
          <ExternalIcon />
        </button>
        <button
          type="button"
          className="toolbar-icon-btn"
          onClick={closeResearch}
          title="Close Research"
          aria-label="Close Research"
        >
          <CloseIcon />
        </button>
      </form>
      {error && (
        <div className="research-toolbar__error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

/**
 * The iframe is only re-pointed when `url` changes, so resizing the split never
 * reloads it, and switching between the home header and the toolbar never
 * touches it. It unmounts with this page (Research closed).
 */
export default function ResearchPage() {
  const { view, url } = useResearch();
  const isMobile = useResearchMobile();

  // 2026-12-03: the shortcuts make way while you're in the page. The
  // page is another website, so its scrolling can't be seen from here;
  // clicking or tapping in it (which moves focus into the frame) is the
  // sign you're using it.
  // 2026-12-04: just moving the pointer over the page no longer hides
  // them (they vanished on the way to them); they stay until you click
  // in the page.
  const [shortcutsHidden, setShortcutsHidden] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  // 2026-12-04: bringing the shortcuts back also takes the focus back
  // from the page. The page kept it, so the next click in the page
  // wasn't a change of focus and the shortcuts stayed (second time on
  // the same page).
  function showShortcuts() {
    setShortcutsHidden(false);

    if (document.activeElement === frame.current) {
      frame.current?.blur();
      window.focus();
    }
  }

  useEffect(() => {
    const focusLeft = () => {
      // Runs after focus has moved, so activeElement is the frame.
      window.setTimeout(() => {
        if (document.activeElement === frame.current) setShortcutsHidden(true);
      }, 0);
    };

    window.addEventListener("blur", focusLeft);
    return () => window.removeEventListener("blur", focusLeft);
  }, []);

  return (
    <div className="research-pane">
      {view === "home" ? (
        <>
          <ResearchHome
            isMobile={isMobile}
            shortcutsHidden={shortcutsHidden}
            onShowShortcuts={showShortcuts}
          />
          {/* 2026-12-04: while they're hidden, a strip over the top of
              the page brings them back as the pointer heads up to them,
              before it reaches the search bar. */}
          {shortcutsHidden && (
            <div
              className="research-reveal"
              aria-hidden="true"
              onPointerEnter={showShortcuts}
            />
          )}
        </>
      ) : (
        <ResearchToolbar url={url} isMobile={isMobile} />
      )}
      <iframe
        ref={frame}
        className="research-frame"
        title="Research"
        src={url}
        sandbox={RESEARCH_IFRAME_SANDBOX}
        allow={RESEARCH_IFRAME_ALLOW}
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}
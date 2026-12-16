// ======================================================
// HelpPage.tsx
// ------------------------------------------------------
// Help & documentation.
// A full walkthrough of BetterEveryDay's core systems:
// Congruence, Journey, and the Notebook editor, presented
// as scannable, professionally formatted documentation
// rather than a plain wall of text. Follows the same page
// layout / glass-panel conventions as SettingsPage.tsx /
// AppearancePage.tsx, extended with callouts, a quick-nav,
// and small reference cards.
// ======================================================
import type { ReactNode } from "react";
import { useSmoothScroll } from "../Data/useSmoothScroll";
import { HELP_ORDER, pageHelpContent } from "../Data/pageHelpContent";
import { Link, useNavigate } from "react-router-dom";
import { replayWalkthrough } from "../Components/Walkthrough";

// ── Benefits shown in the About section ────────────────────────────────────
// 2026-12-11: brought up to date with what the app does now.
const benefits: string[] = [
  "Everything connects. A task on a page is the same task in your Task List and on your Calendar, and nodes tie pages together across notebooks and journeys.",
  "Long goals don't get lost. A journey keeps the purpose, the weekly rhythm and every session page in one place.",
  "Work with people. Business mode gives a company or a group members, tiers, small teams and meetings on a shared calendar.",
  "Mood-aware. Congruence shows the work that fits the energy you have today.",
  "Share what you learn. Publish a page or a node to Community, and tell us what to build on the Feedback Board.",
];

// ── Quick-nav entries ───────────────────────────────────────────────────────
// 2026-12-11: one entry per page with help, in HELP_ORDER, plus
// the overview and tips.
const tocEntries: { id: string; icon: ReactNode; label: string }[] = [
  { id: "overview", icon: "✨", label: "Overview" },
  ...HELP_ORDER.map((route) => {
    const entry = pageHelpContent[route];
    return { id: entry.anchorId, icon: entry.icon, label: entry.title };
  }),
  { id: "tips", icon: "💡", label: "Tips & Shortcuts" },
];

// ── Small reusable pieces ───────────────────────────────────────────────────

function SectionHeader({
  icon,
  title,
  subtitle,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="help-section-header">
      <span className="help-section-icon">{icon}</span>
      <div>
        <h2 className="help-section-title">{title}</h2>
        <p className="help-section-subtitle">{subtitle}</p>
      </div>
    </div>
  );
}

function Callout({
  kind,
  title,
  children,
}: {
  kind: "tip" | "warning" | "note";
  title: string;
  children: ReactNode;
}) {
  const icon = kind === "tip" ? "💡" : kind === "warning" ? "⚠️" : "📌";
  return (
    <div className={`help-callout help-callout-${kind}`}>
      <span className="help-callout-icon">{icon}</span>
      <div className="help-callout-body">
        <strong className="help-callout-title">{title}</strong>
        <div className="help-callout-text">{children}</div>
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────
export default function HelpPage() {
  const smoothScroll = useSmoothScroll();
  const navigate = useNavigate();

  // Quick-nav links keep their normal href (so middle-click / open-in-new-tab
  // still works), but on a regular click we intercept and scroll manually so
  // we can control whether the motion is instant or animated based on the
  // "Smooth scrolling" setting in Settings > General.
  function handleTocClick(event: React.MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) {
      return;
    }

    event.preventDefault();
    target.scrollIntoView({ behavior: smoothScroll ? "smooth" : "auto" });
  }

  return (
    <div className="help-page">
      <h1>Help</h1>
      <p className="help-page-intro">
        Everything you need to get comfortable with BetterEveryDay: how the app is organized,
        and how to use each of its core systems.
      </p>
      {/* 2026-12-16 (Shaq): the BetterEveryDay guide lives in Help now. */}
      <p className="help-page-intro">
        New here? <Link to="/help/guide">Read the BetterEveryDay guide</Link>: short pages, built from
        BetterEveryDay's own blocks and nodes, that show how everything fits together.
      </p>

      {/* ── Quick nav ──────────────────────────────────────────────────── */}
      <nav className="help-toc" aria-label="On this page">
        {tocEntries.map((entry) => (
          <a
            key={entry.id}
            href={`#${entry.id}`}
            className="help-toc-link"
            onClick={(event) => handleTocClick(event, entry.id)}
          >
            <span className="help-toc-icon">{entry.icon}</span>
            {entry.label}
          </a>
        ))}
      </nav>

      {/* ── Overview / About ───────────────────────────────────────────── */}
      <section id="overview" className="glass-panel help-about">
        <div className="help-about-header">
          <h2 className="help-about-title">BetterEveryDay</h2>
          <p className="help-about-tagline">Plan, learn and work with people, in one place that connects.</p>
        </div>

        <div className="help-about-section">
          <h3>The Goal</h3>
          <p>
            BetterEveryDay started from a frustration with productivity apps that pile on
            features until the actual work gets buried under menus, tabs, and settings you
            never asked for. This app is meant to stay simple: one workspace that adapts to
            how you're working, instead of one bloated app trying to do everything at once.
          </p>
          <p>
            Notes, tasks, journeys, nodes and the people you work with all live under one roof,
            and they point at each other, so the small things you do each day add up to the
            bigger things you're working toward.
          </p>
        </div>

        {/* 2026-12-11 */}
        <div className="help-about-section">
          <button type="button" onClick={() => { replayWalkthrough(); navigate("/dashboard"); }}>
            Replay the walkthrough
          </button>
        </div>

        <div className="help-about-section">
          <h3>Benefits</h3>
          <ul className="help-about-benefits">
            {benefits.map((benefit, index) => (
              <li key={index}>{benefit}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* 2026-12-11: every page's help, from pageHelpContent (the same
          text the ? button shows on that page). */}
      {HELP_ORDER.map((route) => {
        const entry = pageHelpContent[route];
        return (
          <section key={route} id={entry.anchorId} className="glass-panel help-section">
            <SectionHeader icon={entry.icon} title={entry.title} subtitle={entry.subtitle} />
            <div className="help-section-body">{entry.body}</div>
          </section>
        );
      })}

      {/* ══════════════════════════════════════════════════════════════
          TIPS & BEST PRACTICES
          ══════════════════════════════════════════════════════════════ */}
      <section id="tips" className="glass-panel help-section">
        <SectionHeader
          icon="💡"
          title="Tips & Best Practices"
          subtitle="Small habits that make the app work harder for you"
        />

        <div className="help-section-body">
          <Callout kind="tip" title="Start every project as a Journey">
            <p>
              Even loosely-defined goals benefit from having their own notebook and session
              history. It costs nothing to create one, and you'll thank yourself later when you
              can look back at exactly how a project unfolded.
            </p>
          </Callout>

          <Callout kind="tip" title="Pick a mood before you pick a task">
            <p>
              Let Congruence filter the list for you first. Choosing from a shorter, mood-matched
              list is faster, and more honest about what you'll actually get done, than scanning
              every task you own.
            </p>
          </Callout>

          {/* 2026-12-16 (Shaq): the thumb button. */}
          <Callout kind="tip" title="The back to the top button">
            <p>
              Click it to go back to the top of the page. Hover over it or right-click it on a computer,
              or hold it on a phone, for three shortcuts around it: to start, Home (your Dashboard, or
              the Team Hub in Business), your pages (the page list in a notebook, the sidebar anywhere
              else) and find on this page. Drag it anywhere you like and it stays there.
              The small gear next to the shortcuts opens Settings &gt; General, where you pick your three
              or turn the button off. While you type, it fades on a computer and hides on a phone.
            </p>
          </Callout>

          {/* 2026-12-16 (Shaq) */}
          <Callout kind="tip" title="Find anything with Ctrl+K">
            <p>
              Press Ctrl+K (Cmd+K on a Mac) on any page to search everything you've made: pages and the
              words on them, notebooks, journeys, tasks and nodes. Use the arrow keys and Enter to open one.
              You can also put "Find in everything" on the back to the top button.
            </p>
          </Callout>

          <Callout kind="tip" title="A checklist's first line is its title">
            <p>
              In a notebook checklist, the first line is the title. It's bold, has no tick box, and shows a
              progress bar of how much of the list is done. On a task, the progress bar sits at the top right of the card.
            </p>
          </Callout>

          <Callout kind="note" title="Your work saves on this device first">
            <p>
              Everything saves on this device as you go, so the app works without signing in.
              Sign in and it also syncs to your account whenever you change pages or close the app.
            </p>
          </Callout>
        </div>
      </section>

      {/* 2026-12-12: the AGPL asks that people using the app online can get its source. */}
      <p className="help-page-intro help-license">
        BetterEveryDay is open source under the{" "}
        <a href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noreferrer">GNU AGPL-3.0</a>.
        {" "}The full source code is on{" "}
        <a href="https://github.com/ShaquilleCodrington/BetterEveryDay" target="_blank" rel="noreferrer">GitHub</a>.
      </p>
    </div>
  );
}

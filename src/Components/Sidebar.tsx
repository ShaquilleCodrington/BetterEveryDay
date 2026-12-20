// 2026-11-29: NavLink marks the open page with the "active" class.
import { Link, NavLink } from "react-router-dom";
import Tooltip from "./Tooltip"; 
// CHANGED: import the Lucide icons used in the nav
// 2026-12-08: the page icons now come with the page list (workspaceMode.ts).
import { PanelLeft, Users } from "lucide-react";
import { toggleResearch } from "../Features/research/researchStorage";
// 2026-12-04: the logo row's line lines up with the toolbar's line.
import { useLayoutEffect } from "react";
// 2026-12-03: icons-only Sidebar button sizing.
// 2026-12-08: Personal / Student / Business.
import { homeForMode, pagesForMode, useWorkspaceMode, WORKSPACE_MODES } from "../Data/workspaceMode";
import { useBusiness } from "../Features/business/businessStorage";
import TeamSwitcher from "./TeamSwitcher";
// CHANGED: added props so the parent (MainLayout) can control collapsed state

type SidebarState = "closed" | "collapsed" | "open";

interface SidebarProps {
  state: SidebarState;
    onToggle: () => void;
}

// CHANGED: now accepts `collapsed` prop
export default function Sidebar({ state, onToggle }: SidebarProps) {
  // 2026-12-08: which side of your life you're working in.
  const [mode, setMode] = useWorkspaceMode();
  // 2026-12-10: a group hides the money pages it doesn't use.
  const { business } = useBusiness();

  // 2026-12-04: the toolbar's height, as --toolbar-height, so the line
  // under the logo sits level with the toolbar's line (Css/layout.css).
  // The toolbar can wrap to two rows on narrow screens, so it's watched.
  useLayoutEffect(() => {
    const toolbar = document.querySelector<HTMLElement>(".toolbar");
    if (!toolbar) return;

    const update = () =>
      document.documentElement.style.setProperty("--toolbar-height", `${toolbar.offsetHeight}px`);

    update();
    const observer = new ResizeObserver(update);
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, [state]);


// Completely gone
 if (state === "closed") {
     return null; }
 // Existing icons-only behavior
 const collapsed = state === "collapsed";

 
 return (
   <div className={`sidebar${collapsed ? " sidebar--collapsed" : ""}`}>
     <div className="sidebar-logo-row">
        {/* 2026-12-04: says what the next click does (words -> icons -> hidden). */}
        <Tooltip text={collapsed ? "Hide sidebar" : "Show icons only"}>
          <button className="toolbar-icon-btn"
                    onClick={onToggle} aria-label="Toggle sidebar" >

            <PanelLeft size={18} />
          </button>
        </Tooltip>
        <Link to={homeForMode(mode)} className="sidebar-logo-link">
          {!collapsed && <div className="sidebar-logo">BetterEveryDay</div>}
        </Link>
      </div>

      {/* 2026-12-08: Student/Personal or Business switch. Icons-only
          shows the first letter of each. */}
      <div className="mode-switch" role="radiogroup" aria-label="Mode" data-active={mode}>
        {WORKSPACE_MODES.map((item) => (
          <Tooltip key={item.id} text={item.label}>
            <button
              type="button"
              role="radio"
              aria-checked={mode === item.id}
              className={`mode-switch__btn${mode === item.id ? " mode-switch__btn--active" : ""}`}
              onClick={() => setMode(item.id)}
            >
              {collapsed ? item.short[0] : item.short}
            </button>
          </Tooltip>
        ))}
      </div>

      {/* 2026-12-20 (Shaq): which team you're in, and a quick switch to
          your others (Components/TeamSwitcher.tsx). */}
      {mode === "business" && !collapsed && <TeamSwitcher />}
      
      {/* 2026-12-08: the pages come from one list per mode
          (Data/workspaceMode.ts), shared with the folder tabs. Business
          swaps Dashboard and Task List for its own pages and has no
          Research; Personal never shows invoices. */}
      <nav className="sidebar-nav">
        {pagesForMode(mode, business).map((page) => {
          const Icon = page.icon;
          const content = (
            <>
              <Icon size={18} className="sidebar-btn-icon" />
              {!collapsed && <span className="sidebar-btn-label">{page.label}</span>}
            </>
          );

          // Research opens the side panel rather than a page.
          if (!page.path) {
            return (
              <button key={page.id} type="button" className="sidebar-btn" onClick={toggleResearch}>
                {content}
              </button>
            );
          }

          return (
            // "end" so Business Hub isn't marked open on /business/payroll.
            <NavLink key={page.id} to={page.path} end={page.id === "business"}>
              <button className="sidebar-btn">{content}</button>
            </NavLink>
          );
        })}
      </nav>

      {/* 2026-11-29 */}
      <NavLink to="/community">
        <button className="sidebar-btn">
          <Users size={18} className="sidebar-btn-icon" />
          {!collapsed && (
            <span className="sidebar-btn-label">Community</span>
          )}
        </button>
      {/* 2026-11-29 */}
      </NavLink>

      <NavLink to="/help">
        <button className="sidebar-btn">
          
          <span className="sidebar-btn-icon">?</span>
          {!collapsed && <span className="sidebar-btn-label">Help</span>}
        </button>
      </NavLink>

      {/* 2026-11-29 */}
      <NavLink to="/settings">
        <button className="sidebar-btn">
         
          <span className="sidebar-btn-icon">⚙</span>
          {!collapsed && <span className="sidebar-btn-label">Settings</span>}
        </button>
      </NavLink>
    </div>
  );
}
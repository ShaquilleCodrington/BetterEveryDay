// 2026-11-29: NavLink marks the open page with the "active" class.
import { Link, NavLink } from "react-router-dom";
import Tooltip from "./Tooltip"; 
// CHANGED: import the Lucide icons used in the nav
import { Signpost, ListTodo, Sticker, NotebookTabs, Road, 
  PanelLeft,FileText, CalendarDays, PanelsTopLeft,
  // 2026-11-29
  Users, Network, } from "lucide-react";
import { toggleResearch } from "../Features/research/researchStorage";
// 2026-12-04: the logo row's line lines up with the toolbar's line.
import { useLayoutEffect } from "react";
// 2026-12-03: icons-only Sidebar button sizing.
import "../Css/Sidebar.css";
// CHANGED: added props so the parent (MainLayout) can control collapsed state

type SidebarState = "closed" | "collapsed" | "open";

interface SidebarProps {
  state: SidebarState;
    onToggle: () => void;
}

// CHANGED: now accepts `collapsed` prop
export default function Sidebar({ state, onToggle }: SidebarProps) {

  // 2026-12-04: the toolbar's height, as --toolbar-height, so the line
  // under the logo sits level with the toolbar's line (Css/Sidebar.css).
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
        <Link to="/congruence" className="sidebar-logo-link">
          {!collapsed && <div className="sidebar-logo">BetterEveryDay</div>}
        </Link>
      </div>
      
      <nav className="sidebar-nav">
        <Link to="/congruence">
          <button className="sidebar-btn">
            
            <Signpost size={18} className="sidebar-btn-icon" />
            {/* CHANGED: label hidden when collapsed */}
            {!collapsed && <span className="sidebar-btn-label">Dashboard</span>}
          </button>
        </Link>
        {/* 2026-11-29 */}
        <NavLink to="/task">

          <button className="sidebar-btn">
            <ListTodo size={18} className="sidebar-btn-icon" />
            {!collapsed && <span className="sidebar-btn-label">Task List</span>}
          </button>
        </NavLink>

        <NavLink to="/calendar">
          <button className="sidebar-btn">
            <CalendarDays size={18} className="sidebar-btn-icon" />
            {!collapsed && <span className="sidebar-btn-label">Calendar</span>}
          </button>
        {/* 2026-11-29 */}
        </NavLink>

        <NavLink to="/congruence">
          <button className="sidebar-btn">
            <Sticker size={18} className="sidebar-btn-icon" />
            {!collapsed && <span className="sidebar-btn-label">Congruence</span>}
          </button>
        </NavLink>

        {/* 2026-11-29 */}
        <NavLink to="/Notebook">
          <button className="sidebar-btn">
            <NotebookTabs size={18} className="sidebar-btn-icon" />
            {!collapsed && <span className="sidebar-btn-label">Notebook</span>}
          </button>
        </NavLink>

        <NavLink to="/Journey">
          <button className="sidebar-btn">
            <Road size={18} className="sidebar-btn-icon" />
            {!collapsed && <span className="sidebar-btn-label">Journey</span>}
          </button>
        {/* 2026-11-29 */}
        </NavLink>
    

        {/* 2026-11-29 */}
        <NavLink to="/nodes">
          <button className="sidebar-btn">
            <Network size={18} className="sidebar-btn-icon" />
            {!collapsed && <span className="sidebar-btn-label">My Nodes</span>}
          </button>
        </NavLink>

        <NavLink to="/invoice">
          <button className="sidebar-btn">
            <FileText size={18} className="sidebar-btn-icon" />
            {!collapsed && (
              <span className="sidebar-btn-label">Invoice</span>
            )}
          </button>
        {/* 2026-11-29 */}
        </NavLink>

        <button type="button" className="sidebar-btn" onClick={toggleResearch}>
          <PanelsTopLeft size={18} className="sidebar-btn-icon" />
          {!collapsed && (
            <span className="sidebar-btn-label">Research</span>
          )}
        </button>
        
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
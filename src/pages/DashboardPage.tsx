// ======================================================
// DashboardPage.tsx
// ------------------------------------------------------
// 2026-12-08: the Toolbar's Dashboard button comes here
// (it went to "/", the website, which left the app).
//
// 2026-12-09 (Shaq): the Dashboard is the folder tabs
// with a page under them. For now that page is
// Congruence; it gets its own content later.
//
// 2026-12-09 (Shaq): that content is here: a home page
// (Components/Dashboard/HomePage.tsx) with today, this
// week, recent pages and journeys. Congruence keeps its
// own tab.
// ======================================================
import FocusTabs from "../Components/Dashboard/FocusTabs";
import HomePage from "../Components/Dashboard/HomePage";

export default function DashboardPage() {
  return (
    <div className="dashboard-page">
      <FocusTabs variant="inline" />
      <div className="dashboard-folder">
        <HomePage />
      </div>
    </div>
  );
}

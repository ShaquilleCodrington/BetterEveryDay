// ======================================================
// App.tsx
// ------------------------------------------------------
// Application root and authentication gate.
//
// 2026-11-14 — Top-level routing:
//      "/"            -> website LandingPage (public, no auth)
//      everything else -> AuthGate -> MainApplication
//      (Congruence now lives only at /congruence.)
//
// Research is not a route: MainLayout wraps the page area in
// ResearchWorkspace and passes ResearchPage in as the pane.
//
// Authentication has two responsibilities here:
//
// 1. AuthGate
//    Decides whether the user should see:
//      - Loading
//      - Login
//      - Main application
//
// 2. useAuthConnector
//    Keeps Firebase Auth identity synchronized with:
//      Profile.uid
//
// Firebase identity:
//      authenticated user -> Profile.uid = Firebase UID
//      guest              -> Profile.uid = null
//
// The authentication gate does NOT handle:
//      - Firestore
//      - data migration
//      - ownership
//      - synchronization
//      - snapshots
//
// Those are future systems.
//
// ======================================================

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import LoginScreen from "./Services/firebase/login";
import {
  continueAsGuest,
  logout,
  useAuthConnector,
} from "./Services/firebase/connector";
import { autoSync } from "./Services/Snapshot/syncManager";
import {
  Routes,
  Route,
  // 2026-11-29
  Navigate,
  Outlet,
  useLocation,
  useOutletContext,
  // 2026-12-10
  Link,
  useParams,
} from "react-router-dom";

import Sidebar from "./Components/Sidebar";
// 2026-12-08: Student/Personal or Business, picked after sign-in.
import ModeChooser from "./Components/ModeChooser";
import { hasChosenModeThisVisit, pagesForMode, useWorkspaceMode } from "./Data/workspaceMode";
import type { ReactNode } from "react";
// 2026-11-30
import ResizeDivider from "./Components/ResizeDivider";
import { useStoredSize } from "./Data/useStoredSize";
import { useResearchMobile } from "./Features/research/researchStorage";
import { appEnv } from "./Services/firebase/config";
import Toolbar from "./Components/Toolbar";
// 2026-12-08: folder tabs stand in for the hidden Sidebar.
import FocusTabs from "./Components/Dashboard/FocusTabs";

// InvoicePage is loaded at startup because it has its own stylesheet.
// Loading it later would change the order of the app's styles.
import InvoicePage from "./pages/InvoicePage.tsx";
// 2026-12-08: invoice styles load here, where InvoicePage used to
// bring them in, so they keep their place before the app's styles.
import "./Css/invoice.css";

// Research
import { ResearchWorkspace } from "./Features/research/ResearchWorkspace.tsx";

import "../website/src/styles/index.css";
import "../website/src/styles/app.css";

import { createCalendarEventsFromTasks } from "./Features/Calendar/calendar";
import type { CalendarEvent } from "./Features/Calendar/calendar";
import {
  loadCalendarEvents,
  saveCalendarEvents,
} from "./Features/Calendar/calendarStorage";
import { loadTasks, saveTasks, TASKS_CHANGED_EVENT, TASKS_STORAGE_KEY } from "./Data/taskStorage";
import type { ChecklistItem } from "./Components/Checklist";

// 2026-10-18 — Task lifecycle helpers and shared context type
import type { Task, TaskOutletContext } from "./Data/tasks";
import {
  applyChecklistChange,
  refreshTaskLifecycle,
} from "./Data/tasks";

// 2026-12-08: the app's styles, grouped by feature (was App.css plus
// 15 small files). Later files win ties, so keep this order.
import "./Css/layout.css";
import "./Css/tasks-calendar.css";
import "./Css/notebook-journey.css";
import "./Css/help-settings.css";
import "./Css/research-documents.css";
import "./Css/business.css";
import { initializeDefaults } from "./Data/defaultContent.ts";
// 2026-12-10
import ShowcaseSection from "./Features/community/ShowcaseSection";
import OpenGroupsSection from "./Features/community/OpenGroups";
import Walkthrough from "./Components/Walkthrough";
import ReminderWatcher from "./Features/schedule/ReminderWatcher";
import { meetingReminders, useMyTeams } from "./Features/business/myTeams";
import { useScheduleEffects } from "./Features/schedule/useScheduleEffects";
import { useReminderGoogleSync, useReminders } from "./Features/schedule/useReminders";
import { useSharedTaskSync } from "./Features/business/useSharedTaskSync";
import ThumbButton, { OPEN_SIDEBAR_EVENT } from "./Components/ThumbButton";
// 2026-12-24 (Shaq): the countdown timer floating on your page.
import FloatingTimer from "./Components/Timer/FloatingTimer";
import { CLOSE_SIDEBAR_EVENT, reportPanel } from "./Components/panelState";
import QuickFind from "./Components/QuickFind";
// 2026-12-21 (Shaq): registers shared-notebook matching on every sync.
import "./Features/business/sharedNotebookSync";
// 2026-12-22 (Shaq): mood looks (the black Teams look follows the mood).
import "./Data/moods";

// Pages are loaded the first time they are opened (code splitting).
const FocusPage = lazy(() => import("./pages/FocusPage"));
const TaskListPage = lazy(() => import("./pages/TaskListPage"));
const CongruencePage = lazy(() => import("./pages/CongruencePage"));
// 2026-12-22 (Shaq): the Teams mood and moods you add.
const MoodPage = lazy(() => import("./pages/MoodPage"));
const PlanningPage = lazy(() => import("./pages/PlanningPage"));
const RechargePage = lazy(() => import("./pages/RechargePage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const AppearancePage = lazy(() => import("./pages/AppearancePage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const GeneralSettingsPage = lazy(() => import("./pages/GeneralSettingsPage"));
const TimerPage = lazy(() => import("./pages/TimerPage"));
const NotesPage = lazy(() => import("./pages/NotesPage"));
const JourneyPage = lazy(() => import("./pages/JourneyPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const HelpPage = lazy(() => import("./pages/HelpPage"));
const JourneyPreview = lazy(() => import("./Features/journey/Utils/JourneyPreview"));
const CalendarPage = lazy(() => import("./pages/CalendarPage"));
// 2026-11-29
const DeletedPage = lazy(() => import("./pages/DeletedPage"));
const ResearchPage = lazy(() => import("./pages/ResearchPage"));
// 2026-11-29
const CommunityPage = lazy(() => import("./pages/CommunityPage"));
const NodesPage = lazy(() => import("./pages/NodesPage.tsx"));
// 2026-12-08: Business hub (Business mode).
const BusinessPage = lazy(() => import("./pages/BusinessPage.tsx"));
// 2026-12-09: where business invite links land.
const TeamsPage = lazy(() => import("./pages/TeamsPage.tsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.tsx"));

// 2026-11-14 — The landing page is JavaScript maintained in the website submodule.
const LandingPage = lazy(
  // @ts-expect-error The submodule does not provide a TypeScript declaration for this JSX module.
  () => import("../website/src/pages/LandingPage.jsx")
);

// 2026-12-10: keeps website links to the live app on the current site.
const LIVE_APP = "https://bettereveryday.study/";
// 2026-12-10 (Shaq): they also open the Dashboard (they pointed at Congruence).
function stayOnThisSite(event: React.MouseEvent<HTMLElement>) {
  const link = (event.target as HTMLElement).closest("a");
  const href = link?.getAttribute("href") ?? "";
  if (!href.startsWith(LIVE_APP)) return;
  event.preventDefault();
  const rest = href.slice(LIVE_APP.length).replace(/^#\/congruence\b/, "#/dashboard");
  window.location.assign(window.location.origin + "/" + rest);
}

type AuthStatus = "loading" | "login";

// 2026-12-10: the tour for visitors who are not signed in.
function ShowcaseRoute() {
  const { slug } = useParams();
  return <ShowcaseSection slug={slug} userId="" />;
}

// 2026-12-16: the guide's old address (Community) still works.
function OldGuideLink() {
  const { slug } = useParams();
  return <Navigate to={slug ? `/help/guide/${slug}` : "/help/guide"} replace />;
}

function OpenGroupsRoute() {
  const { groupId } = useParams();
  return <OpenGroupsSection groupId={groupId} />;
}

function App() {
  const location = useLocation();

  // Show the website at the domain root.
  // App pages continue through the existing auth gate.
  if (location.pathname === "/") {
    return (
      // 2026-12-10: the website's buttons link to https://bettereveryday.study/#/...
      // On the test site (or any other address) they open the app on this same
      // site instead, so testing never jumps to the live app.
      <div onClickCapture={stayOnThisSite} style={{ display: "contents" }}>
        <Suspense fallback={null}>
          <LandingPage />
        </Suspense>
      </div>
    );
  }

  return <AuthGate />;
}

function AuthGate() {
  const [authStatus, setAuthStatus] =
    useState<AuthStatus>("loading");

  const currentUser: User | null = useAuthConnector();

  const [guestMode, setGuestMode] = useState(false);

  // 2026-12-08: the Student/Personal or Business chooser shows once
  // per visit, after sign-in (or after continuing as a guest).
  const [modeChosen, setModeChosen] = useState(hasChosenModeThisVisit);

  // 2026-12-04: the timer (its own window, or in the Research panel)
  // uses no account data, so it opens without the sign-in screen.
  // A new window doesn't carry guest mode over, so it showed sign-in.
  const isTimer = useLocation().pathname === "/timer";

  // 2026-08-22: Central application logout action.
  // This delegates authentication to the connector.
  async function handleLogout(): Promise<void> {
    await logout();
  }

  // AuthGate is now the single Firebase
  // authentication listener.
  useEffect(() => {
    if (currentUser) {
      setGuestMode(false);
      setAuthStatus("login");
      return;
    }

    // No authenticated Firebase user.
    // Guest mode may still allow the application to render.
    setAuthStatus("login");
  }, [currentUser]);

  // Firebase/auth connector has not finished determining
  // the current authentication state.
  if (authStatus === "loading") {
    return <div>Loading...</div>;
  }

  // Firebase says there is no authenticated user.
  // The user can either authenticate or explicitly continue as a guest.
  if (!currentUser && !guestMode && !isTimer) {
    return (
      <LoginScreen
        onGuest={async () => {
          // ======================================================
          // 2026-08-22: Guest entry leaves currentUser as null
          // while allowing the user to enter the main application.
          // ======================================================
          await continueAsGuest();
          setGuestMode(true);
        }}
      />
    );
  }

  // 2026-12-08: pick a side before the app loads.
  if (!modeChosen && !isTimer) {
    return <ModeChooser onChosen={() => setModeChosen(true)} />;
  }

  // Either Firebase authenticated the user or the user
  // explicitly chose to continue as a guest.
  return (
    <MainApplication
      currentUser={currentUser}
      onLogin={() => {
        setGuestMode(false);
        setAuthStatus("login");
      }}
      onLogout={handleLogout}
    />
  );
}

// This contains the existing BetterEveryDay routes.
//
// The routes were moved out of App() so that AuthGate can
// control whether these routes are rendered.
function MainApplication({
  currentUser,
  onLogin,
  onLogout,
}: {
  currentUser: User | null;
  onLogin: () => void;
  onLogout: () => Promise<void>;
}) {
  return (
    <Routes>
      <Route
        element={
          <MainLayout
            currentUser={currentUser}
            onLogin={onLogin}
            onLogout={onLogout}
          />
        }
      >
        {/* The journey preview has its own route. */}
        <Route
          path="/journeyPreview"
          element={<JourneyPreview />}
        />

        <Route path="/task" element={<TaskListPage />} />
        <Route path="/focus" element={<FocusPage />} />
        <Route path="/planning" element={<PlanningPage />} />
        <Route path="/recharge" element={<RechargePage />} />
        <Route path="/congruence" element={<CongruencePage />} />
        <Route path="/congruence/:mood" element={<MoodPage />} />
        {/* 2026-12-08: invoices and the Business hub are Business features. */}
        <Route path="/invoice" element={<BusinessOnly><InvoicePage /></BusinessOnly>} />
        <Route path="/business/:section?/:itemId?" element={<BusinessOnly><BusinessPage /></BusinessOnly>} />
        {/* 2026-12-09: Teams (your teams and invites); invite emails still land on /join. */}
        <Route path="/teams" element={<TeamsPage />} />
        <Route path="/join" element={<TeamsPage />} />
        {/* 2026-12-08: our Dashboard page (Toolbar's Dashboard button). */}
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/calendar" element={<CalendarRoute />} />

        {/* 2026-11-29: the Feedback Board is now the first Community page.
            2026-12-16 (Shaq): Open groups come first; the board is /community/feedback. */}
        <Route path="/feedback" element={<Navigate to="/community/feedback" replace />} />

        {/* 2026-11-29: your own nodes. */}
        <Route
          path="/nodes/:nodeId?"
          element={<NodesPage userId={currentUser?.uid ?? null} />}
        />
        {/* 2026-11-29: /nodes/<node> opens its page; this is the node itself. */}
        <Route
          path="/nodes/:nodeId/details"
          element={<NodesPage userId={currentUser?.uid ?? null} details />}
        />

        {/* 2026-12-10: the BetterEveryDay tour is open to everyone, signed in or not.
            2026-12-16 (Shaq): it moved to Help (/help/guide); old links go there. */}
        <Route path="/help/guide/:slug?" element={<ShowcaseRoute />} />
        <Route path="/community/bettereveryday/:slug?" element={<OldGuideLink />} />

        {/* 2026-12-11: Open groups, also open to everyone (joining needs an account). */}
        <Route
          path="/community/groups/:groupId?"
          element={
            currentUser ? (
              <CommunityPage userId={currentUser.uid} />
            ) : (
              <OpenGroupsRoute />
            )
          }
        />

        {/* 2026-11-29: also matches /community/nodes/<node>... */}
        <Route
          path="/community/*"
          element={
            currentUser ? (
              <CommunityPage userId={currentUser.uid} />
            ) : (
              // 2026-12-10 (Shaq): says why the Community matters.
              <div className="community-signin">
                <p>The Community is the most important part of Better Every Day: the people in it shape what we build next.</p>
                <p>Create an account to become a part of it.</p>
                <p><Link to="/help/guide">Read the BetterEveryDay guide</Link> or <Link to="/community/groups">browse open groups</Link> while you're here.</p>
              </div>
            )
          }
        />

        <Route path="/settings/deleted" element={<DeletedPage />} />
        <Route path="/settings" element={<SettingsPage />} />

        <Route
          path="/settings/appearance"
          element={<AppearancePage />}
        />

        <Route
          path="/settings/notifications"
          element={<NotificationsPage />}
        />

        <Route
          path="/settings/general"
          element={<GeneralSettingsPage />}
        />

        <Route path="/notebook" element={<NotesPage />} />
        <Route path="/journey" element={<JourneyPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/help" element={<HelpPage />} />

       </Route>

      {/* Timer is intentionally outside MainLayout */}
      <Route
        path="/timer"
        element={
          <Suspense fallback={null}>
            <TimerPage />
          </Suspense>
        }
      />
    </Routes>
  );
}

// This only renders after AuthGate allows the user into
// MainApplication.
function MainLayout({
  currentUser,
  onLogin,
  onLogout,
}: {
  currentUser: User | null;
  onLogin: () => void;
  onLogout: () => Promise<void>;
}) {
  type SidebarState = "closed" | "collapsed" | "open";

  // 2026-12-10 (Shaq): every page that has a tab keeps the tabs on top, so
  // clicking a tab never takes them away. Dashboard and Business draw their
  // own (they run into the page under them).
  const [workspaceMode] = useWorkspaceMode();
  const layoutPath = useLocation().pathname.toLowerCase();
  const ownTabs = layoutPath.startsWith("/dashboard") || layoutPath.startsWith("/business");
  // 2026-12-14 (Shaq): the tabs sit on top of every page in the Sidebar
  // (Teams too), not only the pages that have a tab of their own.
  const onTabPage = !ownTabs && pagesForMode(workspaceMode).some((tab) => tab.path && layoutPath.startsWith(tab.path));

  // 2026-12-22 (Shaq): the second BetterEveryDay inside Research starts
  // with its sidebar closed, so its page has the room.
  const [sidebarState, setSidebarState] =
    useState<SidebarState>(() => (window.self !== window.top ? "closed" : "open"));

  // 2026-11-30: drag-to-resize for the open Sidebar (desktop only).
  // Until it is resized, the Sidebar keeps its existing 13% / 180px.
  const sidebarWrapRef = useRef<HTMLDivElement>(null);
  const sidebarWidth = useStoredSize("layout.sidebarWidth", 140, 420);
  // 2026-12-03: the icons-only Sidebar can be resized too, with its
  // own remembered width (44–120px; 56px until it is dragged).
  const sidebarIconWidth = useStoredSize("layout.sidebarIconWidth", 44, 120);
  const isMobile = useResearchMobile();
  const sidebarResized =
    sidebarState === "open" && !isMobile && sidebarWidth.size !== null;
  // 2026-12-03: the width the divider is moving right now.
  const activeSidebarWidth =
    sidebarState === "collapsed" ? sidebarIconWidth : sidebarWidth;

  // Sync when the user leaves a page. Cleanup runs when the
  // path changes and when MainLayout unmounts.
  const location = useLocation();

  // 2026-12-16 (Shaq, round 17): changing pages leaves the sidebar as it
  // was (open, icons only, or closed). Opening a notebook page folds the
  // notebook's page browser instead (NotesPage/JourneyPage). The thumb
  // button can still open the sidebar.
  useEffect(() => {
    const open = () => setSidebarState("open");
    // 2026-12-20 (Shaq): the round button can close it too.
    const close = () => setSidebarState("closed");
    window.addEventListener(OPEN_SIDEBAR_EVENT, open);
    window.addEventListener(CLOSE_SIDEBAR_EVENT, close);
    return () => {
      window.removeEventListener(OPEN_SIDEBAR_EVENT, open);
      window.removeEventListener(CLOSE_SIDEBAR_EVENT, close);
    };
  }, []);
  // 2026-12-20 (Shaq): tell the round button whether the sidebar shows.
  useEffect(() => reportPanel("sidebar", sidebarState !== "closed"), [sidebarState]);

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    const userId = currentUser.uid;

    return () => {
      void autoSync(userId);
    };
  }, [location.pathname, currentUser?.uid]);

  // Single source of truth for tasks.
  // Default starter content runs before tasks are read.
  const [tasks, setTasks] = useState<Task[]>(() => {
    initializeDefaults(currentUser?.uid ?? null);
    return refreshTaskLifecycle(loadTasks());
  });

  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  // 2026-12-12: repeating tasks and Google Calendar follow every task change.
  useScheduleEffects(tasks, setTasks);
  // 2026-12-12: reminders are their own records; Google Calendar follows them.
  const reminders = useReminders();
  // 2026-12-20 (Shaq): meetings in every team you're in ring like reminders.
  const myTeams = useMyTeams();
  const alarms = useMemo(() => [...reminders, ...meetingReminders(myTeams)], [reminders, myTeams]);
  useReminderGoogleSync(reminders);
  // 2026-12-12: tasks shared into a team follow teammates' changes, both ways.
  useSharedTaskSync(tasks, setTasks, currentUser);

  // 2026-12-12: the app can stay open past midnight. Coming back to it
  // runs the same daily step as opening it (open tasks move to today,
  // done tasks stay where they were completed).
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === "visible") setTasks((current) => refreshTaskLifecycle(current));
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, []);

  // 2026-12-11: a page (notebook, journey) saved tasks of its own.
  // Pick them up, so they show everywhere and aren't saved over.
  useEffect(() => {
    const reload = () =>
      setTasks((current) =>
        JSON.stringify(current) === localStorage.getItem(TASKS_STORAGE_KEY) ? current : loadTasks());
    window.addEventListener(TASKS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(TASKS_CHANGED_EVENT, reload);
  }, []);

  function handleCreateTask(newTask: Task) {
    setTasks((prevTasks) => [newTask, ...prevTasks]);
  }

  function handleEditTask(updatedTask: Task) {
    setTasks((prevTasks) =>
      prevTasks.map((task) =>
        task.id === updatedTask.id ? updatedTask : task
      )
    );
  }

  function handleDeleteTask(taskId: string) {
    setTasks((prevTasks) =>
      prevTasks.filter((task) => task.id !== taskId
      )
    );
  }

  function handleChecklistChange(
    taskId: string,
    items: ChecklistItem[],
  ) {
    setTasks((prevTasks) =>
      prevTasks.map((task) =>
        task.id === taskId
          ? applyChecklistChange(task, items)
          : task
      )
    );
  }

  // 2026-12-04: words -> icons -> hidden -> words. (It went words ->
  // hidden -> icons, which looked like a bug.)
  function handleSidebarToggle() {
    setSidebarState((currentState) => {
      if (currentState === "open") return "collapsed";
      if (currentState === "collapsed") return "closed";
      return "open";
    });
  }

  return (
    <div
      className="app-shell"
      style={{
        display: "flex",
        width: "100%",
        minWidth: 0,
      }}
    >
      {/* Sidebar remains outside the Research split. */}
      <div
        ref={sidebarWrapRef}
        className="sidebar-wrap"
        style={{
          // 2026-12-03: on desktop the wrap is exactly as wide as the
          // Sidebar (180px, or the dragged width), so there is no empty
          // strip between the Sidebar and the divider. Mobile keeps the
          // old 7% / 13%.
          flex: `0 0 ${
            sidebarState === "closed"
              ? "0%"
              : sidebarState === "collapsed"
                ? isMobile
                  ? "7%"
                  : `${sidebarIconWidth.size ?? 56}px`
                // 2026-11-30: the resized width, once there is one.
                : sidebarResized
                  ? `${sidebarWidth.size}px`
                  : isMobile
                    ? "13%"
                    : "var(--sidebar-width)"
          }`,
          minWidth: 0,
          // 2026-11-30: the Sidebar's own width follows the wrap.
          ...(sidebarResized
            ? { ["--sidebar-width" as string]: `${sidebarWidth.size}px` }
            : {}),
        }}
      >
        <Sidebar
          state={sidebarState}
          onToggle={handleSidebarToggle}
        />
      </div>

      {/* 2026-11-30: only the fully open Sidebar can be resized. */}
      {/* 2026-12-03: the icons-only Sidebar can be resized too. */}
      {sidebarState !== "closed" && !isMobile && (
        <ResizeDivider
          targetRef={sidebarWrapRef}
          size={activeSidebarWidth.size}
          onResize={activeSidebarWidth.setSize}
          onResizeEnd={activeSidebarWidth.saveSize}
          label="Resize sidebar"
        />
      )}

      {/* Research splits the main application surface, not the sidebar. */}
      <ResearchWorkspace
        pane={
          <Suspense fallback={null}>
            <ResearchPage />
          </Suspense>
        }
      >
        <div
          className="main-content"
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            height: "100%",
          }}
        >
          {/* 2026-12-09: the test site says so, so nobody mistakes it for the real app. */}
          {appEnv !== "production" && (
            <div className="env-banner" role="note">Test site ({appEnv}): separate accounts and data from the live app.</div>
          )}
          {/* 2026-12-11: first-time walkthrough (skippable). */}
          <Walkthrough />
          {/* 2026-12-16 (Shaq): the thumb button (back to the top, plus shortcuts). */}
          <ThumbButton />
          <FloatingTimer />
          {/* 2026-12-16 (Shaq): Ctrl+K finds anything you've made. */}
          <QuickFind />
          {/* 2026-12-12: task reminders while the app is open, and missed ones. */}
          <ReminderWatcher tasks={tasks} reminders={alarms} />

          {/* The Dashboard shows its own tabs. */}
          {/* 2026-12-09: so do the business pages. */}
          {/* 2026-12-10: other pages (Settings, Help...) keep the tabs tucked
              under the top edge while the Sidebar is closed. */}
          {sidebarState === "closed" && !ownTabs && !onTabPage && <FocusTabs />}

          <div className="page-container">
            {/* 2026-12-12 (Shaq, round 9): the toolbar lives inside the
                scrolling page, stuck to its top, so sliding it away goes over
                the content instead of moving the page. */}
            <Toolbar
              currentUser={currentUser}
              onLogin={onLogin}
              onLogout={onLogout}
              onToggleSidebar={handleSidebarToggle}
              sidebarState={sidebarState}
            />
            {onTabPage && <FocusTabs variant="inline" />}
            {/* Keeps the sidebar and toolbar on screen while a page loads. */}
            <Suspense fallback={null}>
              <Outlet
                context={{
                  currentUser,
                  onLogin,
                  onLogout,
                  tasks,
                  onCreateTask: handleCreateTask,
                  onEditTask: handleEditTask,
                  onDeleteTask: handleDeleteTask,
                  onChecklistChange: handleChecklistChange,
                }}
              />
            </Suspense>
          </div>
        </div>
      </ResearchWorkspace>
    </div>
  );
}

function CalendarRoute() {
  // Tasks come from MainLayout; the calendar keeps no task state.
  const {
    tasks,
    onCreateTask,
    onEditTask,
    onDeleteTask,
    onChecklistChange,
  } = useOutletContext<TaskOutletContext>();

  const [calendarEvents, setCalendarEvents] =
    useState<CalendarEvent[]>(loadCalendarEvents);

  // Tasks with a valid due date and no event get one.
  useEffect(() => {
    setCalendarEvents((currentEvents) =>
      createCalendarEventsFromTasks(tasks, currentEvents)
    );
  }, [tasks]);

  // Persist whenever calendar events change.
  useEffect(() => {
    saveCalendarEvents(calendarEvents);
  }, [calendarEvents]);

  return (
    <CalendarPage
      tasks={tasks}
      calendarEvents={calendarEvents}
      onCreateTask={onCreateTask}
      onDeleteTask={onDeleteTask}
      onEditTask={onEditTask}
      onChecklistChange={onChecklistChange}
    />
  );
}


export default App;


// 2026-12-08: a Business page opened from Student/Personal (an old
// link or bookmark) offers to switch instead of showing the page.
function BusinessOnly({ children }: { children: ReactNode }) {
  const [mode, setMode] = useWorkspaceMode();

  if (mode === "business") {
    return <>{children}</>;
  }

  return (
    <div className="glass-panel" style={{ padding: "24px", maxWidth: "460px" }}>
      <h2>This is part of Teams</h2>
      <p style={{ margin: "8px 0 16px", color: "var(--text-muted)" }}>
        Invoices, payroll, bills and the budget are in Teams, for a business. Your
        notebooks, tasks and calendar stay the same.
      </p>
      <button className="btn-primary" onClick={() => setMode("business")}>
        Switch to Teams
      </button>
    </div>
  );
}

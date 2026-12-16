// ======================================================
// pageHelpContent.tsx
// ------------------------------------------------------
// Single source of truth for the help text that appears
// in two places:
//   1. The full Help page (HelpPage.tsx), under each
//      section (Congruence, Journey, Notebook).
//   2. The contextual (?) help popup shown in the
//      toolbar, which reuses the exact same content for
//      whichever page the user is currently on.
//
// Keying this by route means the popup can look up
// "what does the Help page say about this page" without
// duplicating any copy. If the wording ever changes here,
// both places update together.
//
// Only routes with a real counterpart section on the Help
// page belong in this map. Any route left out simply won't
// get a (?) button — see ContextHelpButton.tsx.
// ======================================================
import type { ReactNode } from "react";

export interface PageHelpEntry {
  // Matches the corresponding <section id="..."> on HelpPage,
  // used for anchor consistency, not for navigation.
  anchorId: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  body: ReactNode;
}

const congruenceBody: ReactNode = (
  <>
    <p>
      Congruence is the alignment between the work you're doing and the energy you
      actually have for it. Rather than showing you one big, undifferentiated task
      list, it groups and surfaces tasks based on your current mindset, so what you
      see always fits how you're feeling right now.
    </p>

    <div className="help-subsection">
      <h3>How it works</h3>
      <ol className="help-steps">
        <li>
          <span className="help-step-index">1</span>
          <span>Open Congruence and choose the mood that matches how you're showing up today.</span>
        </li>
        <li>
          <span className="help-step-index">2</span>
          <span>BetterEveryDay surfaces the tasks that suit that mindset, and the background theme shifts to match.</span>
        </li>
        <li>
          <span className="help-step-index">3</span>
          <span>Work from that filtered list until you're ready to switch moods. You can pick a new one any time.</span>
        </li>
      </ol>
    </div>

    <div className="help-subsection">
      <h3>The three moods</h3>
      <div className="help-mood-cards">
        <div className="help-mood-card help-mood-focus">
          <span className="help-mood-icon">🎯</span>
          <h4>Focused</h4>
          <p>For deep work and high-concentration tasks that need your full attention.</p>
        </div>
        <div className="help-mood-card help-mood-planning">
          <span className="help-mood-icon">🗂️</span>
          <h4>Planning</h4>
          <p>For organizing, scheduling, and preparing future work before you dive in.</p>
        </div>
        <div className="help-mood-card help-mood-recharge">
          <span className="help-mood-icon">🌙</span>
          <h4>Recharge</h4>
          <p>For low-energy moments, breaks, or lighter tasks that don't need deep focus.</p>
        </div>
      </div>
    </div>

    <div className="help-callout help-callout-tip">
      <span className="help-callout-icon">💡</span>
      <div className="help-callout-body">
        <strong className="help-callout-title">Revisit your mood as your day changes</strong>
        <div className="help-callout-text">
          <p>
            Your energy isn't fixed from morning to night, so your task list shouldn't be
            either. Jumping back into Congruence to re-pick your mood whenever your focus
            shifts keeps you working on the right thing at the right time, instead of
            forcing deep work when you're running low on energy.
          </p>
        </div>
      </div>
    </div>
  </>
);

const journeyBody: ReactNode = (
  <>
    <p>
      A Journey is a dedicated space for a longer-running project or goal. Each Journey
      gets its own notebook, so the plan, the notes, and the history of everything you've
      worked on for that project live in one place instead of scattered across separate
      tasks and pages.
    </p>

    <div className="help-subsection">
      <h3>Starting a session</h3>
      <p>
        Work inside a Journey happens in timed <strong>sessions</strong>, and each session
        follows a clear path from start to finish:
      </p>
      <ol className="help-steps">
        <li>
          <span className="help-step-index">1</span>
          <span>
            From the Journey page, select <strong>+ New Journey</strong> (or an existing
            one), then choose or create a page for the work you're about to do.
          </span>
        </li>
        <li>
          <span className="help-step-index">2</span>
          <span>
            Click <strong>Plan Session</strong> and fill in the reason for the session,
            your planned duration in minutes, the mood you'll be working in, and a goal
            for what you want to accomplish.
          </span>
        </li>
        <li>
          <span className="help-step-index">3</span>
          <span>
            When you're ready to begin, click <strong>Start Session</strong>. This is the
            moment Journey records as the actual start time.
          </span>
        </li>
        <li>
          <span className="help-step-index">4</span>
          <span>
            When you're done, click <strong>End Session</strong>. Journey records the end
            time and calculates exactly how long the session actually took.
          </span>
        </li>
      </ol>
    </div>

    <div className="help-subsection">
      <h3>Planned time vs. actual time</h3>
      <p>
        Every session keeps both numbers side by side: the <strong>planned duration</strong>{" "}
        you set before starting, and the <strong>actual duration</strong> Journey measures
        from your real start and end times. Once a session is completed, its overview panel
        shows both figures together along with the full timeline (created, started, and
        ended timestamps), so it's easy to see at a glance whether a task ran short, long,
        or right on schedule.
      </p>
      <p>
        Zoom out to the Journey Overview and you'll also find running totals for the whole
        project: total sessions, completed sessions, total time logged, and how many days
        the Journey has been alive. There's also an optional Journey Plan where you can set
        a purpose and a target number of sessions per week to work towards.
      </p>
    </div>

    <div className="help-callout help-callout-tip">
      <span className="help-callout-icon">💡</span>
      <div className="help-callout-body">
        <strong className="help-callout-title">Use Journey to get better at estimating your own time</strong>
        <div className="help-callout-text">
          <p>
            The gap between planned and actual duration is the most useful number Journey gives
            you. The first few sessions on a new kind of task might run over or under, and
            that's expected. Keep logging sessions and comparing the two numbers, and your
            planning estimates will get sharper with every session. Make Journey a regular
            habit, not a one-off, and it'll pay off over time.
          </p>
        </div>
      </div>
    </div>

    <div className="help-callout help-callout-note">
      <span className="help-callout-icon">📌</span>
      <div className="help-callout-body">
        <strong className="help-callout-title">Sessions live on pages</strong>
        <div className="help-callout-text">
          <p>
            A session is always tied to a specific page inside the Journey's notebook, so you
            need a page selected before <strong>Plan Session</strong> becomes available.{" "}
            <strong>Edit Session</strong> lets you adjust the plan later, and the action
            buttons disable themselves automatically to match the session's current stage:
            Planning, Active, or Completed.
          </p>
        </div>
      </div>
    </div>
  </>
);

const notebookBody: ReactNode = (
  <>
    <p>
      The Notebook is where free-form writing happens. Notebooks contain pages, and each
      page is built out of individual <strong>blocks</strong>, small self-contained
      pieces of content that can be mixed and rearranged as you write.
    </p>

    <div className="help-subsection">
      <h3>Block types</h3>
      <div className="help-block-grid">
        <div className="help-block-card">
          <span className="help-block-icon">📝</span>
          <h4>Text</h4>
          <p>A plain paragraph of text. This is the default block you start typing into.</p>
        </div>
        <div className="help-block-card">
          <span className="help-block-icon">🔠</span>
          <h4>Heading</h4>
          <p>A larger, bold line for titling a section of the page.</p>
        </div>
        <div className="help-block-card">
          <span className="help-block-icon">•</span>
          <h4>List</h4>
          <p>A bulleted list. Press Enter within it to add another bullet on a new line.</p>
        </div>
        <div className="help-block-card">
          <span className="help-block-icon">━</span>
          <h4>Divider</h4>
          <p>A horizontal rule that visually separates two parts of a page.</p>
        </div>
        <div className="help-block-card">
          <span className="help-block-icon">✅</span>
          <h4>Task</h4>
          <p>An embedded, live task card. Edit or complete the task right from the page.</p>
        </div>
      </div>
    </div>

    <div className="help-subsection">
      <h3>Creating and converting blocks</h3>
      <p>
        Every block has a small <strong>+</strong> button beside it. Click it, or type{" "}
        <span className="help-kbd">/</span> at the start of a block, to open the block
        menu, then pick <strong>Heading</strong>, <strong>List</strong>,{" "}
        <strong>Divider</strong>, or <strong>Text</strong> to convert the current block on
        the fly. Keep typing after the slash to filter the menu down to the command you
        want.
      </p>
      <p>
        Task blocks work a little differently: use the <strong>+ Create New Task</strong>{" "}
        {/* 2026-12-03: button renamed from "+ Add Task Block" */}
        or <strong>+ Add Task</strong> buttons at the top of a notebook page to insert
        a live task card, rather than the slash menu.
      </p>
    </div>

    <div className="help-subsection">
      <h3>Shortcuts</h3>
      <div className="help-shortcut-list">
        <div className="help-shortcut-row">
          <span className="help-kbd">Shift</span>
          <span className="help-shortcut-plus">+</span>
          <span className="help-kbd">Enter</span>
          <span className="help-shortcut-desc">Create a new block right after this one.</span>
        </div>
        <div className="help-shortcut-row">
          <span className="help-kbd">Backspace</span>
          <span className="help-shortcut-desc">On an empty block, deletes that block.</span>
        </div>
        <div className="help-shortcut-row">
          <span className="help-kbd">/</span>
          <span className="help-shortcut-desc">Opens the block menu to convert or insert a block.</span>
        </div>
        <div className="help-shortcut-row">
          <span className="help-kbd">Click below content</span>
          <span className="help-shortcut-desc">Clicking anywhere in the empty space of a page adds a new block at the end.</span>
        </div>
      </div>
    </div>

    <div className="help-callout help-callout-warning">
      <span className="help-callout-icon">⚠️</span>
      <div className="help-callout-body">
        <strong className="help-callout-title">Dividers don't respond to Backspace</strong>
        <div className="help-callout-text">
          <p>
            A Divider has no text to delete, so Backspace won't remove it. Hover over a divider
            instead and use the small <strong>✕</strong> button that appears to delete it.
            You'll be asked to confirm before it's removed.
          </p>
        </div>
      </div>
    </div>
  </>
);

// ======================================================
// 2026-12-11: help for every page, not only Congruence,
// Journey and Notebook. Plain first-draft wording for Shaq
// to tweak. Same emoji icons and styling as the original help.
// ======================================================

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="help-steps">
      {items.map((item, index) => (
        <li key={index}>
          <span className="help-step-index">{index + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="help-subsection">
      <h3>{title}</h3>
      {children}
    </div>
  );
}


const dashboardBody: ReactNode = (
  <>
    <p>The Dashboard is your home page: what's due today, the next seven days, the pages you worked on last and your journeys.</p>
    <Part title="Getting around">
      <Steps items={[
        "The folder tabs across the top open every page. They slide away when you scroll down and come back when you scroll up.",
        "The X on the tabs takes them off that page. They're back when you open another page, or turn them off everywhere in Settings > Appearance > Page tabs.",
        "Take the tour from the card at the bottom to see how the pieces connect.",
      ]} />
    </Part>
  </>
);

const tasksBody: ReactNode = (
  <>
    <p>Every task you have, in one list. A task has a title, a due date, a checklist, notes, a mood and a priority.</p>
    <Part title="Working with tasks">
      <Steps items={[
        "Create a task here, or on any notebook page with Create New Task or by typing /task.",
        "A task on a page is the same task you see here and on the Calendar. Tick a step in one place and it's ticked everywhere.",
        "Unfinished tasks carry forward to today, so nothing quietly disappears.",
      ]} />
    </Part>
  </>
);

const calendarBody: ReactNode = (
  <>
    <p>Your tasks on the day they're due. Pick a day to see everything on it.</p>
    <Part title="Hour by hour">
      <p>Click a day you've already picked (or "See it hour by hour") to open it by the hour: All day, then 12 AM to 11 PM. Click an hour to add words, a checklist, a reminder or a task there.</p>
    </Part>
    <Part title="In Business mode">
      <p>The Calendar also shows your group's meetings in the group's colour, with the time and a join link. A meeting for one team only shows for the people in that team.</p>
    </Part>
  </>
);

const nodesBody: ReactNode = (
  <>
    <p>A node is a topic. Pages on the same node show up together, wherever they live.</p>
    <Part title="Making and connecting nodes">
      <Steps items={[
        "On any page, type [[ and a name, like [[Piano]]. The page joins that node.",
        "Use + Create New Node, + Add Node or + Add Subnode at the top of a page.",
        "Give a node a parent (Music is the parent of Piano) or mark two nodes as related.",
        "Switch to Graph view to see everything you know and how it connects.",
      ]} />
    </Part>
    <Part title="Sharing">
      <p>Nodes start private. Publish one and it shows in Community, where others can read the public pages on it.</p>
    </Part>
  </>
);

// 2026-12-16 (Shaq): a still copy of the toolbar's ? button, for help text.
function HelpMark() {
  return (
    <span className="help-mark" aria-label="the ? button" role="img">?</span>
  );
}

const communityBody: ReactNode = (
  <>
    <p>Community is where open groups, public pages, and nodes live, plus the Feedback Board where you tell us what to fix and build next.</p>
    {/* 2026-12-16 (Shaq): show what the per-page help button looks like. */}
    <p>Every page has its own help. Press the <HelpMark /> button in the top right-hand corner of the toolbar, or go to Help in the sidebar.</p>
    <Part title="The sections">
      <Steps items={[
        "Open groups: groups anyone can find and join.",
        "Feedback Board: post an idea or a problem, reply, and like what you agree with.",
        "Knowledge Nodes: every public node and its pages, as a list or a graph.",
      ]} />
    </Part>
    <p>Nothing of yours shows here until you publish it.</p>
  </>
);

const hubBody: ReactNode = (
  <>
    <p>The Hub is the front page of your company or group. You can set meetings, see a 30-day view of your budget, invoices, and more.</p>
    <Part title="A company or a group">
      <p>A company keeps track of pay, bills, budget and invoices. A group, like a study group or a job-search circle, is about people: members, small teams and meetings. Pick one under "What this is for". You can switch any money page back on at any time.</p>
    </Part>
    <Part title="Meetings">
      <Steps items={[
        "Choose + Plan a meeting and give it a title, a day, a start time and a length.",
        "Pick who it's for: everyone, or one team.",
        "Add a place or a link. A link shows as \"Join link\" on everyone's Calendar.",
        "The person who planned it, the owner and anyone who can edit the team can change or cancel it.",
      ]} />
    </Part>
  </>
);

const teamBody: ReactNode = (
  <>
    <p>One page for your team: talk first, and the members beside it.</p>
    <Part title="Talk">
      <p>Write to everyone, or to one small team you're in. Pages and tasks shared with the team sit under the talk, with their own comments.</p>
    </Part>
    <Part title="Members and tiers">
      <p>Add members by @username or email; they join when they accept. Each tier has a rank (1 is the top) and an access level for each area: None, Add only, View or Edit. Higher tiers manage lower ones.</p>
    </Part>
    <Part title="Small teams">
      <Steps items={[
        "Press + New team, pick an icon and give it a name.",
        "Pick anyone you want to add, or skip and add them later.",
        "Plan meetings just for that team from the Hub, and talk in its own space.",
      ]} />
    </Part>
  </>
);

const teamsBody: ReactNode = (
  <>
    <p>Your teams across BetterEveryDay: the ones you're in, invites waiting for you, and invites you sent. Talking, sharing and the members of a team are on its Team page in Business.</p>
    <Part title="Inviting people">
      <Steps items={[
        "Invite by @username (the main way) or by any email address.",
        "They see the invite here and accept it to join at the tier you picked.",
        "Pick your own @username in your profile so people can find you.",
      ]} />
    </Part>
  </>
);

const payrollBody: ReactNode = (
  <>
    <p>Payroll tracks who gets paid, how much and when. It doesn't send money.</p>
    <Steps items={[
      "Turn on payroll for a person on the Team page and set their pay and how often.",
      "Coming pay dates show here and on the Hub, and count against the month's money.",
    ]} />
  </>
);

const billsBody: ReactNode = (
  <>
    <p>Bills you need to pay, with due dates, and totals for each month by category.</p>
    <Steps items={[
      "Add a bill with who it's to, the amount and the due date.",
      "Press Mark paid when it's done. It keeps the due date and the day it was paid.",
      "People with Add only access can add bills but not see the list.",
    ]} />
  </>
);

const budgetBody: ReactNode = (
  <>
    <p>How much you plan to spend each month, how much you have, and what's left.</p>
    <Steps items={[
      "Set the money on hand and your monthly income.",
      "Add budget lines by category. Unspent money carries over.",
      "Recurring payments and anything outside the budget show in their own rows.",
    ]} />
  </>
);

const invoicesBody: ReactNode = (
  <>
    <p>Make an invoice, fill in the lines, and export it as a PDF to send.</p>
  </>
);

const tourBody: ReactNode = (
  <>
    <p>A short guide to BetterEveryDay, made from the app's own pages, blocks and nodes. Click any blue name to follow it, tick the checklists as you go, switch to Graph view to see how the pieces connect, and read What's New for the latest changes. <a href="#/help/guide">Open the guide</a>.</p>
  </>
);

// ── Route → help section map ────────────────────────────────────────────────
// Keys are lowercased pathnames. Only pages with a genuine counterpart
// section on the Help page appear here.
export const pageHelpContent: Record<string, PageHelpEntry> = {
  "/dashboard": { anchorId: "dashboard", icon: "🏠", title: "Dashboard", subtitle: "Your home page: today, this week and where you left off", body: dashboardBody },
  "/task": { anchorId: "tasks", icon: "✅", title: "Task List", subtitle: "Every task, with checklists and due dates", body: tasksBody },
  "/calendar": { anchorId: "calendar", icon: "📅", title: "Calendar", subtitle: "Tasks and meetings, day by day", body: calendarBody },
  "/nodes": { anchorId: "nodes", icon: "🕸️", title: "My Nodes", subtitle: "Topics that tie your pages together", body: nodesBody },
  "/community": { anchorId: "community", icon: "👥", title: "Community", subtitle: "Open groups, the Feedback Board and Knowledge Nodes", body: communityBody },
  "/help/guide": { anchorId: "tour", icon: "✨", title: "BetterEveryDay guide", subtitle: "How the app fits together, and what's new", body: tourBody },
  "/teams": { anchorId: "teams", icon: "🤝", title: "Teams", subtitle: "Your teams and invites", body: teamsBody },
  "/business": { anchorId: "hub", icon: "💼", title: "Hub", subtitle: "Your company or group: meetings and what it's for", body: hubBody },
  "/business/team": { anchorId: "team", icon: "👥", title: "Team", subtitle: "Talk, members, tiers and small teams", body: teamBody },
  "/business/payroll": { anchorId: "payroll", icon: "💵", title: "Payroll", subtitle: "Who gets paid, how much and when", body: payrollBody },
  "/business/bills": { anchorId: "bills", icon: "🧾", title: "Bills", subtitle: "What's due and what's paid", body: billsBody },
  "/business/budget": { anchorId: "budget", icon: "🐷", title: "Budget", subtitle: "Plan the month's money", body: budgetBody },
  "/invoice": { anchorId: "invoices", icon: "📄", title: "Invoices", subtitle: "Make and export invoices", body: invoicesBody },
  "/congruence": {
    anchorId: "congruence",
    icon: "🧭",
    title: "Congruence",
    subtitle: "Match your work to your current mindset",
    body: congruenceBody,
  },
  "/journey": {
    anchorId: "journey",
    icon: "🚀",
    title: "Journey",
    subtitle: "Track a project from planning through to completion",
    body: journeyBody,
  },
  "/notebook": {
    anchorId: "notebook",
    icon: "📓",
    title: "Notebook",
    subtitle: "A block-based editor for notes, lists, and structure",
    body: notebookBody,
  },
};

// Looks up help content for a given pathname, case-insensitively, and
// ignoring any trailing slash so "/journey/" still matches "/journey".
export function getPageHelp(pathname: string): PageHelpEntry | undefined {
  const normalized = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (pageHelpContent[normalized]) return pageHelpContent[normalized];
  // 2026-12-11: deeper pages (/nodes/<id>, /community/nodes/...) use the
  // closest page above them that has help.
  const parts = normalized.split("/");
  for (let end = parts.length - 1; end > 1; end--) {
    const entry = pageHelpContent[parts.slice(0, end).join("/")];
    if (entry) return entry;
  }
  return undefined;
}

// 2026-12-11: the order the Help page lists them in.
export const HELP_ORDER = [
  "/dashboard", "/task", "/calendar", "/congruence", "/notebook", "/journey", "/nodes",
  "/community", "/help/guide", "/teams",
  "/business", "/business/team", "/business/payroll", "/business/bills", "/business/budget", "/invoice",
];

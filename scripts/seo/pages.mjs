// ======================================================
// scripts/seo/pages.mjs         (added 2026-12-12)
// ------------------------------------------------------
// The words on the public feature pages that search engines
// and AI agents read (bettereveryday.study/features/... and
// /business/...). The app itself lives after "#", which
// crawlers skip, so these plain HTML pages are what gets
// found when someone searches for a feature.
//
// Edit the copy here, then run `npm run seo` to rebuild
// public/features, public/business, sitemap.xml and llms.txt.
//
// Fields:
//   slug     part of the address (/features/<slug>/)
//   name     the feature's name, used in the title and heading
//   title    browser/search title (keep under ~60 characters)
//   summary  search snippet (keep under ~155 characters)
//   intro    first paragraph
//   sections [{ heading, paragraphs?, steps? }]
//   connects how the feature ties into the rest of the app
//   appRoute where "Open it in the app" goes (#/<route>)
// ======================================================

export const SITE = {
  origin: "https://bettereveryday.study",
  name: "BetterEveryDay",
  tagline: "Reduce the friction between ideas and action.",
  description:
    "BetterEveryDay is a personal and business productivity ecosystem: a free personal workspace for notes, tasks and your calendar, plus a Team Hub and Business Hub for the people you work with. Open source.",
  author: "Shaquille Codrington",
  github: "https://github.com/ShaquilleCodrington/BetterEveryDay",
  // 2026-12-14: date the public pages last changed. Goes into sitemap.xml
  // <lastmod>. Bump it when you edit the copy in this file.
  updated: "2026-12-14",
  // 2026-12-14: 1200x630 picture shown when a page is shared (public/social-card.png).
  image: "https://bettereveryday.study/social-card.png",
  // 2026-12-14: official profiles. Search engines and AI agents use these to
  // tell this BetterEveryDay apart from other "Better Every Day" brands.
  sameAs: [
    "https://github.com/ShaquilleCodrington/BetterEveryDay",
    "https://www.instagram.com/betterreverrydayy",
    "https://www.tiktok.com/@betterreverrydayy",
  ],
  founderProfile: "https://www.linkedin.com/in/shaquillecodrington/",
};

// 2026-12-14: questions people (and AI assistants) ask about BetterEveryDay.
// Shown on the home page, /features/ and /about/, and marked up as FAQPage.
// Keep every answer true to what the app does today.
export const FAQ = [
  {
    q: "What is BetterEveryDay?",
    a: "BetterEveryDay is a personal and business productivity ecosystem. You get a free personal workspace for notes, tasks and your calendar, plus a Team Hub and Business Hub for the people you work with, on one account. It is open source.",
  },
  {
    q: "Is BetterEveryDay free?",
    a: "Yes. BetterEveryDay is free during beta. You sign up at bettereveryday.study and use it in your browser.",
  },
  {
    q: "Is BetterEveryDay open source?",
    a: "Yes. The code is public on GitHub under the AGPL-3.0 license.",
  },
  {
    q: "Does BetterEveryDay work on a phone?",
    a: "Yes. BetterEveryDay is a web app, so it runs in the browser on a computer, tablet or phone.",
  },
  {
    q: "Can a one-person business use BetterEveryDay?",
    a: "Yes. A business can be one person. Business mode gives you a hub, a budget, bills and invoices, while your personal tasks and calendar stay on the personal side of the same account.",
  },
  {
    q: "Does BetterEveryDay pay employees?",
    a: "No. Payroll in BetterEveryDay tracks who gets paid, how much and when. It does not move money.",
  },
  {
    q: "Who makes BetterEveryDay?",
    a: "BetterEveryDay is built by Shaquille Codrington, an independent developer. It is not affiliated with other products or brands that use the words Better Every Day.",
  },
];

// 2026-12-14: /about/ page. Who builds the app and what it is, in plain words,
// so search engines and AI agents can describe it correctly.
export const ABOUT = {
  slug: "about",
  name: "About BetterEveryDay",
  title: "About BetterEveryDay: who builds it and why | BetterEveryDay",
  summary:
    "BetterEveryDay is a personal and business productivity ecosystem, with notes, tasks, calendar and a Business Hub, built by independent developer Shaquille Codrington.",
  intro:
    "BetterEveryDay was born from the frustration of juggling several subscriptions, working around missing features, and carrying your information from one app to another. It brings those tools together so your work keeps moving.",
  sections: [
    {
      heading: "What it is",
      paragraphs: [
        "BetterEveryDay (bettereveryday.study) is a web app with two sides on one account. The personal side holds your tasks, notebook, calendar and journeys. The business side is a hub for a company or group, with team tiers, meetings, payroll tracking, bills, budget and invoices.",
      ],
    },
    {
      heading: "Who builds it",
      paragraphs: [
        "BetterEveryDay is designed and built by Shaquille Codrington, an independent developer. Feedback from the people who use it decides what gets fixed and built next, through the Feedback Board in the Community.",
      ],
    },
    {
      heading: "Open source",
      paragraphs: [
        "The code is public on GitHub under the AGPL-3.0 license. It is built with React, TypeScript, Vite and Firebase.",
      ],
    },
    {
      heading: "Not the same as other Better Every Day brands",
      paragraphs: [
        "Many products use the words Better Every Day. This one is the app at bettereveryday.study, and it is not affiliated with the others.",
      ],
    },
  ],
  connectsHeading: "Get started",
  connects:
    "Start with the feature list, or open the app and try it free. Your personal side and your group's side live on the same account.",
  appRoute: "dashboard",
};

// The one idea every page comes back to.
export const TOGETHER =
  "BetterEveryDay is one account with two sides. The personal side (tasks, notebook, calendar, journeys) is where you get your own work done. The business side (a hub for your company or group, team tiers, meetings and money) is where people work together. A meeting your group plans lands on your own calendar, and the tasks you plan for the group sit next to your own. Each side makes the other more useful, so you don't need a second app for the team.";

export const PERSONAL = [
  {
    slug: "congruence",
    name: "Congruence",
    title: "Congruence: tasks that match your energy | BetterEveryDay",
    summary:
      "Pick Focus, Planning or Recharge and BetterEveryDay shows the tasks that fit your mindset, with a workspace colour that matches it.",
    intro:
      "Congruence is the alignment of who you are, who you want to be, and what you do every day. Instead of one long task list, it shows you the work that fits the energy you actually have right now.",
    sections: [
      {
        heading: "Three workspace states",
        paragraphs: [
          "Focus is for deep work and turns the workspace a calm blue. Planning is for organising and scheduling and uses an energising orange. Recharge is for low-energy moments and lighter tasks, in a deep green.",
          "What you see shapes how you feel about your work, so every background can be changed in Appearance settings.",
        ],
      },
      {
        heading: "How it works",
        steps: [
          "Open Congruence and pick the state that matches how you're showing up today.",
          "BetterEveryDay brings forward the tasks that suit that state, and the background shifts to match.",
          "Work from that list, and switch states whenever your energy changes.",
        ],
      },
    ],
    connects:
      "Congruence reads the same tasks as your Task List, Calendar and notebook pages, so a task you add anywhere can show up here at the right moment.",
    appRoute: "congruence",
  },
  {
    slug: "task-list",
    name: "Task List",
    title: "Task list with checklists and due dates | BetterEveryDay",
    summary:
      "Every task in one list, with checklists, due dates, notes, mood and priority. Unfinished tasks carry forward so nothing disappears.",
    intro:
      "The Task List holds every task you have in one place. A task has a title, a due date, a checklist, notes, a mood and a priority.",
    sections: [
      {
        heading: "Working with tasks",
        steps: [
          "Create a task from the Task List, or on any notebook page with Create New Task or by typing /task.",
          "A task on a page is the same task you see in the list and on the Calendar. Tick a step in one place and it's ticked everywhere.",
          "Unfinished tasks carry forward to today, so nothing quietly disappears.",
        ],
      },
    ],
    connects:
      "Tasks feed Congruence, the Calendar and your Journeys. In Business mode the same task cards sit beside your group's meetings and plans.",
    appRoute: "task",
  },
  {
    slug: "calendar",
    name: "Calendar",
    title: "Calendar for tasks and team meetings | BetterEveryDay",
    summary:
      "Plan your day, week and month. See your tasks on the day they're due, plus your group's meetings with join links, in one calendar.",
    intro:
      "Plan your day, week, month and life. The Calendar shows your tasks on the day they're due. Pick a day to see everything on it.",
    sections: [
      {
        heading: "Tasks over time",
        paragraphs: [
          "Tasks remember when they were created, when they're due and when they were finished. Anything you don't finish rolls over, so overdue work stays in sight, and you can look back at your progress over time.",
        ],
      },
      {
        heading: "Meetings from your group",
        paragraphs: [
          "In Business mode the Calendar also shows your group's meetings in the group's colour, with the time and a join link. A meeting planned for one team only shows for the people in that team.",
        ],
      },
    ],
    connects:
      "Your personal tasks and your team's meetings share one calendar, so you plan your own time around what the group needs.",
    appRoute: "calendar",
  },
  {
    slug: "notebook",
    name: "Notebook",
    title: "Block-based notebook with tasks inside | BetterEveryDay",
    summary:
      "A block-based notebook for notes, lists and structure. Type /task to drop a real task into any page, and link pages with [[nodes]].",
    intro:
      "The Notebook is where free-form writing happens. Notebooks hold pages, and each page is built from blocks: text, headings, lists, checklists, dividers and tasks that you can mix and rearrange.",
    sections: [
      {
        heading: "Tasks inside your notes",
        paragraphs: [
          "Type /task or press Create New Task on a page and the task lives right there in your notes. It's the same task as in your Task List and Calendar, so ticking it on the page ticks it everywhere.",
        ],
      },
      {
        heading: "Pages that connect",
        paragraphs: [
          "Type [[ and a name, like [[Piano]], and the page joins that node. Pages on the same topic come together wherever they live.",
        ],
      },
    ],
    connects:
      "Notes, tasks and nodes are one system. A study note can hold its to-dos, and a team's meeting notes can hold the actions that come out of them.",
    appRoute: "notebook",
  },
  {
    slug: "nodes",
    name: "Knowledge Nodes",
    title: "Knowledge nodes and graph view for your notes | BetterEveryDay",
    summary:
      "Turn topics into nodes that tie your pages together, see everything you know in a graph, and publish a node to share it.",
    intro:
      "A node is a topic. Pages on the same node show up together, wherever they live, and Graph view shows everything you know and how it connects.",
    sections: [
      {
        heading: "Making and connecting nodes",
        steps: [
          "On any page, type [[ and a name, like [[Piano]]. The page joins that node.",
          "Use Create New Node, Add Node or Add Subnode at the top of a page.",
          "Give a node a parent (Music is the parent of Piano) or mark two nodes as related.",
          "Switch to Graph view to see how it all connects.",
        ],
      },
      {
        heading: "Sharing",
        paragraphs: [
          "Nodes start private. Publish one and it shows in the Community, where others can read the public pages on it.",
        ],
      },
    ],
    connects:
      "Nodes work across your personal pages and your group's pages, so knowledge a team builds up stays organised by topic.",
    appRoute: "nodes",
  },
  {
    slug: "journeys",
    name: "Journeys",
    title: "Journeys: track a goal from start to finish | BetterEveryDay",
    summary:
      "Turn a goal or project into a plan with its own notebook, timed work sessions and reminders, and follow your progress to the end.",
    intro:
      "A Journey is a space for a longer project or goal. Each Journey has its own notebook, so the plan, the notes and the history of your work live in one place.",
    sections: [
      {
        heading: "Sessions",
        paragraphs: [
          "Work inside a Journey happens in timed sessions. Over time you see how long things really take, which makes you better at estimating your own time.",
        ],
      },
    ],
    connects:
      "Journeys are built from the same task cards and pages as the rest of the app, so a project's tasks also show on your Calendar and in Congruence.",
    appRoute: "journey",
  },
  {
    slug: "community",
    name: "Community",
    title: "Community, public notes and feedback board | BetterEveryDay",
    summary:
      "Read public pages and nodes, take the BetterEveryDay tour, and tell us what to fix and build next on the Feedback Board.",
    intro:
      "The Community is where public pages and nodes live, along with the Feedback Board where you tell us what to fix and build next. The people in it shape what BetterEveryDay becomes.",
    sections: [
      {
        heading: "The sections",
        steps: [
          "BetterEveryDay: a short tour of the app, a graph of how it connects, and What's New.",
          "Feedback Board: post an idea or a problem, reply, and like what you agree with.",
          "Knowledge Nodes: every public node and its pages, as a list or a graph.",
          "Open groups: groups anyone can find and ask to join.",
        ],
      },
    ],
    connects:
      "Nothing of yours shows in the Community until you publish it. Open groups are the doorway from the Community into the business side.",
    appRoute: "community/bettereveryday",
  },
  {
    slug: "open-groups",
    name: "Open Groups",
    title: "Open groups: find a study or job-search group | BetterEveryDay",
    summary:
      "Browse groups that are open to join, like study groups and job-search circles, and join one to share meetings, teams and plans.",
    intro:
      "Open groups are groups that anyone can find in the Community and join, like a study group, a job-search circle or a creator collective.",
    sections: [
      {
        heading: "How joining works",
        steps: [
          "Browse open groups without an account to see what each one is for.",
          "Create a free account and join the group you want.",
          "You get the group's meetings on your Calendar and can be added to its small teams.",
        ],
      },
    ],
    connects:
      "An open group runs on the business side (hub, tiers, teams, meetings) while every member keeps their own personal tasks and notes.",
    appRoute: "community/groups",
  },
];

export const BUSINESS_OVERVIEW = {
  slug: "",
  name: "Business mode",
  title: "Business mode: team and money hub for small groups | BetterEveryDay",
  summary:
    "Switch BetterEveryDay to Business mode for a hub with team tiers, small teams, meetings, payroll, bills, budget and invoices, on the same account.",
  intro:
    "Business mode switches the focus of BetterEveryDay from your own work to your group's. It's the same account and the same tasks and notes, with a hub for your company or group on top.",
  sections: [
    {
      heading: "A company or a group",
      paragraphs: [
        "A company keeps track of pay, bills, budget and invoices. A group, like a study group or a job-search circle, is about people: members, small teams and meetings. Pick one under \"What this is for\" and switch any money page back on at any time.",
      ],
    },
  ],
  connects: TOGETHER,
  appRoute: "business",
};

export const BUSINESS = [
  {
    slug: "hub",
    name: "Business Hub and Meetings",
    title: "Business hub and team meetings | BetterEveryDay",
    summary:
      "The front page of your company or group: what's coming up, meetings for everyone or one team, and join links that land on everyone's calendar.",
    intro:
      "The Hub is the front page of your company or group: what's coming up, meetings, and the settings for what it's for.",
    sections: [
      {
        heading: "Meetings",
        steps: [
          "Choose Plan a meeting and give it a title, a day, a start time and a length.",
          "Pick who it's for: everyone, or one team.",
          "Add a place or a link. A link shows as \"Join link\" on everyone's Calendar.",
          "The person who planned it, the owner and anyone who can edit the team can change or cancel it.",
        ],
      },
    ],
    connects:
      "Meetings you plan here appear on each member's personal Calendar, right next to their own tasks.",
    appRoute: "business",
  },
  {
    slug: "team",
    name: "Team, Tiers and Small Teams",
    title: "Team roles, access tiers and small teams | BetterEveryDay",
    summary:
      "Invite people by @username or email, give each tier its own access to every area, and split your group into small teams.",
    intro:
      "Everyone in your company or group, the tiers that decide what each person can do, and the small teams inside it.",
    sections: [
      {
        heading: "Tiers",
        paragraphs: [
          "Each tier has a rank (1 is the top) and an access level for each area: None, Add only, View or Edit. Higher tiers manage lower ones.",
        ],
      },
      {
        heading: "Small teams and invites",
        steps: [
          "Make a team, like Interview Practice or Marketing, and add people to it. A person can be in more than one team.",
          "Invite people by @username or by any email address. They accept from their Teams page.",
          "Plan meetings just for one team from the Hub.",
        ],
      },
    ],
    connects:
      "Every member keeps their own personal workspace, so joining a team adds to their day instead of replacing their tools.",
    appRoute: "business/team",
  },
  {
    slug: "payroll",
    name: "Payroll Tracking",
    title: "Simple payroll tracking for small teams | BetterEveryDay",
    summary:
      "Track who gets paid, how much and when. Upcoming pay dates show on the Hub and count against the month's money.",
    intro:
      "Payroll tracks who gets paid, how much and when. It doesn't send money; it keeps the plan clear.",
    sections: [
      {
        heading: "How it works",
        steps: [
          "Turn on payroll for a person on the Team page and set their pay and how often.",
          "Coming pay dates show on Payroll and the Hub, and count against the month's budget.",
        ],
      },
    ],
    connects: "Payroll feeds the Budget, so the month's money always includes what you owe your people.",
    appRoute: "business/payroll",
  },
  {
    slug: "bills",
    name: "Bills",
    title: "Bill tracker with due dates and paid dates | BetterEveryDay",
    summary:
      "List the bills you need to pay with due dates, mark them paid, and see monthly totals by category.",
    intro: "Bills you need to pay, with due dates, and totals for each month by category.",
    sections: [
      {
        heading: "How it works",
        steps: [
          "Add a bill with who it's to, the amount and the due date.",
          "Press Mark paid when it's done. It keeps the due date and the day it was paid.",
          "People with Add only access can add bills without seeing the whole list.",
        ],
      },
    ],
    connects: "Bills count toward the Budget, and their due dates sit alongside the rest of your plans.",
    appRoute: "business/bills",
  },
  {
    slug: "budget",
    name: "Budget",
    title: "Monthly budget planner for small businesses | BetterEveryDay",
    summary:
      "Set money on hand and monthly income, plan budget lines by category, and see what's left. Unspent money carries over.",
    intro: "How much you plan to spend each month, how much you have, and what's left.",
    sections: [
      {
        heading: "How it works",
        steps: [
          "Set the money on hand and your monthly income.",
          "Add budget lines by category. Unspent money carries over.",
          "Recurring payments, payroll and anything outside the budget show in their own rows.",
        ],
      },
    ],
    connects: "Payroll and Bills feed the Budget, so the numbers stay current without double entry.",
    appRoute: "business/budget",
  },
  {
    slug: "invoices",
    name: "Invoices",
    title: "Free invoice maker with PDF export | BetterEveryDay",
    summary: "Make an invoice, fill in the lines, and export it as a PDF to send to your client.",
    intro: "Make an invoice, fill in the lines, and export it as a PDF to send.",
    sections: [],
    connects: "Invoices live in the same business hub as your team, bills and budget.",
    appRoute: "invoice",
  },
];

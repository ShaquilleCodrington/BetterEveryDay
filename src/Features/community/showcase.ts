// ======================================================
// showcase.ts                   (added 2026-12-10)
// ------------------------------------------------------
// BetterEveryDay's own public pages: a tour of the app made
// out of the app's own parts (nodes, pages, links, a task).
// It ships with the app, so every visitor sees it, signed in
// or not, and nothing is written to Firestore.
//
// Shown at /help/guide (2026-12-16, moved from Community). It is kept apart from
// the synced community copy on purpose, so these nodes never
// mix into anyone's own [[ ]] links or My Nodes graph.
//
// To add a page: add one entry to PAGES. [[Title]] in any
// text links to the page with that title, and the links,
// backlinks and graph lines are worked out from that.
// To add a release: add one entry to RELEASES (newest first).
// ======================================================

import type { Task } from "../../Data/tasks";
import type {
    Block,
    KnowledgeLink,
    KnowledgeMention,
    KnowledgeNode,
    KnowledgeNodePage,
    PageBundle,
} from "../notes/types";
import { bracketTitles } from "../notes/storage/knowledgeStorage";
import type { CommunityData } from "./storage/communityStorage";

export const SHOWCASE_OWNER = "bettereveryday";
// 2026-12-16 (Shaq): the guide moved from Community to Help.
export const SHOWCASE_PATH = "/help/guide";
const STAMP = "2026-12-10T00:00:00.000Z";

// h = heading, p = text, l = list (one item per line),
// c = checklist, hr = divider, task = the example task card.
type Piece =
    | ["h" | "p", string]
    | ["l" | "c", string[]]
    | ["hr"]
    | ["task"];

interface ShowcasePage {
    slug: string;
    title: string;
    // One line for the overview list.
    blurb: string;
    hue: number;
    // The page this one sits under (child-of). Missing = the top.
    parent?: string;
    related?: string[];
    pieces: Piece[];
}

// Newest first. Plain words: what changed for the person using it.
const RELEASES: { title: string; items: string[] }[] = [
    {
        title: "Latest update",
        items: [
            "Business mode now works for groups, not only companies. Pick \"A group\" and payroll, bills, budget and invoices step aside.",
            "Meetings: plan one for everyone or for one team, and it shows on everyone's Calendar with the time and a join link.",
            "Small teams inside a group. Put people in a team and plan meetings just for them.",
            "The toolbar slides away when you scroll down and comes back when you scroll up.",
            "Pasting keeps bold, italic and underline, and takes on the page's own font and size. Ctrl+Shift+V pastes plain text.",
            "Naming a task you add with /task works again: the title box gets the cursor.",
            "Blue buttons are back in light mode.",
            "This guide, and this What's New page.",
        ],
    },
    {
        title: "December 9, 2026",
        items: [
            "Personal and Business modes, with one switch at the top of the sidebar.",
            "Business Hub, Payroll, Bills, Budget, Invoices and Team, with tiers that decide who can see and change what.",
            "Invite people by @username or email. Teams page shows your teams and the invites waiting for you.",
            "The Dashboard is now a home page: today, this week, recent pages and journeys.",
            "Light mode, folder tabs across the top of each page, and saves whenever you change pages or close the app.",
        ],
    },
    {
        title: "December 3 and 4, 2026",
        items: [
            "Editor update: right-click formatting, undo and redo, and smoother blocks.",
            "Journey screens tidied up, plus Research and Invoice improvements.",
            "Nodes and task blocks are quicker to work with.",
        ],
    },
    {
        title: "November 29 and 30, 2026",
        items: [
            "Knowledge nodes: type [[Name]] on any page to connect it to a topic.",
            "Graph view of your nodes, and Community, where public pages and nodes live.",
            "Fixes from the first think-aloud tests.",
        ],
    },
];

const PAGES: ShowcasePage[] = [
    {
        slug: "start",
        title: "BetterEveryDay",
        blurb: "What the app is for, and how the pieces connect.",
        hue: 210,
        pieces: [
            ["h", "One place to plan, learn and work with people"],
            ["p", "BetterEveryDay is built around a simple idea: the things you do every day should connect to the things you are trying to become. Your notes, your tasks and your long goals live in one place, and they point at each other."],
            ["p", "Every page in this guide is a real BetterEveryDay page on a real node. Click any blue name to follow the link, or open the graph above to see how they connect."],
            ["h", "The pieces"],
            ["l", [
                "[[Notebook]]: pages for anything you write",
                "[[Tasks]]: things to do, with checklists and due dates",
                "[[Calendar]]: your tasks and meetings by day",
                "[[Journey]]: a long goal, split into sessions",
                "[[Nodes]]: topics that tie pages together",
                "[[Community]]: pages people choose to share",
                "[[Groups and Teams]]: people working together",
            ]],
            ["h", "Start here"],
            ["c", [
                "Open the Notebook and read the Start Here page",
                "Tick one item on a task",
                "Type [[ and a topic on a page to make your first node",
                "Look at [[What's New]] to see what changed lately",
            ]],
        ],
    },
    // 2026-12-16 (Shaq): the guide is a set of trees, not one web.
    // BetterEveryDay > Features > each feature; BetterEveryDay > Community >
    // What's New. Related lines only join things that really work together.
    {
        slug: "features",
        title: "Features",
        blurb: "Everything BetterEveryDay can do, one page each.",
        hue: 230,
        parent: "start",
        pieces: [
            ["p", "Each feature has its own page here. They are all children of this one, so in the graph they sit together as one tree."],
            ["l", [
                "[[Notebook]]: pages for anything you write",
                "[[Tasks]]: things to do, with checklists and due dates",
                "[[Calendar]]: your tasks, reminders and meetings, day by day and hour by hour",
                "[[Journey]]: a long goal, split into sessions",
                "[[Nodes]]: topics that tie pages together",
                "[[Groups and Teams]]: people working together",
            ]],
        ],
    },
    {
        slug: "notebook",
        title: "Notebook",
        blurb: "Folders, notebooks and pages made of blocks.",
        hue: 30,
        parent: "features",
        related: ["journey", "tasks"],
        pieces: [
            ["p", "A notebook holds pages, and a page is made of blocks: text, headings, lists, checklists, dividers and tasks. Type / on an empty line to pick a block."],
            ["h", "What makes a page useful"],
            ["l", [
                "Put a task right on the page with /task. It is the same task you see in [[Tasks]] and on the [[Calendar]].",
                "Type [[ and a name to connect the page to a topic. That is a node: see [[Nodes]].",
                "Publish a page when you want others to read it in [[Community]].",
            ]],
            ["p", "Every [[Journey]] has its own notebook, so session notes stay with the goal they belong to."],
        ],
    },
    {
        slug: "tasks",
        title: "Tasks",
        blurb: "Checklists, due dates and moods, on pages and on the calendar.",
        hue: 140,
        parent: "features",
        related: ["calendar", "journey"],
        pieces: [
            ["p", "A task has a title, a due date, a checklist and notes. The mood says what kind of energy it needs: Focus for hard thinking, Recharge for things that refill you."],
            ["p", "Here is a task card, the same way it looks on a page:"],
            ["task"],
            ["p", "Tasks you don't finish carry forward, so nothing quietly disappears. Each one shows on the [[Calendar]] on its due day, and on the page you made it from in the [[Notebook]]."],
        ],
    },
    {
        slug: "calendar",
        title: "Calendar",
        blurb: "Tasks and meetings, day by day.",
        hue: 190,
        parent: "features",
        related: ["groups"],
        pieces: [
            ["p", "The Calendar shows your [[Tasks]] on the day they are due. Pick a day to see everything on it."],
            ["p", "In Business mode it also shows your group's meetings, in the group's own colour, with the time and a join link. A meeting for one team only shows for the people in that team. See [[Groups and Teams]]."],
        ],
    },
    {
        slug: "journey",
        title: "Journey",
        blurb: "A long goal with a purpose and a weekly rhythm.",
        hue: 270,
        parent: "features",
        pieces: [
            ["p", "A journey is for something that takes weeks or months: learning an instrument, building a portfolio, getting a job. You write down why it matters and how many sessions a week you will give it."],
            ["h", "How a journey runs"],
            ["l", [
                "A roadmap page says where you are going",
                "Each session gets a page in the journey's own [[Notebook]]",
                "Session pages hold the [[Tasks]] for that day",
                "Tag the pages with a node so they show up together in [[Nodes]]",
            ]],
        ],
    },
    {
        slug: "nodes",
        title: "Nodes",
        blurb: "Topics that connect pages across notebooks.",
        hue: 320,
        parent: "features",
        related: ["community"],
        pieces: [
            ["p", "A node is a topic. Type [[Piano]] on a page and the page joins the Piano node, wherever it lives. Open the node and you see every page about Piano, from every notebook and journey."],
            ["h", "Nodes connect to each other"],
            ["l", [
                "Parent and child: Music is the parent of Piano",
                "Related: Piano is related to Practice Habits",
                "The graph view draws all of it, so you can see what you know",
            ]],
            ["p", "This guide is built the same way. BetterEveryDay is the parent node, and [[Notebook]], [[Tasks]] and the rest are its children. Make a node public and it shows in [[Community]] for others to build on."],
        ],
    },
    {
        slug: "community",
        title: "Community",
        blurb: "Open groups, the Feedback Board and Knowledge Nodes.",
        hue: 50,
        parent: "start",
        pieces: [
            ["p", "Everything is private until you publish it. When you do, the page shows in Community under its [[Nodes]], and other people can read it and link to it."],
            ["p", "The Feedback Board is where you tell us what to fix and what to build next. A lot of [[What's New]] came straight from there."],
        ],
    },
    {
        slug: "groups",
        title: "Groups and Teams",
        blurb: "Business mode for companies, clubs and communities.",
        hue: 0,
        parent: "features",
        pieces: [
            ["p", "Switch to Business mode to work with other people. A company gets payroll, bills, budget and invoices. A group, like a study group or a job-search circle, gets just what it needs: members, small teams and meetings."],
            ["h", "Set up a group in a few minutes"],
            ["c", [
                "Switch to Business, then choose \"A group\" on the Group Hub",
                "Invite people by @username or email",
                "Make small teams and put people in them",
                "Plan a meeting for everyone or for one team",
                "Everyone sees it on their [[Calendar]]",
            ]],
            ["p", "Tiers decide who can change what. You can switch any money page back on later."],
        ],
    },
    {
        slug: "whats-new",
        title: "What's New",
        blurb: "Every update, newest first.",
        hue: 100,
        parent: "community",
        pieces: RELEASES.flatMap(release => [
            ["h", release.title] as Piece,
            ["l", release.items] as Piece,
        ]),
    },
];

// The example task on the Tasks page.
const EXAMPLE_TASK: Task = {
    id: "showcase-task",
    userId: SHOWCASE_OWNER,
    createdAt: STAMP,
    updatedAt: STAMP,
    completedAt: null,
    title: "Apply to three jobs this week",
    notes: "Bring one question about your applications to Thursday's check-in.",
    completed: false,
    mood: "Focused",
    status: "In Progress",
    priority: "High",
    dueDate: "Friday",
    checklist: [
        { id: "showcase-c1", text: "Update the resume headline", checked: true },
        { id: "showcase-c2", text: "Find three roles that fit", checked: true },
        { id: "showcase-c3", text: "Write one cover letter, reuse the best parts", checked: false },
        { id: "showcase-c4", text: "Send all three", checked: false },
    ],
};

const pageId = (slug: string) => `showcase-page-${slug}`;
const nodeId = (slug: string) => `showcase-node-${slug}`;
const record = (id: string) => ({
    id, userId: SHOWCASE_OWNER, visibility: "public" as const, createdAt: STAMP, updatedAt: STAMP,
});

function toBlocks(page: ShowcasePage): Block[] {
    const pid = pageId(page.slug);
    return page.pieces.map((piece, index): Block => {
        const base = { id: `${pid}-b${index + 1}`, pageId: pid, createdAt: STAMP, updatedAt: STAMP };
        switch (piece[0]) {
            case "h": return { ...base, type: "heading", content: piece[1] };
            case "p": return { ...base, type: "text", content: piece[1] };
            case "l": return { ...base, type: "list", content: piece[1].join("\n") };
            case "c": return {
                ...base, type: "checklist",
                content: piece[1].map((text, n) => ({ id: `${base.id}-${n}`, text, checked: false })),
            };
            case "hr": return { ...base, type: "divider", content: null };
            case "task": return { ...base, type: "task", content: { taskId: EXAMPLE_TASK.id } };
        }
    });
}

function build(): CommunityData {
    const nodes: KnowledgeNode[] = PAGES.map(page => ({
        ...record(nodeId(page.slug)), title: page.title, aliases: [],
        // 2026-12-16 (Shaq): no colour of its own; each generation has one
        // colour (blue, green, orange) so the generations read at a glance.
    }));
    const byTitle = new Map(nodes.map(node => [node.title.toLowerCase(), node] as const));

    const links: KnowledgeLink[] = PAGES.flatMap(page => [
        ...(page.parent
            ? [{ ...record(`showcase-link-${page.slug}-parent`), kind: "child-of" as const,
                fromNodeId: nodeId(page.slug), toNodeId: nodeId(page.parent) }]
            : []),
        ...(page.related ?? [])
            // One line per pair (2026-12-16: listed on either page).
            .filter(other => page.slug < other || !PAGES.find(p => p.slug === other)?.related?.includes(page.slug))
            .map(other => ({ ...record(`showcase-link-${page.slug}-${other}`), kind: "related" as const,
                fromNodeId: nodeId(page.slug), toNodeId: nodeId(other) })),
    ]);

    const pages: PageBundle[] = PAGES.map(page => {
        const blocks = toBlocks(page);
        return {
            id: pageId(page.slug),
            userId: SHOWCASE_OWNER,
            page: {
                id: pageId(page.slug), notebookId: "showcase", createdAt: STAMP, updatedAt: STAMP,
                title: page.title, blockIds: blocks.map(block => block.id),
                userId: SHOWCASE_OWNER, visibility: "public", contentType: "knowledge",
            },
            blocks,
            tasks: page.pieces.some(piece => piece[0] === "task") ? [EXAMPLE_TASK] : [],
        };
    });

    const nodePages: KnowledgeNodePage[] = PAGES.map(page => ({
        ...record(`showcase-np-${page.slug}`), nodeId: nodeId(page.slug), pageId: pageId(page.slug),
    }));

    const mentions: KnowledgeMention[] = pages.flatMap(bundle =>
        bundle.blocks.flatMap(block => bracketTitles(block).flatMap(title => {
            const node = byTitle.get(title.toLowerCase());
            return node
                ? [{ ...record(`showcase-m-${block.id}-${node.id}`), nodeId: node.id, pageId: bundle.id, blockId: block.id }]
                : [];
        })));

    return { nodes, links, nodePages, mentions, pages };
}

export const SHOWCASE: CommunityData = build();

// Overview list, in tour order.
export const SHOWCASE_LIST = PAGES.map(page => ({
    slug: page.slug, title: page.title, blurb: page.blurb, hue: page.hue,
}));

export const showcasePagePath = (slug: string) => `${SHOWCASE_PATH}/${slug}`;

// Node and page IDs map back to the slug in the address.
export function showcaseSlug(id: string): string | null {
    const match = /^showcase-(?:page|node)-(.+)$/.exec(id);
    return match ? match[1] : null;
}

export function showcaseBundle(slug: string): PageBundle | null {
    return SHOWCASE.pages.find(bundle => bundle.id === pageId(slug)) ?? null;
}

// Newest release title, for the "What's new" card.
export const LATEST_RELEASE = RELEASES[0];

// ======================================================
// ★★★★★ CHANGED 11/09/2026 ★★★★★ — NEW FILE.
// defaultContent.ts
// ------------------------------------------------------
// All default starter content lives here.
//
// Each default has its own persistent flag in localStorage, kept per
// user. A flag is set only after the content is confirmed in storage.
// If creation fails part way the flag stays unset and the next load
// tries again; fixed IDs and "add only what's missing" saves mean a
// retry never creates a duplicate.
//
// After creation these are ordinary BetterEveryDay objects: the user can
// edit or delete them and they are never recreated.
//
// Defaults are stamped with an old updatedAt on purpose. The same default
// gets created on every device with the same fixed ID, and a sync keeps
// whichever copy has the newer updatedAt. With an old stamp, a real edit
// always wins over a freshly created default.
//
// ★★★★★ CHANGED 11/10/2026 ★★★★★ — DEFAULTS_VERSION is part of every flag
// key AND every fixed ID. Bumping it re-runs every default for every
// user and creates a brand-new set of objects. The new IDs matter: a
// deleted ID is never brought back by a sync, so reusing an ID that was
// deleted would not work. Older copies are left alone; the user can
// delete them.
// ======================================================
import { addTask, loadTasks } from "./taskStorage";
import type { Task } from "./tasks";
import type { ChecklistItem } from "../Components/Checklist";
import { createCalendarDate } from "../Features/Calendar/calendar";
import {
    createNotebook,
    createPage,
} from "../Features/notes/utils/NotesFactory";
import {
    loadNotebookFolders,
    saveNotebookFolders,
    loadNotebooks,
    saveNotebooks,
    loadPages,
    savePages,
    loadBlocks,
    saveBlocks,
} from "../Features/notes/storage/notebookStorage";
import type {
    Block,
    CheckBlock,
    DividerBlock,
    HeadingBlock,
    ListBlock,
    Notebook,
    NotebookFolder,
    Page,
    TaskBlock,
    TextBlock,
} from "../Features/notes/types";
// ★★★★★ CHANGED 11/10/2026 ★★★★★ — JourneyFolder type and folder
// storage added to the Journey imports.
import type { Journey, JourneyFolder } from "../Features/journey/types";
import { createJourney } from "../Features/journey/Utils/JourneyFactory";
import {
    loadJourneys,
    saveJourneys,
    loadJourneyFolders,
    saveJourneyFolders,
} from "../Features/journey/Storage/journeyStorage";
import {
    getPlanByJourneyId,
    setPlan,
} from "../Features/journey/Plan/journeyPlan";
import type { JourneyPlan } from "../Features/journey/Plan/journeyPlan";
// 2026-12-10: starter nodes.
import type {
    KnowledgeLink,
    KnowledgeMention,
    KnowledgeNode,
    KnowledgeNodePage,
} from "../Features/notes/types";
import {
    bracketTitles,
    loadLinks,
    loadMentions,
    loadNodePages,
    loadNodes,
    refreshNotebookNodes,
    saveLinks,
    saveMentions,
    saveNodePages,
    saveNodes,
} from "../Features/notes/storage/knowledgeStorage";

// ------------------------------------------------------
// Values to confirm against the rest of the app.
// ------------------------------------------------------
const RECHARGE_MOOD = "Recharge";
const FOCUS_MOOD = "Focused";
const NEW_TASK_STATUS = "Not Started";
const DEFAULT_PRIORITY = "Medium";

// Old on purpose (see the note at the top of the file).
const DEFAULT_UPDATED_AT = "2026-01-01T00:00:00.000Z";

// ★★★★★ CHANGED 11/10/2026 ★★★★★ — NEW: goes into every flag key and
// every fixed ID. Change this value to run every default again, for
// everyone, with fresh IDs.
const DEFAULTS_VERSION = "r3";

// ======================================================
// Shared helpers
// ======================================================

function getUserKey(userId: string | null): string {
    return userId ?? "guest";
}

// ★★★★★ CHANGED 11/10/2026 ★★★★★ — NEW: the user key plus the version.
// Every fixed ID is built from this, so a new version means new IDs.
function getIdKey(userId: string | null): string {
    return `${getUserKey(userId)}-${DEFAULTS_VERSION}`;
}

// ★★★★★ CHANGED 11/10/2026 ★★★★★ — Flag key now includes DEFAULTS_VERSION.
function getFlagKey(
    userId: string | null,
    defaultName: string
): string {
    return `defaultInitialized:${getUserKey(userId)}:${defaultName}:${DEFAULTS_VERSION}`;
}

// Default tasks are due tomorrow, so they show up on the calendar the
// next day instead of on the day they were created. If they are not
// worked on, the existing carry-forward moves them along.
function getTomorrowCalendarDate(): string {
    const tomorrow = new Date();

    tomorrow.setDate(tomorrow.getDate() + 1);

    return createCalendarDate(tomorrow);
}

// Saves only the items that are not already in storage.
// Items that exist (edited or not) are never overwritten.
function saveMissingBy<T>(
    load: () => T[],
    save: (items: T[]) => void,
    additions: T[],
    getId: (item: T) => string
): void {
    const existing = load();
    const haveIds = new Set(existing.map(getId));

    const fresh = additions.filter(item => !haveIds.has(getId(item)));

    if (fresh.length > 0) {
        save([...existing, ...fresh]);
    }
}

function saveMissing<T extends { id: string }>(
    load: () => T[],
    save: (items: T[]) => void,
    additions: T[]
): void {
    saveMissingBy(load, save, additions, item => item.id);
}

// ======================================================
// Default task cards: creator and initializer
// ======================================================

interface DefaultTaskSpec {
    id: string;
    title: string;
    notes: string;
    mood: string;
    checklistItems: string[];
}

function createChecklistItem(text: string): ChecklistItem {
    return {
        id: crypto.randomUUID(),
        text,
        checked: false,
    };
}

function createDefaultTask(
    userId: string | null,
    spec: DefaultTaskSpec
): Task {
    return {
        id: spec.id,
        userId,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
        completedAt: null,

        title: spec.title,
        notes: spec.notes,
        completed: false,
        mood: spec.mood,
        status: NEW_TASK_STATUS,
        priority: DEFAULT_PRIORITY,
        dueDate: getTomorrowCalendarDate(),

        checklist: spec.checklistItems.map(createChecklistItem),
    };
}

// Creates one default task once per user.
// Never throws, so a problem here can't stop the app from loading.
function initializeDefaultTask(
    userId: string | null,
    flagName: string,
    spec: DefaultTaskSpec
): void {
    const flagKey =
        getFlagKey(userId, flagName);

    if (localStorage.getItem(flagKey) === "true") {
        return;
    }

    try {
        // The task may already exist if an earlier run was interrupted
        // after saving but before setting the flag.
        if (!loadTasks().some(task => task.id === spec.id)) {
            addTask(
                createDefaultTask(userId, spec)
            );
        }

        // Confirm it is really in storage before marking success.
        if (!loadTasks().some(task => task.id === spec.id)) {
            throw new Error("Default task was not found after saving.");
        }

        localStorage.setItem(flagKey, "true");
    } catch (error) {
        console.error(
            `[defaults] Default task "${flagName}" failed, will retry on the next load:`,
            error
        );
    }
}

// ======================================================
// Default notebook content: creators
// ------------------------------------------------------
// Generic on purpose, so any experience can reuse them.
// ======================================================

// There is no folder factory in NotesFactory, so it is built here.
export function createDefaultFolder(
    id: string,
    title: string,
    userId: string | null
): NotebookFolder {
    return {
        id,
        title,
        userId,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

// folderId is optional: a Journey's notebook does not live in a folder.
export function createDefaultNotebook(
    id: string,
    title: string,
    userId: string | null,
    folderId: string | undefined,
    pageIds: string[]
): Notebook {
    const notebook =
        createNotebook(title, userId);

    return {
        ...notebook,
        id,
        ...(folderId !== undefined ? { folderId } : {}),
        pageIds,
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

// createPage also makes an empty starter block. The default page lists its
// own blocks instead, so that one is discarded.
export function createDefaultPage(
    id: string,
    notebookId: string,
    title: string,
    blockIds: string[],
    // 2026-11-28
    userId: string | null
): Page {
    const { page } =
        // 2026-11-28
        createPage(notebookId, userId, title);

    return {
        ...page,
        id,
        blockIds,
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

export function createDefaultHeadingBlock(
    id: string,
    pageId: string,
    content: string
): HeadingBlock {
    return {
        id,
        pageId,
        type: "heading",
        content,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

export function createDefaultTextBlock(
    id: string,
    pageId: string,
    content: string
): TextBlock {
    return {
        id,
        pageId,
        type: "text",
        content,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

// One list block, one bullet per line. No trailing line break, which
// would add an empty extra bullet.
// Keep items short: a wrapped item throws the bullet column out of line.
export function createDefaultListBlock(
    id: string,
    pageId: string,
    items: string[]
): ListBlock {
    return {
        id,
        pageId,
        type: "list",
        content: items.join("\n"),
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

// 2026-12-10: a checklist block, one unticked item per entry.
export function createDefaultChecklistBlock(
    id: string,
    pageId: string,
    items: string[],
    // 2026-12-16 (Shaq): a checklist's first line is its title.
    title?: string
): CheckBlock {
    const lines = items.map((text, index) => ({
        id: `${id}-item-${index + 1}`,
        text,
        checked: false,
    }));
    return {
        id,
        pageId,
        type: "checklist",
        content: title ? [{ id: `${id}-title`, text: title, checked: false, heading: true }, ...lines] : lines,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

export function createDefaultDividerBlock(
    id: string,
    pageId: string
): DividerBlock {
    return {
        id,
        pageId,
        type: "divider",
        content: null,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

// A task block only points at a task; the task itself lives with the
// other tasks and shows up on the page through this link.
export function createDefaultTaskBlock(
    id: string,
    pageId: string,
    taskId: string
): TaskBlock {
    return {
        id,
        pageId,
        type: "task",
        content: { taskId },
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

// ======================================================
// Default notebook content: one notebook > page, optionally in a folder
// ======================================================

interface NotebookExperience {
    // Journey notebooks have no notebook folder (the Journey itself
    // lives in a Journey folder).
    folder?: { id: string; title: string };
    notebookId: string;
    notebookTitle: string;
    // ★★★★★ CHANGED 11/10/2026 ★★★★★ — NEW, optional: a notebook that was
    // already built elsewhere (the Journey's, from createJourney). When
    // present it is saved as is instead of building a new one.
    notebook?: Notebook;
    pageId: string;
    pageTitle: string;
    // Already carries its fixed IDs and its pageId.
    blocks: Block[];
}

type BlockMaker = (id: string, pageId: string) => Block;

// Gives each block a stable ID from its position on the page.
function buildBlocks(
    pageId: string,
    makers: BlockMaker[]
): Block[] {
    return makers.map((make, index) =>
        make(`${pageId}-block-${index + 1}`, pageId)
    );
}

// True only when the folder (if any), notebook, page and every block the
// page lists are really in storage.
// ★★★★★ CHANGED 11/10/2026 ★★★★★ — Also checks the notebook really
// points at its folder.
function isExperienceInStorage(
    experience: NotebookExperience
): boolean {
    const folder = experience.folder;

    const hasFolder =
        folder === undefined ||
        loadNotebookFolders().some(item => item.id === folder.id);

    const notebook =
        loadNotebooks().find(
            item => item.id === experience.notebookId
        );

    const inFolder =
        folder === undefined ||
        notebook?.folderId === folder.id;

    const page =
        loadPages().find(
            item => item.id === experience.pageId
        );

    const storedBlocks = loadBlocks();

    return (
        hasFolder &&
        notebook !== undefined &&
        inFolder &&
        notebook.pageIds.includes(experience.pageId) &&
        page !== undefined &&
        experience.blocks.every(block =>
            storedBlocks.some(stored => stored.id === block.id)
        )
    );
}

// Saves the folder (if any), notebook, page and blocks. Only what is
// missing is added.
function saveNotebookExperience(
    userId: string | null,
    experience: NotebookExperience
): void {
    if (experience.folder) {
        saveMissing(
            loadNotebookFolders,
            saveNotebookFolders,
            [
                createDefaultFolder(
                    experience.folder.id,
                    experience.folder.title,
                    userId
                ),
            ]
        );
    }

    // The notebook already lists the page, so a notebook is never saved
    // without it, even if a later step is interrupted.
    saveMissing(
        loadNotebooks,
        saveNotebooks,
        [
            experience.notebook ??
                createDefaultNotebook(
                    experience.notebookId,
                    experience.notebookTitle,
                    userId,
                    experience.folder?.id,
                    [experience.pageId]
                ),
        ]
    );

    saveMissing(
        loadPages,
        savePages,
        [
            createDefaultPage(
                experience.pageId,
                experience.notebookId,
                experience.pageTitle,
                // 2026-11-28
                experience.blocks.map(block => block.id),
                userId
            ),
        ]
    );

    saveMissing(
        loadBlocks,
        saveBlocks,
        experience.blocks
    );
}

// Creates one notebook experience once per user.
// Never throws, so a problem here can't stop the app from loading.
function initializeNotebookExperience(
    userId: string | null,
    flagName: string,
    experience: NotebookExperience
): void {
    const flagKey =
        getFlagKey(userId, flagName);

    if (localStorage.getItem(flagKey) === "true") {
        return;
    }

    try {
        saveNotebookExperience(userId, experience);

        // Confirm everything is really in storage before marking success.
        if (!isExperienceInStorage(experience)) {
            throw new Error(
                `Default "${flagName}" notebook was not found after saving.`
            );
        }

        localStorage.setItem(flagKey, "true");
    } catch (error) {
        console.error(
            `[defaults] Default notebook "${flagName}" failed, will retry on the next load:`,
            error
        );
    }
}

// ======================================================
// Default 1 — Recharge > Learning a Hobby > Piano
// ======================================================

// Exported so the Piano page's task block can point at it.
export function getDefaultPianoDayOneTaskId(
    userId: string | null
): string {
    return `default-recharge-piano-day-one-${getIdKey(userId)}`;
}

export function initializeDefaultRecharge(
    userId: string | null
): void {
    initializeDefaultTask(
        userId,
        "recharge",
        {
            id: getDefaultPianoDayOneTaskId(userId),
            // 2026-12-10: concrete steps a beginner can do in 15 minutes.
            title: "Piano — Day 1: Find your way around the keys",
            notes: "15 minutes is enough. Tick each step as you go, then write one line on the page about how it felt.",
            mood: RECHARGE_MOOD,
            checklistItems: [
                "Find middle C (the white key just left of the two black keys, near the middle)",
                "Name the white keys out loud: C D E F G A B",
                "Right hand on C, fingers 1 to 5 on C D E F G. Play up and down 5 times, slowly",
                "Play the C major scale with the right hand",
                "Write one line under \"Practice log\" about how it felt",
            ],
        }
    );
}

function createPianoExperience(
    userId: string | null
): NotebookExperience {
    const user = getIdKey(userId);
    const pageId = `default-hobby-piano-day-one-page-${user}`;

    return {
        folder: {
            id: `default-hobby-folder-${user}`,
            title: "Learning a Hobby",
        },
        notebookId: `default-hobby-piano-notebook-${user}`,
        notebookTitle: "Piano",
        pageId,
        // 2026-12-10: a page that shows what a page can hold: a goal,
        // the day's task, a practice log you tick, and a node link.
        pageTitle: "Piano — Week 1",
        blocks: buildBlocks(pageId, [
            (id, page) =>
                createDefaultHeadingBlock(id, page, "This week's goal"),
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Play a short tune with your right hand by Sunday. Fifteen minutes a day is plenty. This page is on the [[Piano]] node, so every Piano page you write later shows up together in My Nodes."
                ),
            (id, page) =>
                createDefaultHeadingBlock(id, page, "Today"),
            (id, page) =>
                createDefaultTaskBlock(
                    id,
                    page,
                    getDefaultPianoDayOneTaskId(userId)
                ),
            (id, page) =>
                createDefaultDividerBlock(id, page),
            (id, page) =>
                createDefaultHeadingBlock(id, page, "Practice log"),
            (id, page) =>
                createDefaultChecklistBlock(id, page, [
                    "Day 1: the keys and the C position",
                    "Day 2: C major scale, right hand",
                    "Day 3: first five notes of Ode to Joy",
                    "Day 4: the whole tune, slowly",
                    "Day 5: play it for someone",
                ], "This week"),
            (id, page) =>
                createDefaultHeadingBlock(id, page, "What I noticed"),
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "What felt easy? What tripped you up? What will you try tomorrow?"
                ),
        ]),
    };
}

export function initializeDefaultHobbyNotebook(
    userId: string | null
): void {
    initializeNotebookExperience(
        userId,
        "hobby-notebook",
        createPianoExperience(userId)
    );
}

// ======================================================
// Default 2 — Focus > Completing an Assignment > Creating Your Content
// ======================================================

// Exported so the First Video page's task block can point at it.
export function getDefaultFirstVideoTaskId(
    userId: string | null
): string {
    return `default-focus-first-video-${getIdKey(userId)}`;
}

export function initializeDefaultFocus(
    userId: string | null
): void {
    initializeDefaultTask(
        userId,
        "focus",
        {
            id: getDefaultFirstVideoTaskId(userId),
            title: "Create Your First Video",
            notes: "Research content creation, explore available tools, learn the fundamentals, create your first video, and publish it.",
            mood: FOCUS_MOOD,
            checklistItems: [
                "Watch YouTube videos about content creation and explore styles you enjoy.",
                "Research the best free video creation and editing software.",
                "Learn the basics of your chosen software.",
                "Create your first video.",
                "Publish your video and write a caption.",
            ],
        }
    );
}

function createFirstVideoExperience(
    userId: string | null
): NotebookExperience {
    const user = getIdKey(userId);
    const pageId = `default-focus-first-video-page-${user}`;

    return {
        folder: {
            id: `default-focus-assignment-folder-${user}`,
            title: "Completing an Assignment",
        },
        notebookId: `default-focus-content-notebook-${user}`,
        notebookTitle: "Creating Your Content",
        pageId,
        pageTitle: "First Video — Content Creation Basics",
        blocks: buildBlocks(pageId, [
            // 1
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Today's Objective"
                ),
            // 2
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Learn how to create and publish your first video using accessible, free tools.\n\nExplore content styles, research available software, and develop the skills necessary to produce your first piece of content.\n\nThis page is on the [[Content Creation]] node, together with the Learn Content Creation journey."
                ),
            // 3
            (id, page) =>
                createDefaultTaskBlock(
                    id,
                    page,
                    getDefaultFirstVideoTaskId(userId)
                ),
            // 4
            (id, page) =>
                createDefaultDividerBlock(id, page),
            // 5
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Research & Content Discovery"
                ),
            // 6
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Use this section to explore the content creation process.\n\nConsider:"
                ),
            // 7 — one list block, one bullet per line.
            (id, page) =>
                createDefaultListBlock(
                    id,
                    page,
                    [
                        "Types of videos you enjoy watching",
                        "What makes certain creators interesting",
                        "Free software for recording and editing",
                        "Tools you can use without a subscription",
                        "Equipment you already have available",
                    ]
                ),
            // 8
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "The goal is to research before committing to a particular tool or workflow."
                ),
            // 9
            (id, page) =>
                createDefaultDividerBlock(id, page),
            // 10
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Notes & What You Learned"
                ),
            // 11
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "What content styles interested you the most?\n\nWhat software did you discover, and what makes it useful?\n\nWhat techniques or skills did you learn that you can apply?\n"
                ),
            // 12
            (id, page) =>
                createDefaultDividerBlock(id, page),
            // 13
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Thoughts Before Leaving"
                ),
            // 14
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "What did you accomplish today?\n\nWhat challenged you or surprised you?\n\nWhat do you want to accomplish in your next session?\n"
                ),
        ]),
    };
}

export function initializeDefaultAssignmentNotebook(
    userId: string | null
): void {
    initializeNotebookExperience(
        userId,
        "assignment-notebook",
        createFirstVideoExperience(userId)
    );
}

// ======================================================
// Default 3 — Journey: Learn Content Creation
// ------------------------------------------------------
// A Journey owns exactly one notebook (see createJourney). The plan holds
// the purpose and the sessions per week. The two-session structure and
// the long-term progression live on a Roadmap page in the Journey's
// notebook, because the plan has no place for them.
//
// ★★★★★ CHANGED 11/10/2026 ★★★★★ — The Journey and its notebook both
// come from one createJourney call, so they have the same shape as ones
// the user creates. Only the IDs (and the notebook's title and page
// list) are swapped for the fixed ones. Journey.notebookId is the link.
// The Journey is also placed in a Journey folder (Journey.folderId).
// ======================================================

function getContentJourneyIds(userId: string | null) {
    const user = getIdKey(userId);

    return {
        folderId: `default-focus-journey-folder-${user}`,
        journeyId: `default-focus-content-journey-${user}`,
        notebookId: `default-focus-content-journey-notebook-${user}`,
        pageId: `default-focus-content-journey-roadmap-${user}`,
    };
}

function createContentJourneyExperience(
    userId: string | null,
    notebook?: Notebook
): NotebookExperience {
    const ids = getContentJourneyIds(userId);

    return {
        notebookId: ids.notebookId,
        notebookTitle: "Learn Content Creation",
        notebook,
        pageId: ids.pageId,
        pageTitle: "Journey Roadmap",
        blocks: buildBlocks(ids.pageId, [
            // 1
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Journey Roadmap"
                ),
            // 2
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Work on this journey twice each week. Use one session to learn and one to create, and let each session build on the last. Add a page for each session in this journey's notebook and put [[Content Creation]] on it, so they all show on that node."
                ),
            // 3
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Session 1 — Learn & Explore"
                ),
            // 4
            (id, page) =>
                createDefaultListBlock(
                    id,
                    page,
                    [
                        "Research content creation techniques",
                        "Study examples from creators",
                        "Explore available software",
                        "Learn new skills",
                        "Record your discoveries",
                    ]
                ),
            // 5
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Session 2 — Create & Apply"
                ),
            // 6
            (id, page) =>
                createDefaultListBlock(
                    id,
                    page,
                    [
                        "Apply what you learned",
                        "Practice using the software",
                        "Create or improve content",
                        "Publish when ready",
                        "Reflect on the results",
                    ]
                ),
            // 7
            (id, page) =>
                createDefaultDividerBlock(id, page),
            // 8
            (id, page) =>
                createDefaultHeadingBlock(
                    id,
                    page,
                    "Long-Term Progression"
                ),
            // 9
            (id, page) =>
                createDefaultListBlock(
                    id,
                    page,
                    [
                        "Understanding content creation",
                        "Learning video editing software",
                        "Developing scripting and storytelling",
                        "Producing videos consistently",
                        "Improving presentation and quality",
                        "Analyzing feedback and engagement",
                        "Building a repeatable creation workflow",
                    ]
                ),
        ]),
    };
}

// ★★★★★ CHANGED 11/10/2026 ★★★★★ — NEW: there is no Journey folder
// factory, so it is built here, the same way as the notebook folder.
function createDefaultJourneyFolder(
    id: string,
    title: string,
    userId: string | null
): JourneyFolder {
    return {
        id,
        title,
        userId,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

// ★★★★★ CHANGED 11/10/2026 ★★★★★ — NEW: builds the Journey and its
// notebook together from ONE createJourney call, then swaps in the fixed
// IDs. The Journey's notebookId matches the notebook's id, and the
// Journey points at its folder.
function createDefaultJourneyAndNotebook(
    userId: string | null
): { journey: Journey; notebook: Notebook } {
    const ids = getContentJourneyIds(userId);
    const made = createJourney(userId);

    const journey: Journey = {
        ...made.journey,
        journeyId: ids.journeyId,
        notebookId: ids.notebookId,
        folderId: ids.folderId,
        updatedAt: DEFAULT_UPDATED_AT,
    };

    const notebook: Notebook = {
        ...made.notebook,
        id: ids.notebookId,
        title: "Learn Content Creation",
        pageIds: [ids.pageId],
        updatedAt: DEFAULT_UPDATED_AT,
    };

    return { journey, notebook };
}

function createDefaultJourneyPlan(
    userId: string | null
): JourneyPlan {
    return {
        journeyId: getContentJourneyIds(userId).journeyId,
        purpose: "Develop the ability to plan, create, edit, and publish engaging content independently.",
        sessionsPerWeek: 2,
        createdAt: new Date().toISOString(),
    };
}

// True only when the Journey folder, the notebook experience, the Journey
// and its plan are all really in storage, and the Journey points at both
// its folder and its notebook.
function isContentJourneyInStorage(
    userId: string | null
): boolean {
    const ids = getContentJourneyIds(userId);

    return (
        loadJourneyFolders().some(
            folder => folder.id === ids.folderId
        ) &&
        isExperienceInStorage(createContentJourneyExperience(userId)) &&
        loadJourneys().some(
            journey =>
                journey.journeyId === ids.journeyId &&
                journey.notebookId === ids.notebookId &&
                journey.folderId === ids.folderId
        ) &&
        getPlanByJourneyId(ids.journeyId) !== null
    );
}

// Creates the Learn Content Creation Journey once per user.
// Never throws, so a problem here can't stop the app from loading.
export function initializeDefaultContentJourney(
    userId: string | null
): void {
    const flagKey =
        getFlagKey(userId, "content-journey");

    if (localStorage.getItem(flagKey) === "true") {
        return;
    }

    try {
        const ids = getContentJourneyIds(userId);

        const { journey, notebook } =
            createDefaultJourneyAndNotebook(userId);

        // The folder first, so the Journey never points at a folder that
        // is not there.
        saveMissing(
            loadJourneyFolders,
            saveJourneyFolders,
            [
                createDefaultJourneyFolder(
                    ids.folderId,
                    "Completing an Assignment",
                    userId
                ),
            ]
        );

        saveNotebookExperience(
            userId,
            createContentJourneyExperience(userId, notebook)
        );

        saveMissingBy(
            loadJourneys,
            saveJourneys,
            [journey],
            item => item.journeyId
        );

        // setPlan replaces an existing plan, so only create one if there
        // is none: a plan the user has edited must never be overwritten.
        if (getPlanByJourneyId(ids.journeyId) === null) {
            setPlan(createDefaultJourneyPlan(userId));
        }

        // Confirm everything is really in storage before marking success.
        if (!isContentJourneyInStorage(userId)) {
            throw new Error("Default Journey was not found after saving.");
        }

        localStorage.setItem(flagKey, "true");
    } catch (error) {
        console.error(
            "[defaults] Default Journey failed, will retry on the next load:",
            error
        );
    }
}

// ======================================================
// Default 4 — BetterEveryDay > Start Here   (2026-12-10)
// ------------------------------------------------------
// One page that shows how the parts connect, pointing at the
// other defaults and at the tour in Community.
// ======================================================

function getStartHereIds(userId: string | null) {
    const user = getIdKey(userId);
    return {
        folderId: `default-start-folder-${user}`,
        notebookId: `default-start-notebook-${user}`,
        pageId: `default-start-page-${user}`,
    };
}

function createStartHereExperience(
    userId: string | null
): NotebookExperience {
    const ids = getStartHereIds(userId);
    return {
        folder: { id: ids.folderId, title: "BetterEveryDay" },
        notebookId: ids.notebookId,
        notebookTitle: "Start Here",
        pageId: ids.pageId,
        pageTitle: "Start Here — how it all connects",
        blocks: buildBlocks(ids.pageId, [
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Welcome. Everything you see here is yours to change or delete. These starter pages are here to show how the pieces fit together."
                ),
            (id, page) =>
                createDefaultHeadingBlock(id, page, "Pages hold tasks"),
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Open Learning a Hobby > Piano. The task on that page is the same task you see in the Task List and on the Calendar. Tick a step in one place and it is ticked everywhere. Type /task on any page to add one."
                ),
            (id, page) =>
                createDefaultHeadingBlock(id, page, "Nodes tie pages together"),
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Type two square brackets and a name, like [[Piano]] or [[Content Creation]], and the page joins that topic. Both live under [[Learning]]. Open My Nodes and switch to the graph to see them connect."
                ),
            (id, page) =>
                createDefaultHeadingBlock(id, page, "Journeys are for long goals"),
            (id, page) =>
                createDefaultTextBlock(
                    id,
                    page,
                    "Learn Content Creation is a journey: a purpose, two sessions a week, and a roadmap. Each session gets its own page in the journey's notebook."
                ),
            (id, page) =>
                createDefaultHeadingBlock(id, page, "Try it"),
            (id, page) =>
                createDefaultChecklistBlock(id, page, [
                    "Tick the first step on the Piano task",
                    "Open My Nodes and look at the graph",
                    "Make a page and type [[ with a topic you care about",
                    "Take the tour: Community > BetterEveryDay",
                    "Working with others? Switch to Business and make a group",
                ], "Your first steps"),
        ]),
    };
}

export function initializeDefaultStartHere(
    userId: string | null
): void {
    initializeNotebookExperience(
        userId,
        "start-here",
        createStartHereExperience(userId)
    );
}

// ======================================================
// Default 5 — starter nodes   (2026-12-10)
// ------------------------------------------------------
// Learning > Piano and Learning > Content Creation, with the
// default pages placed on them and the [[ ]] on those pages
// recorded, so My Nodes and its graph have something to show
// on day one. Private, like every node you make.
// ======================================================

function getStarterNodeIds(userId: string | null) {
    const user = getIdKey(userId);
    return {
        learning: `default-node-learning-${user}`,
        piano: `default-node-piano-${user}`,
        content: `default-node-content-${user}`,
    };
}

function starterRecord(id: string, userId: string | null) {
    return {
        id,
        userId,
        visibility: "private" as const,
        createdAt: new Date().toISOString(),
        updatedAt: DEFAULT_UPDATED_AT,
    };
}

export function initializeDefaultNodes(
    userId: string | null
): void {
    const flagKey = getFlagKey(userId, "starter-nodes");

    if (localStorage.getItem(flagKey) === "true") {
        return;
    }

    try {
        const ids = getStarterNodeIds(userId);
        const user = getIdKey(userId);
        const node = (id: string, title: string): KnowledgeNode =>
            ({ ...starterRecord(id, userId), title, aliases: [] });

        saveMissing(loadNodes, saveNodes, [
            node(ids.learning, "Learning"),
            node(ids.piano, "Piano"),
            node(ids.content, "Content Creation"),
        ]);

        saveMissing(loadLinks, saveLinks, [
            { ...starterRecord(`default-link-piano-${user}`, userId), kind: "child-of", fromNodeId: ids.piano, toNodeId: ids.learning },
            { ...starterRecord(`default-link-content-${user}`, userId), kind: "child-of", fromNodeId: ids.content, toNodeId: ids.learning },
        ] as KnowledgeLink[]);

        // Only pages that are really there get placed on a node.
        const pageIds = new Set(loadPages().map(page => page.id));
        const placed: [string, string][] = [
            [ids.piano, `default-hobby-piano-day-one-page-${user}`],
            [ids.content, `default-focus-first-video-page-${user}`],
            [ids.content, getContentJourneyIds(userId).pageId],
        ];
        saveMissing(loadNodePages, saveNodePages, placed
            .filter(([, pageId]) => pageIds.has(pageId))
            .map(([nodeId, pageId]): KnowledgeNodePage =>
                ({ ...starterRecord(`default-np-${nodeId}-${pageId}`, userId), nodeId, pageId })));

        // Every [[ ]] written on the default pages becomes a mention.
        const byTitle = new Map([
            ["learning", ids.learning],
            ["piano", ids.piano],
            ["content creation", ids.content],
        ]);
        const mentions: KnowledgeMention[] = loadBlocks()
            .filter(block => block.id.startsWith("default-") && pageIds.has(block.pageId))
            .flatMap(block => bracketTitles(block).flatMap(title => {
                const nodeId = byTitle.get(title.toLowerCase());
                return nodeId
                    ? [{ ...starterRecord(`default-m-${block.id}-${nodeId}`, userId), nodeId, pageId: block.pageId, blockId: block.id }]
                    : [];
            }));
        saveMissing(loadMentions, saveMentions, mentions);

        // Notebooks list the nodes on their pages.
        for (const [, pageId] of placed) refreshNotebookNodes(pageId);
        refreshNotebookNodes(getStartHereIds(userId).pageId);

        if (!loadNodes().some(item => item.id === ids.piano)) {
            throw new Error("Starter nodes were not found after saving.");
        }

        localStorage.setItem(flagKey, "true");
    } catch (error) {
        console.error(
            "[defaults] Starter nodes failed, will retry on the next load:",
            error
        );
    }
}

// ======================================================
// Run every default. Call once, before the app reads its data.
// ======================================================
export function initializeDefaults(
    userId: string | null
): void {
    initializeDefaultRecharge(userId);
    initializeDefaultHobbyNotebook(userId);
    initializeDefaultFocus(userId);
    initializeDefaultAssignmentNotebook(userId);
    initializeDefaultContentJourney(userId);
    // 2026-12-10: after the pages above, because the nodes point at them.
    initializeDefaultStartHere(userId);
    initializeDefaultNodes(userId);
}
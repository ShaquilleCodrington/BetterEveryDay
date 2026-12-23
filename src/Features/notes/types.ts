// ======================================================
// types.ts
// ------------------------------------------------------
// Core data models for the Notes feature.
//

import type { ChecklistItem } from "../../Components/Checklist";
// 2026-11-28
import type { Task } from "../../Data/tasks";


    //block types
    export type BlockType =
    | "empty" | "text"
    | "heading" | "list"
    | "divider" | "task"
    | "checklist"
    // 2026-12-19 (Shaq): a comment, with the name of who wrote it.
    | "comment";

    export interface NotebookFolder
    {
        id: string;
        title: string;

        userId: string | null;
        createdAt: string;
        updatedAt: string;
    }

    //notebook
    export interface Notebook
    {
        id: string;
        userId: string | null;
        createdAt: string;
        updatedAt: string;

        title: string;
        icon?: string;
        color?: string;

           // Ordered list of pages contained in this notebook.
        pageIds: string[];
        folderId?: string;

        // 2026-11-28: knowledge nodes that this notebook's pages are
        // attached to or mention. Rebuilt from those records.
        nodeIds?: string[];

            // Reserved for future notebook settings.
        settings: {};
        // 2026-12-21 (Shaq): a notebook shared in a team: the one copy in
        // your notebooks that stays current for everyone (sharedNotebookSync.ts).
        sharedLink?: { businessId: string; itemId: string; syncedAt?: string };
    }

    //Page

    export interface Page
    {
        id: string;
        notebookId: string;
        createdAt: string;
        updatedAt: string;

        title: string;

            // Ordered list of blocks contained in this page.
        blockIds: string[];

            // Used for nested pages in a future sprint.
        parentPageId?: string;

        // 2026-11-28: ownership and visibility are always written out.
        userId: string | null;
        visibility: Visibility;
            // When visibility was last set on purpose. Sync compares
            // this separately, so a later text edit can't undo it.
        visibilityChangedAt?: string;
        // 2026-12-21: this page in a shared notebook (sharedNotebookSync.ts):
        // its key there, and when this device last matched it up.
        sharedKey?: string;
        sharedSyncedAt?: string;

        // 2026-11-28: missing = "workspace".
        contentType?: PageContentType;
 
    }
    

    // 2026-11-30: right-click formatting for a whole block.
    // A block has no format until something is changed; each
    // field is only present once it differs from the default
    // for that block type. Font IDs are in DOCUMENT_FONTS
    // (Features/document/documentFonts.ts); size is in points.
    export interface BlockFormat
    {
        font?: string;
        size?: number;
        bold?: boolean;
        italic?: boolean;
        underline?: boolean;
    }

    // 2026-12-03: formatting on part of a block's text, set by
    // highlighting text and right-clicking. start and end are
    // character positions in the block's text (end not included).
    // format holds only the fields that differ from the block's own
    // format. Spans never overlap, and they move with the text as it
    // is edited (shiftSpans in utils/blockFormat.ts).
    export interface FormatSpan
    {
        start: number;
        end: number;
        format: BlockFormat;
    }

    //Shared block fields

    interface BaseBlock
    {
        id: string;
        pageId: string;
        type: BlockType;

       
        createdAt: string;
        updatedAt: string;

        // 2026-11-30: missing = default formatting.
        format?: BlockFormat;

        // 2026-12-03: formatted parts of the text. Missing = none.
        // Used by text, empty and heading blocks.
        spans?: FormatSpan[];
    }

    //block Content
    export interface ListItem
    {
        id: string;
        text: string;
    }

    /* =====================================================
   Block Definitions
    ===================================================== */

export interface EmptyBlock extends BaseBlock {
    type: "empty";

    content: string;
}

export interface TextBlock extends BaseBlock {
    type: "text";

    content: string;
}

export interface HeadingBlock extends BaseBlock {
    type: "heading";

    content: string;
}

export interface ListBlock extends BaseBlock {
    type: "list";

    content: string;
    // 2026-12-22 (Shaq): the first line is the list's title (no dot);
    // the items below it get the dots. New lists only; older lists
    // (missing) keep a dot on every line.
    titled?: boolean;
}

export interface DividerBlock extends BaseBlock {
    type: "divider";

    content: null;
}

export interface TaskBlock extends BaseBlock {
    type: "task";

    content: {
        taskId: string;
    };
}

export interface CheckBlock extends BaseBlock {
    type: "checklist";

    content: ChecklistItem[];
}

// 2026-12-19 (Shaq): a comment anywhere on a page. Written with the
// same editor as a text block; by = who wrote it (the block's
// createdAt is when). Only the writer can change the words.
export interface CommentBlock extends BaseBlock {
    type: "comment";

    content: string;
    by?: { uid: string | null; name: string };
}

//Block union

export type Block = 
    | EmptyBlock
    | TextBlock
    | HeadingBlock
    | ListBlock
    | DividerBlock
    | TaskBlock
    | CheckBlock
    | CommentBlock;

    /* =====================================================
   Knowledge Graph (added 2026-11-28)
    ===================================================== */

export type Visibility = "private" | "public";

export type PageContentType = "workspace" | "knowledge";

// Identity, ownership and visibility shared by every knowledge record.
export interface KnowledgeRecord {
    id: string;
    userId: string | null;
    visibility: Visibility;
    // When visibility was last set on purpose.
    visibilityChangedAt?: string;
    createdAt: string;
    updatedAt: string;
}

// A topic. It does not store a notebook, page position or parent,
// so moving or referencing it never changes its identity.
export interface KnowledgeNode extends KnowledgeRecord {
    title: string;
    aliases: string[];

    // 2026-11-29: a hue (0-359) picked on the color wheel.
    // Missing = the color set for the node's generation.
    color?: number;

    // Set when this node was copied from another one. The copy is independent.
    sourceNodeId?: string;

    // Soft delete. The record is kept so survivors can be found and restored.
    deletedAt?: string;
}

// "child-of": fromNodeId is a child of toNodeId.
export type KnowledgeLinkKind = "child-of" | "related" | "reference";

// One connection, owned by whoever made it.
export interface KnowledgeLink extends KnowledgeRecord {
    kind: KnowledgeLinkKind;
    fromNodeId: string;
    toNodeId: string;
}

// Places an existing Page on a node. Many users can add pages to one node.
export interface KnowledgeNodePage extends KnowledgeRecord {
    nodeId: string;
    pageId: string;
}

// Records where a node is mentioned, so the page can be found and loaded.
export interface KnowledgeMention extends KnowledgeRecord {
    nodeId: string;
    pageId: string;
    blockId: string;
}

// Everything needed to display one page without its notebook.
export interface PageBundle {
    id: string;        // same as page.id
    userId: string;
    page: Page;
    blocks: Block[];   // in page order
    tasks: Task[];     // only the tasks this page's task blocks show
}
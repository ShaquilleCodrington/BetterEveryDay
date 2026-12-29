// ======================================================
// BlockList.tsx
// ------------------------------------------------------
// Renders all blocks belonging to a page.
//
// Responsibilities:
// - Render blocks in page order
// - Pass editor callbacks downward
// - Act as the document rendering layer
// ======================================================

// 2026-11-29
import type { Page, Block, BlockType, KnowledgeNode,
    // 2026-11-30
    BlockFormat,
    // 2026-12-03
    FormatSpan,
} from "../types";
import BlockRenderer from "./BlockRenderer";
import { focusLastRichText } from "./RichText";
// 2026-11-29
import { useState } from "react";
import { Link } from "react-router-dom";
// 2026-12-03: linkedPages no longer needed here (see NodeName).
// 2026-12-03: listLinkedNodes removed (the "Linked nodes" row is gone).
import {
    listSubnodes, loadGraph, pageNodes,
    // 2026-11-29
    backlinkPages, nodeIdsByPage,
} from "../storage/knowledgeStorage";
import PageLinks from "./PageLinks";
import type { KnowledgeGraph } from "../utils/knowledgeRules";
import NodeMark from "./NodeMark";
import type { Task } from "../../../Data/tasks";
// 2026-11-30: right-click formatting
import { createPortal } from "react-dom";
import FormatMenu from "./FormatMenu";
import { FORMATTABLE, formatAttributes,
    // 2026-12-03: formatting highlighted text
    SPAN_TYPES, clearSpans, dropSpanFields, formatAt, setSpanField,
} from "../utils/blockFormat";
import { highlightedRange } from "./FormatMenu";
// 2026-12-04
import { getRichTextSelection } from "./RichText";
// 2026-12-03: Backlinks collapse with the same divider as Journey pages.
import CollapsibleDivider from "../../../Components/CollapsibleDivider";
import { useStoredFlag } from "../../../Data/useStoredFlag";
// 2026-12-03: node links preview on hover with the existing HoverPreview.
import HoverPreview from "../../document/HoverPreview";
import { loadNodePreviewSources } from "../../document/previewSource";

interface BlockListProps {
    page: Page;
    blocks: Block[];
    tasks: Task[];

      // Block callbacks
    onUpdateBlock: (blockId: string, content: any) => void;
    onCreateBlockAfter: (  blockId: string   ) => void;
    onDeleteBlock: ( blockId: string ) => void,
    onConvertBlock: (  blockId: string, type: BlockType, 
        content: any ) => void;

    // Task callbacks
    // Forwarded to TaskBlock through BlockRenderer.
    onEditTask: (task: Task) => void;
    onDeleteTask: (id: string) => void;

    focusedBlockId: string | null;

    // 2026-11-28: knowledge callbacks
    onEditEnd: () => void;
    onToggleVisibility: () => string | null;

    // 2026-11-29: subnode callbacks. Each returns a message on failure.
    // 2026-12-03: adding a subnode moved to "+ Add Subnode" (NodeButtons).
    onRemoveSubnode: (linkId: string) => void;

    // 2026-11-30: right-click formatting. undefined resets the block.
    // 2026-12-03: options.spans saves the formatted parts in the same write.
    onFormatBlock: (
        blockId: string,
        format: BlockFormat | undefined,
        options?: { spans: FormatSpan[] | undefined },
    ) => void;

    // 2026-12-03: formatting on highlighted text.
    onFormatSpans: (blockId: string, spans: FormatSpan[] | undefined) => void;

    // 2026-11-30: false when viewing as others (hides publish, node
    // and subnode controls). Missing = shown.
    showNodeBar?: boolean;
}

// 2026-11-29: a node's color, name and visibility. Your own node opens
// its page; if that is the page you're on, it opens the node's details.
// Someone else's public node opens in Community.
// 2026-12-03: your own node now always opens its node page in My Nodes
// (the pages that use it and its related nodes), and the link previews
// on hover. pageId is no longer needed for that choice.
function NodeName({ node, graph, userId }: {
    node: KnowledgeNode;
    graph: KnowledgeGraph;
    userId: string | null;
    pageId: string;
}) {
    const path = node.userId !== userId
        ? `/community/nodes/${node.id}`
        : `/nodes/${node.id}`;

    return (
        <span>
            <NodeMark node={node} graph={graph} />
            <HoverPreview path={path} load={() => loadNodePreviewSources(node, userId)}>
                <Link to={path} style={{ color: "rgba(160,190,255,0.9)" }}>
                    {node.title} · {node.visibility === "public" ? "Public" : "Private"}
                </Link>
            </HoverPreview>
        </span>
    );
}

// 2026-11-29: the strip at the top of a page. Shows private or public
// with the publish button, the page's node, its subnodes and the nodes
// its text links to.
// 2026-12-03: the subnode field and the "Linked nodes" row are gone.
// Subnodes are added with "+ Add Subnode" beside the other node buttons
// and still show here; linked pages are in Backlinks at the bottom.
function PageNodeBar({ page, onToggleVisibility, onRemoveSubnode }:
    Pick<BlockListProps,
        "page" | "onToggleVisibility" | "onRemoveSubnode">) {
    const [message, setMessage] = useState<string | null>(null);

    const isPublic = page.visibility === "public";
    // 2026-11-29
    const ownNodes = pageNodes(page.id, page.userId);
    const subnodes = listSubnodes(page.id, page.userId);
    const graph = loadGraph(page.userId);
    const row = {
        display: "flex", alignItems: "center",
        flexWrap: "wrap", gap: "12px",
    } as const;

    return (
        // data-block keeps a click here from adding a new block.
        <div data-block style={{ display: "flex", flexDirection: "column", gap: "8px", cursor: "default" }}>
            <div style={{ ...row, justifyContent: "flex-end" }}>
                {message && <span role="status">{message}</span>}

                <span style={{ opacity: 0.7 }}>
                    {isPublic ? "Public" : "Private"}
                </span>

                <button type="button" onClick={() => setMessage(onToggleVisibility())}>
                    {isPublic ? "Make private" : "Publish"}
                </button>
            </div>

            <div style={row}>
                {/* 2026-11-29 */}
                {ownNodes.map(node => (
                    <span key={node.id} className="task-chip">
                        <strong>Node</strong> <NodeName node={node} graph={graph} userId={page.userId} pageId={page.id} />
                    </span>
                ))}

                {/* 2026-12-03: shown only when there are subnodes. */}
                {subnodes.length > 0 && <span style={{ opacity: 0.7 }}>Subnodes:</span>}

                {subnodes.map(({ link, node }) => (
                    <span key={link.id} className="task-chip">
                        {/* 2026-11-29 */}
                        <NodeName node={node} graph={graph} userId={page.userId} pageId={page.id} />{" "}
                        <button
                            type="button"
                            aria-label={`Remove subnode ${node.title}`}
                            title="Remove this connection. The node is kept."
                            onClick={() => onRemoveSubnode(link.id)}
                        >
                            ✕
                        </button>
                    </span>
                ))}

            {/* 2026-11-29 */}
            </div>
        </div>
    );
}


// 2026-12-03: the highlighted text in a block, as positions in its
// text: from its text box while you're typing in it, or from its
// formatted view. undefined when nothing is highlighted.
function highlightOf(blockElement: HTMLElement) {
    // 2026-12-04: the blocks' rich-text editor (a checklist's item too).
    const rich = getRichTextSelection(blockElement);
    if (rich) return rich;

    const box = blockElement.querySelector("textarea");

    if (box && document.activeElement === box && box.selectionStart < box.selectionEnd) {
        return { start: box.selectionStart, end: box.selectionEnd };
    }

    return highlightedRange(blockElement.querySelector(".formatted-text")) ?? undefined;
}

// 2026-12-03: the fields that differ between two formats.
function changedFields(before: BlockFormat | undefined, after: BlockFormat) {
    const keys = new Set([
        ...Object.keys(before ?? {}), ...Object.keys(after),
    ]) as Set<keyof BlockFormat>;

    return [...keys].filter(key => before?.[key] !== after[key]);
}

// 2026-11-29: the pages that write [[ ]] for this page's node. It is
// at the bottom of every page, in notebooks and journeys.
// 2026-12-03: the plain <hr> is now the collapsible divider (the
// same one Journey pages use), and the spacing lives in NotePage.css.
// Collapsed or not is remembered on this device, for every page.
function PageBacklinks({ page }: { page: Page }) {
    const nodeIds = [...nodeIdsByPage(page.userId).get(page.id) ?? []];
    const [collapsed, toggle] = useStoredFlag("layout.backlinksCollapsed");

    return (
        // data-block keeps a click here from adding a new block.
        <section data-block className="page-backlinks">
            <CollapsibleDivider
                label="Backlinks"
                collapsed={collapsed}
                onToggle={toggle}
            />
            {!collapsed && (
                <>
                    <h3 className="page-backlinks-title">Backlinks</h3>
                    <PageLinks
                        pages={backlinkPages(nodeIds, page.userId, page.id)}
                        empty={`No backlinks yet. Pages that write [[${page.title.trim() || "this page's name"}]] or link this page's node show up here.`}
                    />
                </>
            )}
        </section>
    );
}


// 2026-12-29 (Shaq): every block has a spare line at its bottom. A
// click there starts a new line in that block, as if you had put
// the cursor at the end and pressed Enter: a new line of text, a new
// bullet, a new checklist item. If the last line is already empty
// it just goes there. Blocks with nothing to type in (divider, task
// card) get a new block after them instead.
function endsEmpty(block: Block): boolean
{
    if (typeof block.content === "string") return (block.content.split("\n").pop() ?? "") === "";
    if (Array.isArray(block.content)) return (block.content[block.content.length - 1]?.text ?? "") === "";
    return false;
}
function addLineAtEnd(shell: HTMLElement, block: Block, onCreateBlockAfter: (id: string) => void)
{
    const editor = block.type === "divider" || block.type === "task" ? undefined : focusLastRichText(shell);
    if (!editor)
    {
        const field = shell.querySelector<HTMLElement>("textarea, input[type=text]");
        if (field) { field.focus(); return; }
        onCreateBlockAfter(block.id);
        return;
    }
    // Headings stay one line. If the last line (or a checklist's last
    // row) is already empty, the cursor just goes there.
    const lastLine = editor.state.doc.lastChild?.textContent ?? "";
    if (block.type === "heading" || endsEmpty(block) || lastLine === "") return;
    // Otherwise press Enter there: a new line, bullet or checklist item.
    editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }));
}

export default function BlockList({
    page,
    blocks,
    tasks,
    onUpdateBlock,
    onCreateBlockAfter,
    onDeleteBlock,
    onConvertBlock,
    onEditTask,
    onDeleteTask,
    focusedBlockId,
    // 2026-11-28
    onEditEnd,
    onToggleVisibility,
    // 2026-11-29
    onRemoveSubnode,
    // 2026-11-30
    onFormatBlock,
    // 2026-12-03
    onFormatSpans,
    showNodeBar = true,
        }: BlockListProps) {
    // 2026-11-30: which block's format menu is open, and where.
    // 2026-12-03: range = the highlighted text, when there was some.
    const [formatMenu, setFormatMenu] = useState<{
        blockId: string; x: number; y: number;
        // 2026-12-04: itemId: the checklist item with the highlight.
        range?: { start: number; end: number; itemId?: string };
    } | null>(null);

    if (!page) return null;

   
    // ==================================================
    // Render blocks using page.blockIds order
    // ==================================================

    const pageBlocks = page.blockIds
        .map((blockId) =>
            blocks.find(
                (block) => block.id === blockId
            )
        )
        .filter(
            (block): block is Block =>
                block !== undefined
        );

    // 2026-12-03: a new page holds a single starting block. While it is
    // the page's only block, it gets a taller writing area
    // (NotePage.css). Once a second block is added, it goes back to
    // its normal height, and blocks added later never get it.
    const blankPage =
        pageBlocks.length === 1 && pageBlocks[0].type === "empty";

    return (
        <div
            className={blankPage ? "block-list block-list--blank" : "block-list"}
            style={{
                display: "flex",
                flexDirection: "column",
                // 2026-12-26 (Shaq): more room between blocks (was 12px).
                gap: "18px",
            }}
            // 2026-11-28: fires when focus leaves any block.
            onBlur={onEditEnd}
        >
            {/* 2026-11-29: the key clears its input on page change. */}
            {/* 2026-11-30: hidden when viewing as others. */}
            {showNodeBar && <PageNodeBar
                key={`node-bar-${page.id}`}
                page={page}
                onToggleVisibility={onToggleVisibility}
                onRemoveSubnode={onRemoveSubnode}
            />}

            {pageBlocks.map((block) => {
                // 2026-11-30: text-like blocks get the right-click
                // format menu and show their format. Dividers and task
                // cards keep the browser's menu. Shift + right-click
                // always opens the browser's menu.
                const formattable = FORMATTABLE.includes(block.type);

                return (
                    <div
                        key={block.id}
                        // 2026-12-26 (Shaq): each block sits in a roomy box with
                        // a faint squircle outline. A click anywhere in the box
                        // (not just on the words) goes into that block.
                        className="block-shell"
                        data-block
                        onClick={(event) => {
                            if (event.target !== event.currentTarget) return;
                            const field = event.currentTarget.querySelector<HTMLElement>(
                                "[contenteditable=true], textarea, input");
                            field?.focus();
                        }}
                        // 2026-12-11: lets a new block be scrolled into view.
                        data-block-id={block.id}
                        {...(formattable ? formatAttributes(block.format) : {})}
                        onContextMenu={formattable ? (event) => {
                            if (event.shiftKey) return;

                            event.preventDefault();
                            setFormatMenu({
                                blockId: block.id, x: event.clientX, y: event.clientY,
                                // 2026-12-03: highlighted text in this block, if any.
                                range: SPAN_TYPES.includes(block.type)
                                    ? highlightOf(event.currentTarget) : undefined,
                            });
                        } : undefined}
                    >
                        <BlockRenderer
                            block={block}
                            tasks ={tasks}
                            onUpdateBlock={onUpdateBlock}
                            onCreateBlockAfter={   onCreateBlockAfter   }
                            onDeleteBlock={onDeleteBlock}
                            onEditTask={onEditTask}
                            onDeleteTask={onDeleteTask}
                            onConvertBlock={onConvertBlock}
                            focused={  block.id === focusedBlockId }
                            // 2026-12-04
                            onFormatSpans={onFormatSpans}

                        />
                        {/* 2026-12-29 (Shaq): the spare line at the bottom. */}
                        <div
                            className="block-endline"
                            aria-hidden="true"
                            // On press, not on click: a checklist tidies its rows
                            // when focus moves, which could shift the line away
                            // before the click finished.
                            onMouseDown={(event) => {
                                if (event.button !== 0) return;
                                event.preventDefault();
                                event.stopPropagation();
                                const shell = event.currentTarget.parentElement;
                                if (shell) addLineAtEnd(shell, block, onCreateBlockAfter);
                            }}
                            onClick={(event) => event.stopPropagation()}
                        />
                    </div>
                );
            })}

            {/* 2026-11-30: drawn over the page, so nothing clips it. */}
            {(() => {
                const block = formatMenu
                    && pageBlocks.find(item => item.id === formatMenu.blockId);

                const range = formatMenu?.range;

                return formatMenu && block && createPortal(
                    <FormatMenu
                        x={formatMenu.x}
                        y={formatMenu.y}
                        blockType={block.type}
                        format={block.format}
                        // 2026-12-03: nothing highlighted: the whole block. The
                        // changed fields are taken off its formatted parts too,
                        // and Reset clears them, so the whole block changes.
                        onChange={format => onFormatBlock(block.id, format, {
                            spans: format === undefined
                                ? undefined
                                : dropSpanFields(block.spans, changedFields(block.format, format)),
                        })}
                        // 2026-12-03: text was highlighted: only that part.
                        // 2026-12-04: in a checklist, that part of the item.
                        selection={range && (range.itemId && block.type === "checklist"
                            ? (() => {
                                const items = block.content;
                                const item = items.find(entry => entry.id === range.itemId);
                                const setItemSpans = (spans: FormatSpan[] | undefined) =>
                                    onUpdateBlock(block.id, items.map(entry =>
                                        entry.id === range.itemId ? { ...entry, spans } : entry));

                                return {
                                    format: formatAt(item?.spans, range.start),
                                    onField: (key: keyof BlockFormat, value: BlockFormat[keyof BlockFormat] | undefined) =>
                                        setItemSpans(setSpanField(item?.spans, range.start, range.end, key, value)),
                                    onReset: () =>
                                        setItemSpans(clearSpans(item?.spans, range.start, range.end)),
                                };
                            })()
                            : {
                                format: formatAt(block.spans, range.start),
                                onField: (key, value) => onFormatSpans(block.id,
                                    setSpanField(block.spans, range.start, range.end, key, value)),
                                onReset: () => onFormatSpans(block.id,
                                    clearSpans(block.spans, range.start, range.end)),
                            })}
                        onClose={() => setFormatMenu(null)}
                    />,
                    document.body,
                );
            })()}

            {/* 2026-12-28 (Shaq): the ghost block. While the mouse is over
                the empty space under the blocks, a faint outline shows
                where the next block will go; a click there adds it (the
                page's own click handler). It also keeps at least one
                block's height of space above Backlinks. Phones (no hover)
                never show it. */}
            {showNodeBar && (
                <div className="block-ghost" aria-hidden="true">
                    <span className="block-ghost-plus">+</span>
                    <span className="block-ghost-words">Click to add a block</span>
                </div>
            )}

            {/* 2026-11-29 */}
            <PageBacklinks page={page} />
        </div>
    );
}

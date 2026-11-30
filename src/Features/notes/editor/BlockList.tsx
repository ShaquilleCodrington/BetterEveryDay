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
} from "../types";
import BlockRenderer from "./BlockRenderer";
// 2026-11-29
import { useState } from "react";
import { Link } from "react-router-dom";
import {
    listLinkedNodes, listSubnodes, loadGraph, pageNodes,
    // 2026-11-29
    backlinkPages, linkedPages, nodeIdsByPage,
} from "../storage/knowledgeStorage";
import PageLinks from "./PageLinks";
import type { KnowledgeGraph } from "../utils/knowledgeRules";
import NodeMark from "./NodeMark";
import type { Task } from "../../../Data/tasks";
// 2026-11-30: right-click formatting
import { createPortal } from "react-dom";
import FormatMenu from "./FormatMenu";
import { FORMATTABLE, formatAttributes } from "../utils/blockFormat";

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
    onAddSubnode: (title: string) => string | null;
    onRemoveSubnode: (linkId: string) => void;

    // 2026-11-30: right-click formatting. undefined resets the block.
    onFormatBlock: (blockId: string, format: BlockFormat | undefined) => void;

    // 2026-11-30: false when viewing as others (hides publish, node
    // and subnode controls). Missing = shown.
    showNodeBar?: boolean;
}

// 2026-11-29: a node's color, name and visibility. Your own node opens
// its page; if that is the page you're on, it opens the node's details.
// Someone else's public node opens in Community.
function NodeName({ node, graph, userId, pageId }: {
    node: KnowledgeNode;
    graph: KnowledgeGraph;
    userId: string | null;
    pageId: string;
}) {
    const path = node.userId !== userId
        ? `/community/nodes/${node.id}`
        : linkedPages(node.id, userId)[0]?.pageId === pageId
        ? `/nodes/${node.id}/details`
        : `/nodes/${node.id}`;

    return (
        <span>
            <NodeMark node={node} graph={graph} />
            <Link to={path} style={{ color: "rgba(160,190,255,0.9)" }}>
                {node.title} · {node.visibility === "public" ? "Public" : "Private"}
            </Link>
        </span>
    );
}

// 2026-11-29: the strip at the top of a page. Shows private or public
// with the publish button, the page's node, its subnodes and the nodes
// its text links to.
function PageNodeBar({ page, onToggleVisibility, onAddSubnode, onRemoveSubnode }:
    Pick<BlockListProps,
        "page" | "onToggleVisibility" | "onAddSubnode" | "onRemoveSubnode">) {
    const [message, setMessage] = useState<string | null>(null);
    const [subnodeTitle, setSubnodeTitle] = useState("");

    const isPublic = page.visibility === "public";
    // 2026-11-29
    const ownNodes = pageNodes(page.id, page.userId);
    const linkedNodes = listLinkedNodes(page.id, page.userId);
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

                <span style={{ opacity: 0.7 }}>Subnodes:</span>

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

                <form
                    style={{ display: "flex", gap: "8px" }}
                    onSubmit={(event) => {
                        event.preventDefault();
                        const result = onAddSubnode(subnodeTitle);
                        setMessage(result);
                        if (result === null) setSubnodeTitle("");
                    }}
                >
                    <input
                        value={subnodeTitle}
                        onChange={(event) => setSubnodeTitle(event.target.value)}
                        placeholder="Node name"
                        aria-label="Subnode name"
                        style={{ width: "180px" }}
                    />
                    <button type="submit">Add subnode</button>
                </form>
            {/* 2026-11-29 */}
            </div>

            <div style={row}>
                <span style={{ opacity: 0.7 }}>Linked nodes:</span>

                {linkedNodes.length === 0 ? (
                    <span style={{ opacity: 0.5 }}>
                        None yet. Type [[Name]], then click outside the block.
                    </span>
                ) : (
                    linkedNodes.map(node => (
                        <span key={node.id} className="task-chip">
                            <NodeName node={node} graph={graph} userId={page.userId} pageId={page.id} />
                        </span>
                    ))
                )}
            </div>
        </div>
    );
}


// 2026-11-29: the pages that write [[ ]] for this page's node. It is
// at the bottom of every page, in notebooks and journeys.
function PageBacklinks({ page }: { page: Page }) {
    const nodeIds = [...nodeIdsByPage(page.userId).get(page.id) ?? []];

    return (
        // data-block keeps a click here from adding a new block.
        <section data-block style={{ marginTop: "32px", cursor: "default" }}>
            <hr />
            <h3 style={{ marginBottom: "8px" }}>Backlinks</h3>
            <PageLinks
                pages={backlinkPages(nodeIds, page.userId, page.id)}
                empty={`No backlinks yet. Pages that write [[${page.title.trim() || "this page's name"}]] or link this page's node show up here.`}
            />
        </section>
    );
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
    onAddSubnode,
    onRemoveSubnode,
    // 2026-11-30
    onFormatBlock,
    showNodeBar = true,
        }: BlockListProps) {
    // 2026-11-30: which block's format menu is open, and where.
    const [formatMenu, setFormatMenu] =
        useState<{ blockId: string; x: number; y: number } | null>(null);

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

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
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
                onAddSubnode={onAddSubnode}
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
                        {...(formattable ? formatAttributes(block.format) : {})}
                        onContextMenu={formattable ? (event) => {
                            if (event.shiftKey) return;

                            event.preventDefault();
                            setFormatMenu({ blockId: block.id, x: event.clientX, y: event.clientY });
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

                        />
                    </div>
                );
            })}

            {/* 2026-11-30: drawn over the page, so nothing clips it. */}
            {(() => {
                const block = formatMenu
                    && pageBlocks.find(item => item.id === formatMenu.blockId);

                return formatMenu && block && createPortal(
                    <FormatMenu
                        x={formatMenu.x}
                        y={formatMenu.y}
                        blockType={block.type}
                        format={block.format}
                        onChange={format => onFormatBlock(block.id, format)}
                        onClose={() => setFormatMenu(null)}
                    />,
                    document.body,
                );
            })()}

            {/* 2026-11-29 */}
            <PageBacklinks page={page} />
        </div>
    );
}
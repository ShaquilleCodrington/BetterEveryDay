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
import type { Page, Block, BlockType, KnowledgeNode } from "../types";
import BlockRenderer from "./BlockRenderer";
// 2026-11-29
import { useState } from "react";
import { Link } from "react-router-dom";
import {
    listLinkedNodes, listSubnodes, loadGraph, pageNodes,
} from "../storage/knowledgeStorage";
import type { KnowledgeGraph } from "../utils/knowledgeRules";
import NodeMark from "./NodeMark";
import type { Task } from "../../../Data/tasks";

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
}

// 2026-11-29: a node's color, name and visibility. Your own node opens
// on the Nodes screen; someone else's public node opens in Community.
function NodeName({ node, graph, userId }: {
    node: KnowledgeNode;
    graph: KnowledgeGraph;
    userId: string | null;
}) {
    const path = node.userId === userId
        ? `/nodes/${node.id}`
        : `/community/nodes/${node.id}`;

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
                        <strong>Node</strong> <NodeName node={node} graph={graph} userId={page.userId} />
                    </span>
                ))}

                <span style={{ opacity: 0.7 }}>Subnodes:</span>

                {subnodes.map(({ link, node }) => (
                    <span key={link.id} className="task-chip">
                        {/* 2026-11-29 */}
                        <NodeName node={node} graph={graph} userId={page.userId} />{" "}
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
                            <NodeName node={node} graph={graph} userId={page.userId} />
                        </span>
                    ))
                )}
            </div>
        </div>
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
        }: BlockListProps) {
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
            <PageNodeBar
                key={`node-bar-${page.id}`}
                page={page}
                onToggleVisibility={onToggleVisibility}
                onAddSubnode={onAddSubnode}
                onRemoveSubnode={onRemoveSubnode}
            />

            {pageBlocks.map((block) => (
                <BlockRenderer
                    key={block.id}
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
            ))}
        </div>
    );
}
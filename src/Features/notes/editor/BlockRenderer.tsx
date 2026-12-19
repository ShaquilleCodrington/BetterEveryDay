import type { Block, BlockType, FormatSpan } from "../types";
import type { Task } from "../../../Data/tasks";

import EmptyBlock from "../blocks/EmptyBlock";
import TextBlock from "../blocks/TextBlock";
import HeadingBlock from "../blocks/HeadingBlock";
import ListBlock from "../blocks/ListBlock";
import DividerBlock from "../blocks/DividerBlock";
import TaskBlock from "../blocks/TaskBlock";
import CheckBlock from "../blocks/CheckBlock";
// 2026-12-19 (Shaq)
import CommentBlock from "../blocks/CommentBlock";

interface BlockRendererProps {
    block: Block;
    tasks: Task[];
    onUpdateBlock: ( blockId: string, content: any) => void;
    onCreateBlockAfter: (  blockId: string  ) => void;
    onDeleteBlock: ( blockId: string ) => void,
    onConvertBlock: (  blockId: string, type: BlockType, 
            content: any ) => void;

    // Task callbacks
    // Passed straight through to TaskBlock.
    // BlockRenderer does not use them itself.
    onEditTask: (task: Task) => void;
    onDeleteTask: (id: string) => void;
    focused?: boolean;

    // 2026-12-04: the writing blocks' Ctrl/Cmd + B, I, U.
    onFormatSpans?: (blockId: string, spans: FormatSpan[] | undefined) => void;
}

/**
 * BlockRenderer
 * ------------------------------------------------------
 * Responsibility:
 * - Choose correct block component
 * - Forward editor callbacks
 * - Mark the rendered block so the editor canvas can
 *   distinguish between clicking a block and clicking
 *   empty canvas.
 */

export default function BlockRenderer({
    block,
    tasks,
    onUpdateBlock,
    onCreateBlockAfter,
    onDeleteBlock,
    onEditTask,
    onDeleteTask,
    onConvertBlock,
    focused,
    onFormatSpans,
}: BlockRendererProps) {
    switch (block.type) {
        case "empty":
            return (
                <div data-block>
                <EmptyBlock
                    block={block}
                    onFormatSpans={onFormatSpans}
                    onUpdateBlock={onUpdateBlock}
                    onCreateBlockAfter={  onCreateBlockAfter }
                    onDeleteBlock={ onDeleteBlock}
                    focused={focused}
                    onConvertBlock={onConvertBlock}
                />
                </div>
            );

        case "text":
            return (
            <div data-block>
                <TextBlock block={block}
                    onUpdateBlock={onUpdateBlock}
                    onConvertBlock={onConvertBlock}
                    onFormatSpans={onFormatSpans}
                    onCreateBlockAfter={onCreateBlockAfter}
                    onDeleteBlock={onDeleteBlock}
                    focused={focused}
                />
                </div>
            );

        case "heading":
            return (
            <div data-block>
                <HeadingBlock block={block}
                    onFormatSpans={onFormatSpans}
                    onUpdateBlock={onUpdateBlock}
                    onConvertBlock={onConvertBlock}
                    onCreateBlockAfter={onCreateBlockAfter}
                    onDeleteBlock={onDeleteBlock}
                    focused={focused} />
            </div>
            );

        case "list":
            return   (
            <div data-block>
               <ListBlock block={block}
                    onFormatSpans={onFormatSpans} 
                    onUpdateBlock={onUpdateBlock}
                    onConvertBlock={onConvertBlock}
                    onCreateBlockAfter={onCreateBlockAfter}
                    onDeleteBlock={onDeleteBlock}
                    focused={focused}/>
                    </div>
            );

        case "divider":

            return (
            <div data-block> 
            <DividerBlock block={block} 
            onDeleteBlock={onDeleteBlock}
            onConvertBlock={onConvertBlock} />
            </div>
            );

             case "checklist":
            return (
                <div data-block>
                    <CheckBlock
                        block={block}
                        onUpdateBlock={onUpdateBlock}
                        onConvertBlock={onConvertBlock}
                        onCreateBlockAfter={onCreateBlockAfter}
                        onDeleteBlock={onDeleteBlock}
                        focused={focused}
                    />
                </div>
            );

        case "task":
            return (
            <div data-block>
                <TaskBlock block={block}
                    tasks ={tasks}
                    onEditTask={onEditTask}
                    onDeleteTask={onDeleteTask}
                    onDeleteBlock={onDeleteBlock}
                    focused={focused} />
                    </div>
            );


        // 2026-12-19 (Shaq): a comment with its writer's name.
        case "comment":
            return (
            <div data-block>
                <CommentBlock block={block}
                    onFormatSpans={onFormatSpans}
                    onUpdateBlock={onUpdateBlock}
                    onConvertBlock={onConvertBlock}
                    onCreateBlockAfter={onCreateBlockAfter}
                    onDeleteBlock={onDeleteBlock}
                    focused={focused} />
            </div>
            );

        default:
            return null;
        }}
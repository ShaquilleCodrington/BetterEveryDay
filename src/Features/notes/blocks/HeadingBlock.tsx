import { useEffect, useState } from "react";
import type { Block, BlockType, FormatSpan } from "../types";
// 2026-12-04: the + button and menu.
import BlockMenu from "../slash/BlockMenu";
// 2026-12-04: the rich-text editor (was a text box plus a separate
// formatted view). The block is saved exactly as before.
import RichText from "../editor/RichText";

interface Props {
    block: Block;

    onUpdateBlock: (blockId: string, content: string) => void;

    onConvertBlock: (
        blockId: string,  type: BlockType,
        content: any   ) => void;
    onCreateBlockAfter?: (blockId: string) => void;
    onDeleteBlock?: (blockId: string) => void;

    focused?: boolean;
    // 2026-12-04: Ctrl/Cmd + B, I, U save formatted parts.
    onFormatSpans?: (blockId: string, spans: FormatSpan[] | undefined) => void;
}

export default function HeadingBlock({
    block,
    onUpdateBlock,
    onConvertBlock,
    onCreateBlockAfter,
    onDeleteBlock,
    focused,
    onFormatSpans,
}: Props) {

    if (block.type !== "heading") return null;

     const [value, setValue] = useState<string>(
                        block.type === "heading"
                            ? String(block.content ?? "")
                            : ""
                    );

    const [showSlashMenu, setShowSlashMenu] = useState(false);
    const [slashQuery, setSlashQuery] = useState("");

    // sync external updates
    useEffect(() => {
        if (typeof block.content === "string") {
            setValue(block.content);
        }
    }, [block.content]);

    useEffect(() => {
    setShowSlashMenu(false);
    setSlashQuery("");
}, [block.type]);

    function updateSlashMenu(input: string) {
        if (!input.startsWith("/")) {
            setShowSlashMenu(false);
            setSlashQuery("");
            return;
        }

        setShowSlashMenu(true);
        setSlashQuery(input.substring(1).toLowerCase());
    }

   // Text Changes
    // 2026-12-04: from the rich-text editor (was the text box).
    function handleChange(newValue: string) {
        updateSlashMenu(newValue);

        setValue(newValue);

        onUpdateBlock?.(
            block.id,
            newValue
        );
    }

    function handleSlashCommand(command: string) {

        
        setShowSlashMenu(false);
        setSlashQuery("");

        switch (command) {
            case "divider":
                onConvertBlock(block.id, "divider", null);
                break;

            case "list":
                onConvertBlock(block.id, "list", null);
                break;

            case "text":
                onConvertBlock(block.id, "text", null);
                break;

                case "heading":
                onConvertBlock(block.id, "heading", null);
                break;
                case "checklist":
                onConvertBlock?.(block.id, "checklist", []);
                break;

                // 2026-12-19 (Shaq): a comment with your name on it.
                case "comment":
                    onConvertBlock?.(block.id, "comment", null);
                    break;
                case "task":
                onConvertBlock?.(block.id, "task", null);
                break;
        }

    }

    return (
            <div className="block">

            <div className="block-row">

                {/* 2026-12-04: + and its menu, which opens under the +
                    and closes when you tap elsewhere (BlockMenu). */}
                <BlockMenu
                    open={showSlashMenu}
                    query={slashQuery}
                    onOpenChange={setShowSlashMenu}
                    onSelect={handleSlashCommand}
                    buttonClassName="block-action"
                />
            {/* 2026-12-04: formatting shows while you type. */}
            <RichText
                text={value}
                spans={block.spans}
                blockFormat={block.format}
                placeholder="Heading..."
                className="block-heading-input"
                focused={focused}
                onChange={handleChange}
                onFormatSpans={(spans) => onFormatSpans?.(block.id, spans)}
                onShiftEnter={() => onCreateBlockAfter?.(block.id)}
                onBackspaceEmpty={() => onDeleteBlock?.(block.id)}
            />
            </div>

        </div>
    );
}
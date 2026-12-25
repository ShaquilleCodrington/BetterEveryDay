import { useState, useEffect } from "react";
import type { Block, BlockType, FormatSpan } from "../types";
// 2026-12-04: the + button and menu.
import BlockMenu from "../slash/BlockMenu";
// 2026-12-04: the rich-text editor (was a text box plus a separate
// formatted view). The block is saved exactly as before.
import RichText from "../editor/RichText";



interface EmptyBlockProps {
    block: Block;
    onUpdateBlock?: (blockId: string, content: string) => void;

    onCreateBlockAfter?: ( blockId: string  ) => void;
    onDeleteBlock?: (  blockId: string  ) => void;
    onConvertBlock: (  blockId: string, type: BlockType,
                        content: any  ) => void;
    focused?: boolean;
    // 2026-12-04: Ctrl/Cmd + B, I, U save formatted parts.
    onFormatSpans?: (blockId: string, spans: FormatSpan[] | undefined) => void;
}


export default function EmptyBlock({
    block,
    onUpdateBlock,
    onCreateBlockAfter,
    onDeleteBlock,
    onConvertBlock,
    focused,
    onFormatSpans,

}: EmptyBlockProps) {


     const [value, setValue] = useState<string>(
        block.type === "empty"
            ? String(block.content ?? "") : ""
    );

     const [showSlashMenu, setShowSlashMenu] =
        useState(false);

    // 2026-12-04: typing "/" opens the block menu here too, as in the
    // other blocks (this one had the menu on + only).
    const [slashQuery, setSlashQuery] =
        useState("");

    useEffect(() => {
        setValue(typeof block.content === "string" ? block.content : "");
    }, [block.content]);

    function change(newValue: string) {
        // 2026-12-23 (Shaq): "/" on a later line opens the menu too, the
        // same as in a text block (the words above stay; the new block
        // goes after them).
        const lastLine = newValue.split("\n").pop() ?? "";
        const command = newValue.startsWith("/") && !newValue.includes("\n") ? newValue : lastLine;
        if (command.startsWith("/") && !/\s/.test(command)) {
            setShowSlashMenu(true);
            setSlashQuery(command.substring(1).toLowerCase());
        } else if (showSlashMenu && slashQuery !== "") {
            setShowSlashMenu(false);
            setSlashQuery("");
        }

        setValue(newValue);
        onUpdateBlock?.(block.id, newValue);
    }

  
     function handleSlashCommand(command: string) {
        
        setShowSlashMenu(false);
        setSlashQuery("");
        
        const lines = value.split("\n");
        if (lines.length > 1 && (lines[lines.length - 1] ?? "").startsWith("/"))
        {
            const keep = lines.slice(0, -1).join("\n").replace(/\n+$/, "");
            onConvertBlock(block.id, command as BlockType, { splitKeep: keep });
            return;
        }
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
                onConvertBlock(block.id, "checklist", []);
                break;

                // 2026-12-19 (Shaq): a comment with your name on it.
                case "comment":
                    onConvertBlock(block.id, "comment", null);
                    break;
                case "task":
                onConvertBlock(block.id, "task", null);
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
                        placeholder="Click here to start writing..."
                        focused={focused}
                        onChange={change}
                        onFormatSpans={(spans) => onFormatSpans?.(block.id, spans)}
                        onShiftEnter={() => onCreateBlockAfter?.(block.id)}
                        onBackspaceEmpty={() => onDeleteBlock?.(block.id)}
                    />

            </div>
        </div>
    );
}

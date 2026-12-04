import { useEffect, useState } from "react";
import type { Block, BlockType, FormatSpan } from "../types";
// 2026-12-04: the + button and menu.
import BlockMenu from "../slash/BlockMenu";
// 2026-12-04: Enter picks the typed "/" command.
import { matchingSlashCommands } from "../slash/SlashMenu";
// 2026-12-04: the rich-text editor replaces this block's text
// box and its separate formatted view. The block is saved exactly as
// before (text + formatted parts).
import RichText from "../editor/RichText";

interface Props {
    block: Block;

    onUpdateBlock: (blockId: string, content: string) => void;
    onConvertBlock: (  blockId: string,  type: BlockType,
                         content: any  ) => void;

    onCreateBlockAfter?: (  blockId: string  ) => void;
    onDeleteBlock?: (  blockId: string  ) => void;

    // 2026-12-04: Ctrl/Cmd + B, I, U save formatted parts.
    onFormatSpans?: (blockId: string, spans: FormatSpan[] | undefined) => void;

    focused?: boolean;
}

export default function TextBlock(
          { block, onUpdateBlock,
            onConvertBlock, focused,
            onCreateBlockAfter, onDeleteBlock,
            onFormatSpans,
         }: Props) {

        if (block.type !== "text") return null;

        const [value, setValue] = useState<string>(
                        block.type === "text"
                            ? String(block.content ?? "")
                            : ""
                    );

    const [showSlashMenu, setShowSlashMenu] =
    useState(false);

    const [slashQuery, setSlashQuery] =
    useState("");

    // sync external updates
    useEffect(() => {
        if (typeof block.content === "string") {
            setValue(block.content);
        }
    }, [block.content]);


      function updateSlashMenu(
    input: string
    )
    {
        if (!input.startsWith("/"))
        {
            setShowSlashMenu(false);
            setSlashQuery("");
            return;
        }

        setShowSlashMenu(true);

        setSlashQuery(
            input.substring(1).toLowerCase()
        );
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

        {/* 2026-12-04: formatting shows while you type.
            Enter: new line. Shift + Enter: new block. Backspace in an
            empty block: delete it (as the text box did). */}
        <RichText
            text={value}
            spans={block.spans}
            blockFormat={block.format}
            placeholder="Click here to start writing..."
            focused={focused}
            onChange={handleChange}
            onFormatSpans={(spans) => onFormatSpans?.(block.id, spans)}
            // 2026-12-04: with the block menu open from typing "/", Enter
            // picks the first matching command (e.g. "/head" + Enter).
            onEnterFirst={() => {
                if (!showSlashMenu || !value.startsWith("/")) return false;
                const choice = matchingSlashCommands(slashQuery)[0];
                if (!choice) return false;
                handleSlashCommand(choice.command);
                return true;
            }}
            onShiftEnter={() => onCreateBlockAfter?.(block.id)}
            onBackspaceEmpty={() => onDeleteBlock?.(block.id)}
        />

    </div>
    </div>
);
}

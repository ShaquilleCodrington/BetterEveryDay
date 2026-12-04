import { useEffect, useRef, useState } from "react";
import type { Block, BlockType } from "../types";
// 2026-12-04: the + button and menu.
import BlockMenu from "../slash/BlockMenu";
// 2026-12-03: shows formatted parts while you aren't typing here.
import { FormattedText } from "../editor/FormatMenu";
import { useFormattedView } from "../utils/blockFormat";

interface Props {
    block: Block;

    onUpdateBlock: (blockId: string, content: string) => void;

    onConvertBlock: (
        blockId: string,  type: BlockType,
        content: any   ) => void;
    onCreateBlockAfter?: (blockId: string) => void;
    onDeleteBlock?: (blockId: string) => void;

    focused?: boolean;
}

export default function HeadingBlock({
    block,
    onUpdateBlock,
    onConvertBlock,
    onCreateBlockAfter,
    onDeleteBlock,
    focused
}: Props) {

    if (block.type !== "heading") return null;

     const [value, setValue] = useState<string>(
                        block.type === "heading"
                            ? String(block.content ?? "")
                            : ""
                    );

    const inputRef = useRef<HTMLTextAreaElement | null>(null);

    const [showSlashMenu, setShowSlashMenu] = useState(false);
    const [slashQuery, setSlashQuery] = useState("");

    // sync external updates
    useEffect(() => {
        if (typeof block.content === "string") {
            setValue(block.content);
        }
    }, [block.content]);
     
    // focus behavior
    useEffect(() => {
        if (focused && inputRef.current) {
            inputRef.current.focus();
        }
    }, [focused]);

    // auto resize
    useEffect(() => {
        autoResize();
    }, [value]);

    // 2026-12-03
    const view = useFormattedView(block.spans, value, inputRef, focused, autoResize);


    useEffect(() => {
    setShowSlashMenu(false);
    setSlashQuery("");
}, [block.type]);

    function autoResize() {
        if (!inputRef.current) return;

        inputRef.current.style.height = "0px";
        inputRef.current.style.height =
            `${inputRef.current.scrollHeight}px`;
    }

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
    function handleChange(
        event: React.ChangeEvent<HTMLTextAreaElement>
    ) {
        console.log("handleChange");
        const newValue = event.target.value;

        updateSlashMenu(newValue);

        setValue(newValue);
        autoResize();

        onUpdateBlock?.(
            block.id,
            newValue
        );
    }

    
    // ==================================================
    // Keyboard Controls
    // ==================================================

    function handleKeyDown(
        event: React.KeyboardEvent<HTMLTextAreaElement>
    ) {

        //create new blocks
        if (event.key === "Enter" &&  event.shiftKey) 
        {
            event.preventDefault();

            onCreateBlockAfter?.(
                block.id  );
        }

            //delete existing blocls
        if (
            event.key === "Backspace" && value === ""
        )
        {
            event.preventDefault();
            onDeleteBlock?.(   block.id );
        }

                 //  SLASH SYSTEM WILL GO HERE LATER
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
            {/* 2026-12-03: formatted parts show until you click to type. */}
            {view.showFormatted ? (
                <FormattedText
                    text={value}
                    spans={block.spans ?? []}
                    className="block-input block-heading-input"
                    onEdit={view.startTyping}
                />
            ) : (
            <textarea
                ref={inputRef}
                value={value}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                placeholder="Heading..."
                className = "block-input block-heading-input"
                {...view.textBoxProps}
            />
            )}
            </div>

        </div>
    );
}
import { useState, useEffect, useRef } from "react";
import type { Block, BlockType } from "../types";
import SlashMenu from "../slash/SlashMenu";
import Tooltip from "../../../Components/Tooltip";
// 2026-12-03: shows formatted parts while you aren't typing here.
import { FormattedText } from "../editor/FormatMenu";
import { useFormattedView } from "../utils/blockFormat";



interface EmptyBlockProps {
    block: Block;
    onUpdateBlock?: (blockId: string, content: string) => void;

    onCreateBlockAfter?: ( blockId: string  ) => void;
    onDeleteBlock?: (  blockId: string  ) => void;
    onConvertBlock: (  blockId: string, type: BlockType,
                        content: any  ) => void;
    focused?: boolean;
}


export default function EmptyBlock({
    block,
    onUpdateBlock,
    onCreateBlockAfter,
    onDeleteBlock,
    onConvertBlock,
    focused,

}: EmptyBlockProps) {


     const [value, setValue] = useState<string>(
        block.type === "empty"
            ? String(block.content ?? "") : ""
    );

     const [showSlashMenu, setShowSlashMenu] =
        useState(false);

    const [, setSlashQuery] =
        useState("");


    const ref = useRef<HTMLTextAreaElement | null>(null);

    useEffect(() => {
        setValue(typeof block.content === "string" ? block.content : "");
    }, [block.content]);

    useEffect(() => {
        if (focused) ref.current?.focus();
    }, [focused]);

    function resize() {
        if (!ref.current) return;
        ref.current.style.height = "0px";
        ref.current.style.height = ref.current.scrollHeight + "px";
    }

        useEffect(() => {
        resize();
    }, [value]);

    // 2026-12-03
    const view = useFormattedView(block.spans, value, ref, focused, resize);


    function change(e: React.ChangeEvent<HTMLTextAreaElement>) {
        setValue(e.target.value);
        resize();
        onUpdateBlock?.(block.id, e.target.value);
    }

    function keyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
        if (e.key === "Enter" && e.shiftKey) {
            e.preventDefault();
            onCreateBlockAfter?.(block.id);
        }

        if (e.key === "Backspace" && value === "") {
            e.preventDefault();
            onDeleteBlock?.(block.id);
        }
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
                onConvertBlock(block.id, "checklist", []);
                break;
        }

    }


    return (
        <div className="block">

        <div className="block-row">

                <Tooltip text="Insert or convert this into a different block type" side="right">
                    <button
                     className="block-action"
                        onClick={() => setShowSlashMenu(true)}
                    >
                        +
                    </button>
                </Tooltip>
                    {/* 2026-12-03: formatted parts show until you click to type. */}
                    {view.showFormatted ? (
                        <FormattedText
                            text={value}
                            spans={block.spans ?? []}
                            className="block-input"
                            onEdit={view.startTyping}
                        />
                    ) : (
                    <textarea
                        ref={ref}
                        value={value}
                        onChange={change}
                        onKeyDown={keyDown}
                        className = "block-input"
                        placeholder="Click here to start writing..."
                        {...view.textBoxProps}
                    />
                    )}

                    {showSlashMenu && (
                        <SlashMenu
                            query=""
                            onSelect={handleSlashCommand}
                        />
                    )}
            </div>
        </div>
    );
}

// ======================================================
// CommentBlock.tsx
// ------------------------------------------------------
// 2026-12-19 (Shaq): a comment is just another block. It can go
// anywhere on a page ("/comment" or the + menu), and it shows who
// wrote it and when. The words use the same editor as a text block,
// so bold, italic, right-click formatting and the rest all work.
// Only the person who wrote it can change it; everyone else reads it.
// Chat channels are built from the same idea: a page of comments.
// ======================================================

import { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
import type { Block, BlockType, FormatSpan } from "../types";
import BlockMenu from "../slash/BlockMenu";
import RichText from "../editor/RichText";
import { auth } from "../../../Services/firebase/config";

// Who is writing a new comment: the signed-in name, or "You" for a guest.
export function commentAuthor(): { uid: string | null; name: string } {
    const user = auth.currentUser;
    return {
        uid: user?.uid ?? null,
        name: user?.displayName || user?.email?.split("@")[0] || "You",
    };
}

// "Dec 19, 1:53 AM", in the reader's own time zone.
function commentWhen(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

interface Props {
    block: Block;
    onUpdateBlock: (blockId: string, content: string) => void;
    onConvertBlock: (blockId: string, type: BlockType, content: any) => void;
    onCreateBlockAfter?: (blockId: string) => void;
    onDeleteBlock?: (blockId: string) => void;
    onFormatSpans?: (blockId: string, spans: FormatSpan[] | undefined) => void;
    focused?: boolean;
}

export default function CommentBlock({ block, onUpdateBlock, onConvertBlock, onCreateBlockAfter, onDeleteBlock, onFormatSpans, focused }: Props) {
    const [value, setValue] = useState(typeof block.content === "string" ? block.content : "");
    const [showMenu, setShowMenu] = useState(false);

    useEffect(() => {
        if (typeof block.content === "string") setValue(block.content);
    }, [block.content]);

    if (block.type !== "comment") return null;

    const by = block.by ?? { uid: null, name: "You" };
    const me = auth.currentUser?.uid ?? null;
    // Someone else's comment (on a shared page) is read only.
    const mine = !by.uid || by.uid === me;
    const edited = block.updatedAt && block.updatedAt.slice(0, 16) !== block.createdAt.slice(0, 16);

    function handleChange(next: string) {
        setValue(next);
        onUpdateBlock(block.id, next);
    }

    return (
        <div className="block comment-block">
            <div className="block-row">
                {mine && (
                    <BlockMenu
                        open={showMenu}
                        query=""
                        onOpenChange={setShowMenu}
                        onSelect={(command) => { setShowMenu(false); onConvertBlock(block.id, command as BlockType, command === "checklist" ? [] : null); }}
                        buttonClassName="block-action"
                    />
                )}
                <div className="comment-block__body">
                    <div className="comment-block__head">
                        <MessageSquare size={13} aria-hidden="true" />
                        <strong>{by.name}</strong>
                        <span>{commentWhen(block.createdAt)}{edited ? " (edited)" : ""}</span>
                    </div>
                    {mine ? (
                        <RichText
                            text={value}
                            spans={block.spans}
                            blockFormat={block.format}
                            placeholder="Write a comment..."
                            focused={focused}
                            onChange={handleChange}
                            onFormatSpans={(spans) => onFormatSpans?.(block.id, spans)}
                            onShiftEnter={() => onCreateBlockAfter?.(block.id)}
                            onBackspaceEmpty={() => onDeleteBlock?.(block.id)}
                        />
                    ) : (
                        <p className="comment-block__text">{value}</p>
                    )}
                </div>
            </div>
        </div>
    );
}

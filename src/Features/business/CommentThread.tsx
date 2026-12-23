// ======================================================
// CommentThread.tsx
// ------------------------------------------------------
// 2026-12-13 (Shaq): the comments for a place (a team's talk, a channel,
// a chat with one person, or a shared page or task).
// 2026-12-19 (Shaq): it's a notebook now, not a separate message box.
// Every message is a notebook block. The first block you write is a
// comment (your name and the date on top, everything a text block can
// do), and the + at its side turns it into any other block, the same as
// in a notebook. Shift + Enter or Send posts it. Your own blocks stay
// editable; other people's are read only. The space's owner and team
// editors can remove anyone's block (not in a chat between two people).
// Storage: teamComments.ts (one comment = one block). Rules:
// firestore.rules, match /comments.
// 2026-12-22 (Shaq): a small line under each comment with a heart (it
// fills, pops and stays purple; Components/LikeButton.tsx) and a reply
// bubble. A reply opens a box right under the comment and sits indented
// under it. Replies stay one step in, like the Feedback Board: replying
// to a reply answers the same comment.
// ======================================================

import { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, SendHorizontal, X } from "lucide-react";
import LikeButton from "../../Components/LikeButton";
import type { Block, BlockType, FormatSpan } from "../notes/types";
import type { ChecklistItem } from "../../Components/Checklist";
import BlockRenderer from "../notes/editor/BlockRenderer";
import {
    commentTime,
    editComment,
    likeComment,
    postComment,
    removeComment,
    watchComments,
    type CommentBlockData,
    type CommentPlace,
    type TeamComment,
} from "./teamComments";

interface Props {
    businessId: string;
    place: CommentPlace;
    myUid: string;
    myName: string;
    canModerate: boolean;   // owner or team editor: may remove anyone's block
    placeholder?: string;
    onCount?: (n: number) => void;
    // 2026-12-19 (Shaq): "chat" = the Chat page (fills the space).
    variant?: "comments" | "chat";
}

const CHAT_TYPES = ["comment", "text", "heading", "list", "checklist", "divider"] as const;
const SAVE_AFTER_MS = 700;

function iso(d: Date | null): string {
    return (d ?? new Date()).toISOString();
}

// One stored comment as a notebook block.
function toBlock(c: TeamComment): Block {
    const type = c.block?.type ?? "comment";
    const content = type === "checklist" ? (c.block?.items ?? []) : type === "divider" ? null : c.text;
    return {
        id: c.id,
        pageId: "chat",
        type,
        content,
        ...(c.block?.spans?.length ? { spans: c.block.spans } : {}),
        ...(type === "list" && c.block?.titled ? { titled: true } : {}),
        ...(type === "comment" ? { by: { uid: c.authorUid, name: c.authorName || "Someone" } } : {}),
        createdAt: iso(c.createdAt),
        updatedAt: iso(c.editedAt ?? c.createdAt),
    } as Block;
}

// A block's plain words (for previews) and the rest of it, for storage.
function fromBlock(block: Block): { text: string; data: CommentBlockData } {
    const type = (CHAT_TYPES as readonly string[]).includes(block.type) ? (block.type as CommentBlockData["type"]) : "comment";
    if (type === "checklist") {
        const items = (Array.isArray(block.content) ? block.content as ChecklistItem[] : [])
            .map((i) => ({ id: i.id, text: i.text ?? "", checked: !!i.checked }));
        return { text: items.map((i) => `${i.checked ? "☑" : "☐"} ${i.text}`).join("\n") || "☐", data: { type, items } };
    }
    if (type === "divider") return { text: "—", data: { type } };
    const text = typeof block.content === "string" ? block.content : "";
    return { text, data: { type, ...(block.spans?.length ? { spans: block.spans as CommentBlockData["spans"] } : {}),
        ...(block.type === "list" && block.titled ? { titled: true } : {}) } };
}

// What a block holds when it changes type, the way the notebook carries it.
function convertContent(block: Block, type: BlockType): unknown {
    const words = typeof block.content === "string"
        ? block.content
        : Array.isArray(block.content) ? (block.content as ChecklistItem[]).map((i) => i.text).join("\n") : "";
    if (type === "divider") return null;
    if (type === "checklist") {
        const lines = words.split("\n").filter((l) => l.trim());
        return (lines.length ? lines : [""]).map((text) => ({ id: crypto.randomUUID(), text, checked: false }));
    }
    return words;
}

function hasWords(block: Block): boolean {
    if (block.type === "divider") return true;
    if (Array.isArray(block.content)) return (block.content as ChecklistItem[]).some((i) => i.text.trim());
    return typeof block.content === "string" && block.content.trim() !== "";
}

function freshDraft(myUid: string, myName: string): Block {
    const now = new Date().toISOString();
    return { id: "draft", pageId: "chat", type: "comment", content: "", by: { uid: myUid, name: myName }, createdAt: now, updatedAt: now } as Block;
}

export default function CommentThread({ businessId, place, myUid, myName, canModerate, placeholder = "Write a comment…", onCount, variant = "comments" }: Props) {
    const [comments, setComments] = useState<TeamComment[]>([]);
    const [error, setError] = useState("");
    const [draft, setDraftState] = useState<Block>(() => freshDraft(myUid, myName));
    // What's typed in the box. Kept in a ref so typing doesn't redraw the
    // whole list on every key (the editor holds the words itself).
    const draftRef = useRef<Block>(draft);
    const [canSend, setCanSend] = useState(false);
    const setDraft = (next: Block, redraw = true) => {
        draftRef.current = next;
        setCanSend(hasWords(next));
        if (redraw) setDraftState(next);
    };
    const [sending, setSending] = useState(false);
    // The comment you're answering (always a top-level one), or null.
    const [replyTo, setReplyTo] = useState<string | null>(null);
    // A new editor for each new message, so the box starts empty.
    const [draftNo, setDraftNo] = useState(0);
    // Your unsaved edits, so the live list doesn't undo what you're typing.
    const [mineEdits, setMineEdits] = useState<Record<string, Block>>({});
    const timers = useRef<Record<string, number>>({});
    const endRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setError("");
        return watchComments(businessId, place, (list) => { setComments(list); onCount?.(list.length); }, (e) => {
            setError(e instanceof Error ? e.message : "Couldn't load the comments.");
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [businessId, place.on, place.teamId, place.on === "shared" ? place.sharedId : ""]);

    useEffect(() => {
        if (variant === "chat") endRef.current?.scrollIntoView({ block: "nearest" });
    }, [comments.length, variant]);

    const blocks = useMemo(() => comments.map((c) => mineEdits[c.id] ?? toBlock(c)), [comments, mineEdits]);
    const byId = useMemo(() => new Map(comments.map((c) => [c.id, c])), [comments]);

    // ── Your blocks already posted ──
    function saveSoon(next: Block) {
        setMineEdits((m) => ({ ...m, [next.id]: next }));
        window.clearTimeout(timers.current[next.id]);
        timers.current[next.id] = window.setTimeout(() => {
            if (!hasWords(next)) return;
            const { text, data } = fromBlock(next);
            editComment(businessId, next.id, text, data)
                .then(() => setMineEdits((m) => { const rest = { ...m }; delete rest[next.id]; return rest; }))
                .catch((e) => setError(e instanceof Error ? e.message : "Couldn't save that."));
        }, SAVE_AFTER_MS);
    }
    const current = (id: string) => (id === "draft" ? draftRef.current : blocks.find((b) => b.id === id));

    function onUpdateBlock(id: string, content: unknown) {
        const block = current(id);
        if (!block) return;
        const next = { ...block, content, updatedAt: new Date().toISOString() } as Block;
        if (id === "draft") setDraft(next, false); else saveSoon(next);
    }
    function onFormatSpans(id: string, spans: FormatSpan[] | undefined) {
        const block = current(id);
        if (!block) return;
        const next = { ...block, spans } as Block;
        if (id === "draft") setDraft(next, false); else saveSoon(next);
    }
    function onConvertBlock(id: string, type: BlockType) {
        // A task belongs to someone's own task list, so it isn't a chat block.
        if (!(CHAT_TYPES as readonly string[]).includes(type)) return;
        const block = current(id);
        if (!block || block.type === type) return;
        const next = {
            ...block, type, content: convertContent(block, type),
            ...(type === "comment" ? { by: { uid: myUid, name: myName } } : {}),
            ...(type === "divider" || type === "checklist" ? { spans: undefined } : {}),
            // 2026-12-22 (Shaq): a new list's first line is its title.
            titled: type === "list" ? true : undefined,
        } as Block;
        if (id === "draft") setDraft(next); else saveSoon(next);
    }
    function onDeleteBlock(id: string) {
        if (id === "draft") { setDraft(freshDraft(myUid, myName)); setDraftNo((n) => n + 1); return; }
        removeComment(businessId, id).catch((e) => setError(e instanceof Error ? e.message : "Couldn't remove it."));
    }

    async function send() {
        const draft = draftRef.current;
        if (sending || !hasWords(draft)) return;
        setSending(true);
        setError("");
        // 2026-12-22 (Shaq): the box empties right away, so what you type
        // next isn't wiped when a slow send finishes. If it fails, your
        // words come back.
        const parent = replyTo && byId.has(replyTo) ? replyTo : null;
        setDraft(freshDraft(myUid, myName));
        setDraftNo((n) => n + 1);
        setReplyTo(null);
        try {
            const { text, data } = fromBlock(draft);
            await postComment(businessId, place, text, myName, parent, data);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't post that.");
            setDraft(draft);
            setDraftNo((n) => n + 1);
            setReplyTo(parent);
        } finally {
            setSending(false);
        }
    }

    const renderer = (block: Block) => (
        <BlockRenderer
            block={block}
            tasks={[]}
            onUpdateBlock={onUpdateBlock}
            onCreateBlockAfter={(id) => { if (id === "draft") void send(); }}
            onDeleteBlock={onDeleteBlock}
            onConvertBlock={(id, type) => onConvertBlock(id, type)}
            onEditTask={() => {}}
            onDeleteTask={() => {}}
            onFormatSpans={onFormatSpans}
        />
    );

    function startReply(c: TeamComment) {
        const top = c.parentId && byId.has(c.parentId) ? c.parentId : c.id;
        setDraft(freshDraft(myUid, myName));
        setDraftNo((n) => n + 1);
        setReplyTo(top);
    }
    function cancelReply() {
        setDraft(freshDraft(myUid, myName));
        setDraftNo((n) => n + 1);
        setReplyTo(null);
    }
    const replyCount = (id: string) => comments.filter((c) => c.parentId === id).length;
    // The reply box goes after the last reply of the comment you're answering.
    const replyBoxAfter = (index: number) => {
        if (!replyTo) return false;
        const c = byId.get(blocks[index].id);
        if (!c || (c.id !== replyTo && c.parentId !== replyTo)) return false;
        const next = blocks[index + 1] ? byId.get(blocks[index + 1].id) : undefined;
        return !next || next.parentId !== replyTo;
    };
    const sendButton = (
        <button type="button" className="btn-primary comment-thread__send" disabled={sending || !canSend} onClick={() => void send()}
            title="Send (Shift + Enter)" aria-label="Send">
            <SendHorizontal size={15} aria-hidden="true" />
        </button>
    );

    return (
        <div className={`comment-thread comment-thread--blocks${variant === "chat" ? " comment-thread--chat" : ""}`}>
            {error && <p className="business-error" role="alert">{error}</p>}
            <div className="comment-thread__blocks">
                {blocks.length === 0 && (
                    <p className="comment-thread__empty"><MessageCircle size={14} aria-hidden="true" /> {variant === "chat" ? "No messages yet. Say hello." : "No comments yet."}</p>
                )}
                {blocks.map((block, index) => {
                    const c = byId.get(block.id);
                    const mine = c?.authorUid === myUid;
                    const isReply = Boolean(c?.parentId && byId.has(c.parentId));
                    const liked = Boolean(c?.likes.includes(myUid));
                    const replies = c && !isReply ? replyCount(c.id) : 0;
                    return (
                        <div key={block.id} className="comment-thread__item">
                        <div className={`comment-thread__block${mine ? " comment-thread__block--mine" : ""}${isReply ? " comment-thread__block--reply" : ""}`}>
                            {/* Only comment blocks carry the name themselves. */}
                            {block.type !== "comment" && c && (
                                <div className="comment-block__head"><strong>{c.authorName || "Someone"}</strong><span>{commentTime(c.createdAt)}</span></div>
                            )}
                            {mine ? renderer(block) : <div inert>{renderer(block)}</div>}
                            {!mine && canModerate && place.on !== "direct" && (
                                <button type="button" className="comment-thread__remove" title="Remove" aria-label="Remove this"
                                    onClick={() => onDeleteBlock(block.id)}><X size={12} aria-hidden="true" /></button>
                            )}
                            {c && (
                                <div className="comment-actions">
                                    <LikeButton liked={liked} count={c.likes.length}
                                        onToggle={() => likeComment(businessId, c.id, !liked).catch((e) => setError(e instanceof Error ? e.message : "Couldn't save your like."))} />
                                    <button type="button" onClick={() => startReply(c)} title="Reply" aria-label={`Reply to ${c.authorName || "this"}`}>
                                        <MessageCircle size={15} aria-hidden="true" />
                                        <span>{replies > 0 ? `${replies} ${replies === 1 ? "reply" : "replies"}` : "Reply"}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                        {replyBoxAfter(index) && (
                            <>
                                <div className="comment-thread__reply-label">
                                    Replying to {byId.get(replyTo!)?.authorName || "this comment"}
                                    <button type="button" onClick={cancelReply}>Cancel</button>
                                </div>
                                <div className="comment-thread__reply-box" aria-label="Write a reply">
                                    <div key={draftNo} className="comment-thread__draft-block">{renderer(draft)}</div>
                                    {sendButton}
                                </div>
                            </>
                        )}
                        </div>
                    );
                })}
                <div ref={endRef} />
            </div>
            {/* While you reply, the box sits under that comment instead. */}
            {!(replyTo && byId.has(replyTo)) && (
                <div className="comment-thread__draft" aria-label={placeholder}>
                    <div key={draftNo} className="comment-thread__draft-block">{renderer(draft)}</div>
                    {sendButton}
                </div>
            )}
        </div>
    );
}

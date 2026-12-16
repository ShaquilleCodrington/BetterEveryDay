// ======================================================
// CommentThread.tsx
// ------------------------------------------------------
// 2026-12-13 (Shaq): the comment block. One live list of comments for a
// place (a team's comment space, or a shared page or task), with a box to
// write in. Each comment shows who wrote it and when (server time). You
// can reply, change your own words, or remove your own comment; the
// space's owner and team editors can remove any comment.
// Storage: teamComments.ts. Rules: firestore.rules, match /comments.
// ======================================================

import { useEffect, useState } from "react";
import { Maximize2, MessageCircle, Minimize2 } from "lucide-react";
import {
    COMMENT_MAX,
    commentTime,
    editComment,
    postComment,
    removeComment,
    watchComments,
    type CommentPlace,
    type TeamComment,
} from "./teamComments";

interface Props {
    businessId: string;
    place: CommentPlace;
    myUid: string;
    myName: string;
    canModerate: boolean;   // owner or team editor: may remove anyone's comment
    placeholder?: string;
    onCount?: (n: number) => void;
}

function Composer({ placeholder, initial = "", submitLabel, onSubmit, onCancel, autoFocus }: {
    placeholder: string;
    initial?: string;
    submitLabel: string;
    onSubmit: (text: string) => Promise<void>;
    onCancel?: () => void;
    autoFocus?: boolean;
}) {
    const [text, setText] = useState(initial);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    // 2026-12-16 (Shaq): a bigger box, and a button to make it bigger still,
    // because dragging the corner isn't known and doesn't work on phones.
    const [big, setBig] = useState(false);

    async function submit() {
        if (!text.trim() || busy) return;
        setBusy(true);
        setError("");
        try {
            await onSubmit(text);
            setText("");
        } catch (e) {
            console.error("[comments] save failed", e);
            setError("Couldn't save that. Check your connection and try again.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className={`comment-composer${big ? " comment-composer--big" : ""}`}>
            <textarea
                value={text}
                placeholder={placeholder}
                maxLength={COMMENT_MAX}
                rows={4}
                autoFocus={autoFocus}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    // Ctrl+Enter (or Cmd+Enter) sends; plain Enter is a new line.
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); }
                    if (e.key === "Escape" && onCancel) onCancel();
                }}
            />
            <div className="comment-composer__actions">
                <button type="button" className="comment-composer__size" onClick={() => setBig(!big)} aria-pressed={big}>
                    {big ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
                    {big ? "Smaller box" : "Bigger box"}
                </button>
                {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
                <button type="button" className="btn-primary" disabled={!text.trim() || busy} onClick={() => void submit()}>{submitLabel}</button>
            </div>
            {error && <p className="reminders-warn">{error}</p>}
        </div>
    );
}

export default function CommentThread({ businessId, place, myUid, myName, canModerate, placeholder = "Write a comment…", onCount }: Props) {
    const [comments, setComments] = useState<TeamComment[] | null>(null);
    const [error, setError] = useState("");
    const [replyTo, setReplyTo] = useState<string | null>(null);
    const [editing, setEditing] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<string | null>(null);
    const placeKey = place.on === "team" ? `team:${place.teamId}` : `shared:${place.sharedId}`;

    useEffect(() => {
        setComments(null);
        setError("");
        return watchComments(businessId, place, (list) => { setComments(list); onCount?.(list.length); }, (e) => {
            console.error("[comments] listen failed", e);
            setError("Couldn't load the comments. Check your connection.");
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [businessId, placeKey, place.teamId]);

    return (
        <div className="comment-thread">
            {error && <p className="reminders-warn">{error}</p>}
            {comments === null && !error && <p className="business-muted">Loading comments…</p>}
            {comments?.length === 0 && <p className="business-muted">No comments yet. Start the conversation.</p>}

            {comments?.map((c) => {
                const mine = c.authorUid === myUid;
                return (
                    <article key={c.id} className={`comment${c.parentId ? " comment--reply" : ""}`}>
                        <header className="comment__head">
                            <strong>{mine ? "You" : c.authorName || "Someone"}</strong>
                            <time dateTime={c.createdAt?.toISOString()}>{commentTime(c.createdAt)}</time>
                            {c.editedAt && <span className="business-muted" title={`Changed ${commentTime(c.editedAt)}`}>· edited</span>}
                        </header>

                        {editing === c.id ? (
                            <Composer
                                placeholder="Change your comment…"
                                initial={c.text}
                                submitLabel="Save"
                                autoFocus
                                onCancel={() => setEditing(null)}
                                onSubmit={async (text) => { await editComment(businessId, c.id, text); setEditing(null); }}
                            />
                        ) : (
                            <p className="comment__text">{c.text}</p>
                        )}

                        {editing !== c.id && (
                            <div className="comment__actions">
                                {!c.parentId && <button type="button" onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}><MessageCircle size={12} aria-hidden="true" /> Reply</button>}
                                {mine && <button type="button" onClick={() => setEditing(c.id)}>Edit</button>}
                                {(mine || canModerate) && (confirming === c.id ? (
                                    <span className="comment__confirm">
                                        Remove this comment?
                                        <button type="button" onClick={() => { setConfirming(null); void removeComment(businessId, c.id); }}>Remove</button>
                                        <button type="button" onClick={() => setConfirming(null)}>Keep</button>
                                    </span>
                                ) : (
                                    <button type="button" onClick={() => setConfirming(c.id)}>Remove</button>
                                ))}
                            </div>
                        )}

                        {replyTo === c.id && (
                            <div className="comment--reply">
                                <Composer
                                    placeholder={`Reply to ${mine ? "yourself" : c.authorName || "this comment"}…`}
                                    submitLabel="Reply"
                                    autoFocus
                                    onCancel={() => setReplyTo(null)}
                                    onSubmit={async (text) => { await postComment(businessId, place, text, myName, c.id); setReplyTo(null); }}
                                />
                            </div>
                        )}
                    </article>
                );
            })}

            <Composer placeholder={placeholder} submitLabel="Post" onSubmit={(text) => postComment(businessId, place, text, myName)} />
        </div>
    );
}

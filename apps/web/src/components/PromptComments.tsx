"use client";
import Link from "next/link";
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import type { FormState } from "@/app/actions";
import { addPromptComment, deletePromptComment, editPromptComment, hidePromptComment, pinPromptComment, togglePromptCommentLike } from "@/app/s/actions";
import { Avatar } from "./Avatar";
import { Heart } from "./PromptLike";
import { ReportButton } from "./ReportButton";
import { SubmitButton } from "./SubmitButton";
import { HumanCheck } from "./HumanCheck";

export interface CommentData {
  id: string; body: string; hidden: boolean; likeCount: number; liked: boolean; edited: boolean; createdAt: string; ago: string;
  author: { id: string; username: string; displayName: string; avatarKey: string | null };
  replies: CommentData[];
}

interface Ctx { promptId: string; viewerId: string | null; isCreator: boolean; isAdmin: boolean; pinnedId: string | null; open: boolean }

export function PromptCommentForm({ promptId, parentId = null, placeholder = "Add a comment", onDone }: { promptId: string; parentId?: string | null; placeholder?: string; onDone?: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(addPromptComment.bind(null, promptId, parentId), {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      form.current?.reset();
      onDone?.();
    }
  }, [state, onDone]);
  return (
    <form ref={form} action={action} className="space-y-2">
      <textarea name="body" required maxLength={2000} rows={parentId ? 2 : 3} placeholder={placeholder} aria-label={placeholder} className="input resize-y" />
      <HumanCheck resetOn={state} />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end gap-2">
        {onDone && <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>Cancel</button>}
        <SubmitButton className="btn btn-primary btn-sm" pendingText="Posting...">{parentId ? "Reply" : "Comment"}</SubmitButton>
      </div>
    </form>
  );
}

function EditForm({ comment, onDone }: { comment: CommentData; onDone: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(editPromptComment.bind(null, comment.id), {});
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="mt-1 space-y-2">
      <textarea name="body" required maxLength={2000} rows={3} defaultValue={comment.body} aria-label="Edit your comment" className="input resize-y" />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>Cancel</button>
        <SubmitButton className="btn btn-primary btn-sm" pendingText="Saving...">Save</SubmitButton>
      </div>
    </form>
  );
}

function CommentLike({ comment, signedIn }: { comment: CommentData; signedIn: boolean }) {
  const [state, flip] = useOptimistic({ liked: comment.liked, count: comment.likeCount }, (s) => ({ liked: !s.liked, count: s.count + (s.liked ? -1 : 1) }));
  const [, start] = useTransition();
  const cls = `inline-flex cursor-pointer items-center gap-1 hover:text-ink ${state.liked ? "text-sun" : ""}`;
  if (!signedIn) return <a href="/signin" aria-label={`Sign in to like this comment. ${state.count} likes`} className={cls}><Heart on={false} size={14} /> {state.count || ""}</a>;
  return (
    <button type="button" aria-pressed={state.liked} aria-label={`Like comment. ${state.count} likes`} className={cls} onClick={() => start(async () => { flip(null); await togglePromptCommentLike(comment.id); })}>
      <Heart on={state.liked} size={14} /> {state.count || ""}
    </button>
  );
}

const LINK = "cursor-pointer hover:text-ink";

function Comment({ c, ctx, reply }: { c: CommentData; ctx: Ctx; reply: boolean }) {
  const [mode, setMode] = useState<"" | "reply" | "edit">("");
  const [, start] = useTransition();
  const mine = ctx.viewerId === c.author.id;
  const canModerate = ctx.isCreator || ctx.isAdmin;
  // Offered while the five-minute window is open; the server enforces it.
  const editable = mine && Date.now() - new Date(c.createdAt).getTime() < 5 * 60_000;
  const pinned = ctx.pinnedId === c.id;
  return (
    <div className={`flex gap-3 ${c.hidden ? "opacity-60" : ""}`}>
      <Link href={`/@${c.author.username}`} aria-label={`${c.author.displayName}'s profile`} className="shrink-0"><Avatar name={c.author.displayName} src={c.author.avatarKey} size={reply ? 28 : 36} /></Link>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <Link href={`/@${c.author.username}`} className="inline-flex min-h-6 items-center font-medium hover:underline">{c.author.displayName}</Link>
          <span className="text-xs text-dim">{c.ago}{c.edited ? " · edited" : ""}</span>
          {pinned && <span className="badge text-sun">Pinned by creator</span>}
          {c.hidden && <span className="badge">Hidden</span>}
        </p>
        {mode === "edit" ? <EditForm comment={c} onDone={() => setMode("")} /> : <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed">{c.body}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-dim">
          <CommentLike comment={c} signedIn={!!ctx.viewerId} />
          {ctx.open && ctx.viewerId && !c.hidden && <button type="button" className={LINK} onClick={() => setMode(mode === "reply" ? "" : "reply")}>Reply</button>}
          {editable && mode !== "edit" && <button type="button" className={LINK} onClick={() => setMode("edit")}>Edit</button>}
          {(mine || ctx.isAdmin) && <button type="button" className={LINK} onClick={() => { if (confirm("Delete this comment?")) start(() => deletePromptComment(c.id)); }}>Delete</button>}
          {ctx.isCreator && !reply && !c.hidden && <button type="button" className={LINK} onClick={() => start(() => pinPromptComment(ctx.promptId, pinned ? null : c.id))}>{pinned ? "Unpin" : "Pin"}</button>}
          {canModerate && !mine && <button type="button" className={LINK} onClick={() => start(() => hidePromptComment(c.id, !c.hidden))}>{c.hidden ? "Unhide" : "Hide"}</button>}
          {!mine && <ReportButton targetType="PROMPT_COMMENT" targetId={c.id} signedIn={!!ctx.viewerId} className={LINK} />}
        </div>
        {mode === "reply" && <div className="mt-3"><PromptCommentForm promptId={ctx.promptId} parentId={c.id} placeholder={`Reply to ${c.author.displayName}`} onDone={() => setMode("")} /></div>}
        {c.replies.length > 0 && <div className="mt-4 space-y-4">{c.replies.map((r) => <Comment key={r.id} c={r} ctx={ctx} reply />)}</div>}
      </div>
    </div>
  );
}

export function PromptComments({ comments, ...ctx }: Ctx & { comments: CommentData[] }) {
  if (comments.length === 0) return <p className="py-6 text-sm text-dim">{ctx.open ? "No comments yet. Say what you would do in this world." : "No comments."}</p>;
  return <div className="space-y-7">{comments.map((c) => <Comment key={c.id} c={c} ctx={ctx} reply={false} />)}</div>;
}

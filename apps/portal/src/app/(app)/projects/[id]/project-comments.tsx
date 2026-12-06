"use client";

import type { PortalComment } from "@buildx/db/queries/portal";
import { ConfirmDialog } from "@buildx/ui/blocks/confirm-dialog";
import { Avatar, AvatarFallback, AvatarImage, initials } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { timeAgo } from "@buildx/utils";
import { Heart, MessageSquare, Reply, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useState } from "react";
import { firstError } from "@/lib/action-errors";
import {
  addCommentAction,
  deleteCommentAction,
  toggleCommentLikeAction,
} from "../comments-actions";

function CommentItem({
  comment,
  projectId,
  viewerId,
  isReply = false,
}: {
  comment: PortalComment;
  projectId: string;
  viewerId: string;
  isReply?: boolean;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const [liked, setLiked] = useState(comment.likedByMe);
  const [likeCount, setLikeCount] = useState(comment.likeCount);

  const replyAction = useAction(addCommentAction, {
    onSuccess: () => {
      setReplyBody("");
      setReplyOpen(false);
      toast.success("Reply posted.");
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not post reply."),
  });

  const likeAction = useAction(toggleCommentLikeAction, {
    onError: ({ error }) => {
      setLiked(comment.likedByMe);
      setLikeCount(comment.likeCount);
      toast.error(firstError(error) ?? "Could not update like.");
    },
  });

  const deleteAction = useAction(deleteCommentAction, {
    onSuccess: () => toast.success("Comment deleted."),
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not delete comment."),
  });

  const isMine = comment.author.id === viewerId;

  return (
    <div className={cn("grid gap-3", isReply && "border-border/70 border-l-2 pl-4")}>
      <div className="flex items-start gap-3">
        <Avatar className="size-8 shrink-0">
          {comment.author.avatarUrl ? <AvatarImage src={comment.author.avatarUrl} alt="" /> : null}
          <AvatarFallback className="text-xs">{initials(comment.author.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {comment.author.handle ? (
              <Link
                href={`${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/u/${comment.author.handle}`}
                target="_blank"
                rel="noreferrer"
                className="text-foreground font-semibold hover:underline"
              >
                {comment.author.name}
              </Link>
            ) : (
              <span className="text-foreground font-semibold">{comment.author.name}</span>
            )}
            {comment.author.departmentCode ? (
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {comment.author.departmentCode}
              </Badge>
            ) : null}
            <span className="text-muted-foreground">{timeAgo(comment.createdAt)}</span>
          </div>
          <p className="text-sm leading-relaxed whitespace-pre-line">{comment.body}</p>
          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            <button
              type="button"
              disabled={likeAction.isPending}
              onClick={() => {
                const nextLiked = !liked;
                setLiked(nextLiked);
                setLikeCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
                likeAction.execute({ commentId: comment.id, projectId });
              }}
              aria-pressed={liked}
              className={cn(
                "inline-flex items-center gap-1 text-xs font-medium transition-colors",
                liked ? "text-danger" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Heart className={cn("size-3.5", liked && "fill-current")} aria-hidden />
              <span>{likeCount}</span>
              <span className="sr-only">{liked ? "Unlike comment" : "Like comment"}</span>
            </button>

            {!isReply ? (
              <button
                type="button"
                onClick={() => setReplyOpen((o) => !o)}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs font-medium"
              >
                <Reply className="size-3.5" aria-hidden />
                Reply
              </button>
            ) : null}

            {isMine ? (
              <ConfirmDialog
                trigger={
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-danger inline-flex items-center gap-1 text-xs font-medium"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Delete
                  </button>
                }
                title="Delete comment?"
                description="This removes your comment from the discussion."
                confirmLabel="Delete"
                onConfirm={async () => {
                  await deleteAction.executeAsync({ commentId: comment.id, projectId });
                }}
              />
            ) : null}
          </div>

          {replyOpen ? (
            <form
              className="mt-2 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!replyBody.trim()) return;
                replyAction.execute({ projectId, parentId: comment.id, body: replyBody });
              }}
            >
              <Textarea
                rows={2}
                maxLength={2000}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={`Reply to ${comment.author.name}…`}
                aria-label={`Reply to ${comment.author.name}`}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setReplyOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={replyAction.isPending || !replyBody.trim()}
                >
                  {replyAction.isPending ? "Posting…" : "Post reply"}
                </Button>
              </div>
            </form>
          ) : null}
        </div>
      </div>

      {comment.replies.length ? (
        <div className="ml-8 grid gap-3">
          {comment.replies.map((r) => (
            <CommentItem key={r.id} comment={r} projectId={projectId} viewerId={viewerId} isReply />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ProjectComments({
  projectId,
  viewerId,
  comments,
}: {
  projectId: string;
  viewerId: string;
  comments: PortalComment[];
}) {
  const [body, setBody] = useState("");
  const { execute, isPending } = useAction(addCommentAction, {
    onSuccess: () => {
      setBody("");
      toast.success("Comment added.");
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not add comment."),
  });

  const totalCount = comments.reduce((acc, c) => acc + 1 + c.replies.length, 0);

  return (
    <section aria-labelledby="discussion-heading" className="grid gap-5">
      <div className="flex items-center gap-2">
        <MessageSquare className="text-primary size-4" aria-hidden />
        <h2 id="discussion-heading" className="text-base font-semibold">
          Community Discussion ({totalCount})
        </h2>
      </div>

      <form
        className="grid gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) return;
          execute({ projectId, body });
        }}
      >
        <Textarea
          rows={3}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share constructive feedback, ask about the architecture, or congratulate the team (text only)…"
          aria-label="Add a comment"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs">{body.length}/2000</span>
          <Button type="submit" size="sm" disabled={isPending || !body.trim()}>
            {isPending ? "Posting…" : "Post comment"}
          </Button>
        </div>
      </form>

      {comments.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
          No comments yet. Start the discussion!
        </p>
      ) : (
        <div className="grid gap-5 divide-y">
          {comments.map((c) => (
            <div key={c.id} className="pt-5 first:pt-0">
              <CommentItem comment={c} projectId={projectId} viewerId={viewerId} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

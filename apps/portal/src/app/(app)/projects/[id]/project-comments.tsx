"use client";

import type { PortalComment } from "@buildx/db/queries/portal";
import { ConfirmDialog } from "@buildx/ui/blocks/confirm-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { formatStudentTag, initials, timeAgo } from "@buildx/utils";
import { ArrowUpDown, Heart, Info, MessageSquare, Reply, Send, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useMemo, useState } from "react";
import { firstError } from "@/lib/action-errors";
import {
  addCommentAction,
  deleteCommentAction,
  toggleCommentLikeAction,
} from "../comments-actions";

type ViewerProfile = {
  id: string;
  fullName: string | null;
  rollNumber: string | null;
  avatarUrl: string | null;
};

function CommentItem({
  comment,
  projectId,
  viewerId,
  creatorIds,
  isReply = false,
}: {
  comment: PortalComment;
  projectId: string;
  viewerId: string;
  creatorIds: string[];
  isReply?: boolean;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const [liked, setLiked] = useState(comment.likedByMe);
  const [likeCount, setLikeCount] = useState(comment.likeCount);

  const authorTag = formatStudentTag(comment.author.name, comment.author.rollNumber);
  const isCreator = creatorIds.includes(comment.author.id);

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
        <Avatar className="size-9 shrink-0">
          {comment.author.avatarUrl ? <AvatarImage src={comment.author.avatarUrl} alt="" /> : null}
          <AvatarFallback className="text-xs">{initials(comment.author.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-foreground font-semibold">{authorTag}</span>
            {isCreator ? (
              <span className="bg-accent-brand/10 text-accent-brand rounded-md px-2 py-0.5 text-[11px] font-semibold">
                Project Creator
              </span>
            ) : comment.author.departmentCode ? (
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {comment.author.departmentCode}
              </Badge>
            ) : null}
            <span className="text-muted-foreground">{timeAgo(comment.createdAt)}</span>
          </div>
          <p className="text-foreground/90 text-sm leading-relaxed whitespace-pre-line">
            {comment.body}
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1">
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
                "inline-flex items-center gap-1.5 text-xs font-medium transition-colors",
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
                placeholder={`Reply to ${authorTag}…`}
                aria-label={`Reply to ${authorTag}`}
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
        <div className="ml-8 grid gap-3 pt-1">
          {comment.replies.map((r) => (
            <CommentItem
              key={r.id}
              comment={r}
              projectId={projectId}
              viewerId={viewerId}
              creatorIds={creatorIds}
              isReply
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ProjectComments({
  projectId,
  viewerId,
  viewerProfile,
  creatorIds,
  comments,
}: {
  projectId: string;
  viewerId: string;
  viewerProfile: ViewerProfile;
  creatorIds: string[];
  comments: PortalComment[];
}) {
  const [body, setBody] = useState("");
  const [sortBy, setSortBy] = useState<"top" | "newest">("top");
  const { execute, isPending } = useAction(addCommentAction, {
    onSuccess: () => {
      setBody("");
      toast.success("Comment posted.");
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not add comment."),
  });

  const viewerTag = formatStudentTag(viewerProfile.fullName, viewerProfile.rollNumber);
  const viewerIsCreator = creatorIds.includes(viewerId);
  const totalCount = comments.reduce((acc, c) => acc + 1 + c.replies.length, 0);

  const sortedComments = useMemo(() => {
    const list = [...comments];
    if (sortBy === "top") {
      list.sort(
        (a, b) =>
          b.likeCount - a.likeCount ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return list;
  }, [comments, sortBy]);

  return (
    <section
      id="discussion"
      aria-labelledby="discussion-heading"
      className="bg-card border-border grid gap-5 rounded-2xl border p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="bg-accent-brand/10 text-accent-brand flex size-10 shrink-0 items-center justify-center rounded-xl">
            <MessageSquare className="size-5" aria-hidden />
          </div>
          <div>
            <h2 id="discussion-heading" className="text-lg font-bold tracking-tight">
              Project Discussion{" "}
              <span className="text-accent-brand">({totalCount})</span>
            </h2>
            <p className="text-muted-foreground mt-0.5 text-sm">
              Share your thoughts, appreciate the work and suggest improvements to help fellow
              students innovate.
            </p>
          </div>
        </div>

        <label className="relative inline-flex items-center">
          <ArrowUpDown
            className="text-muted-foreground pointer-events-none absolute left-3 size-3.5"
            aria-hidden
          />
          <select
            aria-label="Sort comments"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "top" | "newest")}
            className="border-border bg-background text-foreground h-9 rounded-xl border pr-3 pl-8 text-xs font-medium shadow-2xs focus:outline-none"
          >
            <option value="top">Top Comments</option>
            <option value="newest">Newest First</option>
          </select>
        </label>
      </div>

      <form
        className="border-border/90 bg-background grid gap-3 rounded-2xl border p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) return;
          execute({ projectId, body });
        }}
      >
        <div className="flex items-center gap-2.5">
          <Avatar className="size-8 shrink-0">
            {viewerProfile.avatarUrl ? (
              <AvatarImage src={viewerProfile.avatarUrl} alt="" />
            ) : null}
            <AvatarFallback className="text-xs">
              {initials(viewerProfile.fullName)}
            </AvatarFallback>
          </Avatar>
          <span className="text-foreground text-sm font-semibold">{viewerTag}</span>
          {viewerIsCreator ? (
            <span className="bg-accent-brand/10 text-accent-brand rounded-md px-2 py-0.5 text-[11px] font-semibold">
              Project Creator
            </span>
          ) : null}
        </div>

        <Textarea
          rows={3}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share constructive feedback, ask technical questions, or suggest improvements..."
          aria-label="Add a comment"
          className="border-border/80 bg-muted/30 min-h-24 resize-y rounded-xl"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Info className="size-3.5 shrink-0" aria-hidden />
            <span>
              Your registered name and roll number (
              <strong className="text-foreground font-semibold">{viewerTag}</strong>) will be
              visible to authenticated Build-X students. Plain text only — GIFs, stickers, and
              media attachments are disabled.
            </span>
          </p>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-muted-foreground text-xs tabular-nums">{body.length}/2000</span>
            <Button
              type="submit"
              size="sm"
              disabled={isPending || !body.trim()}
              className="bg-accent-brand hover:bg-accent-brand/90 rounded-xl text-white"
            >
              <Send className="size-3.5" aria-hidden />
              {isPending ? "Posting…" : "Post Comment"}
            </Button>
          </div>
        </div>
      </form>

      {sortedComments.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
          No comments yet. Be the first to appreciate this build or suggest an improvement!
        </p>
      ) : (
        <div className="divide-border/70 grid gap-5 divide-y pt-1">
          {sortedComments.map((c) => (
            <div key={c.id} className="pt-5 first:pt-0">
              <CommentItem
                comment={c}
                projectId={projectId}
                viewerId={viewerId}
                creatorIds={creatorIds}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

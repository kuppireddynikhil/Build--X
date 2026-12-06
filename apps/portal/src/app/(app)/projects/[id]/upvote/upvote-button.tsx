"use client";

import { Button } from "@buildx/ui/components/button";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { ArrowUp, Heart } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { firstError } from "@/lib/action-errors";
import { toggleUpvoteAction } from "../../actions";

export function UpvoteButton({
  projectId,
  initialCount,
  initialUpvoted,
  backHref,
  variantStyle = "default",
  disabled = false,
  className,
}: {
  projectId: string;
  initialCount: number;
  initialUpvoted: boolean;
  backHref?: string;
  variantStyle?: "default" | "heartTile";
  disabled?: boolean;
  className?: string;
}) {
  const [upvoted, setUpvoted] = useState(initialUpvoted);
  const [count, setCount] = useState(initialCount);
  const { execute, isPending } = useAction(toggleUpvoteAction, {
    onSuccess: ({ data }) => {
      if (!data) return;
      setUpvoted(data.upvoted);
      setCount((c) => Math.max(0, c + (data.upvoted ? 1 : -1)));
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not update vote."),
  });

  if (variantStyle === "heartTile") {
    return (
      <Button
        type="button"
        variant="outline"
        aria-pressed={upvoted}
        disabled={isPending || disabled}
        title={disabled ? "Only published projects can be liked" : upvoted ? "Remove like" : "Like project"}
        onClick={() => execute({ projectId })}
        className={cn(
          "h-10 rounded-xl border-border/80 bg-background px-3 font-medium tabular-nums transition-colors",
          upvoted && "border-danger/40 bg-danger/5 text-danger hover:bg-danger/10",
          className,
        )}
      >
        <Heart
          className={cn("size-4 shrink-0", upvoted ? "fill-current text-danger" : "text-danger")}
          aria-hidden
        />
        <span>{count}</span>
      </Button>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <Button
        variant={upvoted ? "default" : "outline"}
        aria-pressed={upvoted}
        disabled={isPending || disabled}
        onClick={() => execute({ projectId })}
      >
        <ArrowUp className="size-4" aria-hidden /> {upvoted ? "Upvoted" : "Upvote"} · {count}
      </Button>
      {backHref ? (
        <a href={backHref} className="text-sm underline">
          Back to project
        </a>
      ) : null}
    </div>
  );
}

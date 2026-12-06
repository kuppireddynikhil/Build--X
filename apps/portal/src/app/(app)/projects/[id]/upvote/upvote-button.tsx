"use client";

import { Button } from "@buildx/ui/components/button";
import { toast } from "@buildx/ui/components/sonner";
import { ArrowUp } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { firstError } from "@/lib/action-errors";
import { toggleUpvoteAction } from "../../actions";

export function UpvoteButton({
  projectId,
  initialCount,
  initialUpvoted,
  backHref,
}: {
  projectId: string;
  initialCount: number;
  initialUpvoted: boolean;
  backHref?: string;
}) {
  const [upvoted, setUpvoted] = useState(initialUpvoted);
  const [count, setCount] = useState(initialCount);
  const { execute, isPending } = useAction(toggleUpvoteAction, {
    onSuccess: ({ data }) => {
      if (!data) return;
      setUpvoted(data.upvoted);
      setCount((c) => c + (data.upvoted ? 1 : -1));
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not upvote."),
  });
  return (
    <div className="flex items-center justify-between gap-3">
      <Button
        variant={upvoted ? "default" : "outline"}
        aria-pressed={upvoted}
        disabled={isPending}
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

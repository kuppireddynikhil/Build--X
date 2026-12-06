"use client";

import { Button } from "@buildx/ui/components/button";
import { toast } from "@buildx/ui/components/sonner";
import { UserCheck, UserPlus } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { firstError } from "@/lib/action-errors";
import { toggleFollowAction } from "@/lib/actions/network";

export function FollowMemberButton({
  targetUserId,
  initialFollowing,
  size = "sm",
}: {
  targetUserId: string;
  initialFollowing: boolean;
  size?: "sm" | "default";
}) {
  const [following, setFollowing] = useState(initialFollowing);
  const { execute, isPending } = useAction(toggleFollowAction, {
    onSuccess: ({ data }) => {
      if (data) setFollowing(data.following);
    },
    onError: ({ error }) => {
      setFollowing(initialFollowing);
      toast.error(firstError(error) ?? "Could not update follow status.");
    },
  });

  return (
    <Button
      type="button"
      size={size}
      variant={following ? "secondary" : "outline"}
      disabled={isPending}
      aria-pressed={following}
      onClick={() => {
        setFollowing((f) => !f);
        execute({ targetUserId });
      }}
    >
      {following ? (
        <>
          <UserCheck className="size-3.5" aria-hidden /> Following
        </>
      ) : (
        <>
          <UserPlus className="size-3.5" aria-hidden /> Follow
        </>
      )}
    </Button>
  );
}

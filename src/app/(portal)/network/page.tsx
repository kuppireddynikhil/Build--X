"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStudentStore } from "@/lib/student-store";
import { formatStudentTag, initials } from "@/lib/utils";
import { Search, UserCheck, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

export default function NetworkPage() {
  const { state, actions } = useStudentStore();
  const [query, setQuery] = useState("");

  const qLower = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      state.peers.filter((p) => {
        if (!qLower) return true;
        const hay =
          `${p.fullName} ${p.handle} ${p.rollNumber} ${p.departmentCode} ${p.skills.join(" ")} ${p.bio}`.toLowerCase();
        return hay.includes(qLower);
      }),
    [state.peers, qLower],
  );

  // Discover shows all matching builders (including people you already follow so searching their name finds them)
  const discover = matches;
  const following = matches.filter((p) => p.isFollowing);
  const followers = matches.filter((p) => p.followsYou);

  const renderGrid = (items: typeof state.peers, emptyMsg: string) =>
    items.length === 0 ? (
      <EmptyState icon={Users} title={emptyMsg} description="Try another search query." />
    ) : (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((peer) => (
          <Card key={peer.id} className="min-w-0 overflow-hidden">
            <CardContent className="grid min-w-0 gap-3 pt-5">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <Link
                  href={`/profile/${peer.id}`}
                  className="group flex min-w-0 flex-1 items-center gap-3"
                >
                  <Avatar className="size-11 shrink-0">
                    {peer.avatarUrl ? <AvatarImage src={peer.avatarUrl} alt={peer.fullName} /> : null}
                    <AvatarFallback>{initials(peer.fullName)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="group-hover:text-accent-brand truncate font-semibold group-hover:underline">
                      {peer.fullName}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {formatStudentTag(peer.fullName, peer.rollNumber)}
                    </p>
                  </div>
                </Link>
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0"
                  variant={peer.isFollowing ? "secondary" : "outline"}
                  onClick={() => {
                    const next = actions.toggleFollowPeer(peer.id);
                    toast.success(
                      next ? `Following ${peer.fullName}` : `Unfollowed ${peer.fullName}`,
                    );
                  }}
                >
                  {peer.isFollowing ? (
                    <>
                      <UserCheck className="size-3.5" aria-hidden /> Following
                    </>
                  ) : (
                    <>
                      <UserPlus className="size-3.5" aria-hidden />{" "}
                      {peer.followsYou ? "Follow Back" : "Follow"}
                    </>
                  )}
                </Button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary">{peer.departmentCode}</Badge>
                {peer.followsYou ? <Badge variant="outline">Follows you</Badge> : null}
              </div>

              <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                {peer.bio}
              </p>

              <div className="flex flex-wrap gap-1">
                {peer.skills.slice(0, 4).map((s) => (
                  <span
                    key={s}
                    className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-[11px]"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Campus Networking"
        description="Connect with SVCE student builders across AI, IoT, hardware, and full-stack squads."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Networking" }]}
      />

      <div className="relative max-w-md">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, roll number, department, or skill…"
          className="pl-9"
        />
      </div>

      <Tabs defaultValue="discover" className="grid gap-4">
        <TabsList className="w-fit flex-wrap">
          <TabsTrigger value="discover">Discover ({discover.length})</TabsTrigger>
          <TabsTrigger value="following">Following ({following.length})</TabsTrigger>
          <TabsTrigger value="followers">Followers ({followers.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="discover">{renderGrid(discover, "No new peers match")}</TabsContent>
        <TabsContent value="following">
          {renderGrid(following, "You are not following anyone matching this search")}
        </TabsContent>
        <TabsContent value="followers">
          {renderGrid(followers, "No followers match")}
        </TabsContent>
      </Tabs>
    </div>
  );
}

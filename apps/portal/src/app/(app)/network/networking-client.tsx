"use client";

import type { NetworkStudentCard } from "@buildx/db/queries/portal";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Avatar, AvatarFallback, AvatarImage, initials } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { Input } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@buildx/ui/components/tabs";
import { ExternalLink, Search, UserCheck, UserMinus, UserPlus, Users } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useMemo, useState } from "react";
import { firstError } from "@/lib/action-errors";
import { toggleFollowAction } from "@/lib/actions/network";

function StudentNetworkCard({
  student,
  mode,
  siteUrl,
  pendingId,
  onToggle,
}: {
  student: NetworkStudentCard;
  mode: "following" | "followers" | "discover";
  siteUrl: string;
  pendingId: string | null;
  onToggle: (id: string) => void;
}) {
  const isPending = pendingId === student.id;

  return (
    <article className="bg-card shadow-card flex flex-col justify-between gap-4 rounded-xl border p-4">
      <div className="flex items-start gap-3">
        <Avatar className="size-11 shrink-0">
          {student.avatarUrl ? <AvatarImage src={student.avatarUrl} alt="" /> : null}
          <AvatarFallback>{initials(student.fullName)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {student.handle ? (
              <a
                href={`${siteUrl}/u/${student.handle}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 truncate font-semibold hover:underline"
              >
                <span className="truncate">{student.fullName}</span>
                <ExternalLink className="text-muted-foreground size-3 shrink-0" aria-hidden />
              </a>
            ) : (
              <p className="truncate font-semibold">{student.fullName}</p>
            )}
          </div>
          <p className="text-muted-foreground truncate text-xs">
            {student.handle ? `@${student.handle}` : "Build-X Student"}
            {student.department ? ` · ${student.department.code}` : ""}
            {student.graduationYear ? ` · Class of ${student.graduationYear}` : ""}
          </p>
        </div>
      </div>

      {student.bio ? (
        <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">{student.bio}</p>
      ) : null}

      {student.skills.length ? (
        <div className="flex flex-wrap gap-1.5">
          {student.skills.slice(0, 4).map((s) => (
            <Badge key={s} variant="secondary" className="text-[11px]">
              {s}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 border-t pt-3">
        <div className="flex items-center gap-1.5">
          {student.followsYou && mode !== "followers" ? (
            <Badge variant="outline" className="text-[10px]">
              Follows you
            </Badge>
          ) : null}
          {student.handle ? (
            <Button asChild variant="ghost" size="sm">
              <a href={`${siteUrl}/u/${student.handle}`} target="_blank" rel="noreferrer">
                View profile
              </a>
            </Button>
          ) : null}
        </div>

        {mode === "following" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => onToggle(student.id)}
          >
            <UserMinus className="size-3.5" aria-hidden />
            Unfollow
          </Button>
        ) : student.isFollowing ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isPending}
            onClick={() => onToggle(student.id)}
          >
            <UserCheck className="size-3.5" aria-hidden />
            Following
          </Button>
        ) : (
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={isPending}
            onClick={() => onToggle(student.id)}
          >
            <UserPlus className="size-3.5" aria-hidden />
            {mode === "followers" ? "Follow Back" : "Follow"}
          </Button>
        )}
      </div>
    </article>
  );
}

export function NetworkingClient({
  initialFollowing,
  initialFollowers,
  initialDiscover,
  siteUrl,
}: {
  initialFollowing: NetworkStudentCard[];
  initialFollowers: NetworkStudentCard[];
  initialDiscover: NetworkStudentCard[];
  siteUrl: string;
}) {
  const [tab, setTab] = useState<"following" | "followers">("following");
  const [search, setSearch] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  // Merge all known cards into one map indexed by id so follow/unfollow updates every list consistently.
  const [students, setStudents] = useState<NetworkStudentCard[]>(() => {
    const map = new Map<string, NetworkStudentCard>();
    for (const s of [...initialFollowing, ...initialFollowers, ...initialDiscover]) {
      map.set(s.id, s);
    }
    return [...map.values()];
  });

  const { executeAsync } = useAction(toggleFollowAction);

  const handleToggle = async (targetUserId: string) => {
    const prev = students.find((s) => s.id === targetUserId);
    if (!prev) return;
    const optimisticNext = !prev.isFollowing;

    setPendingId(targetUserId);
    setStudents((curr) =>
      curr.map((s) => (s.id === targetUserId ? { ...s, isFollowing: optimisticNext } : s)),
    );

    const res = await executeAsync({ targetUserId });
    setPendingId(null);

    if (!res?.data) {
      setStudents((curr) =>
        curr.map((s) => (s.id === targetUserId ? { ...s, isFollowing: prev.isFollowing } : s)),
      );
      toast.error(firstError(res) ?? "Could not update connection.");
      return;
    }

    setStudents((curr) =>
      curr.map((s) => (s.id === targetUserId ? { ...s, isFollowing: res.data!.following } : s)),
    );
    toast.success(
      res.data.following
        ? `You are now following ${prev.fullName}.`
        : `Unfollowed ${prev.fullName}.`,
    );
  };

  const q = search.trim().toLowerCase();
  const matches = (s: NetworkStudentCard) =>
    !q ||
    s.fullName.toLowerCase().includes(q) ||
    (s.handle?.toLowerCase().includes(q) ?? false) ||
    (s.department?.code.toLowerCase().includes(q) ?? false) ||
    (s.department?.name.toLowerCase().includes(q) ?? false) ||
    s.skills.some((sk) => sk.toLowerCase().includes(q));

  const followingList = useMemo(
    () => students.filter((s) => s.isFollowing && matches(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, q],
  );
  const followersList = useMemo(
    () => students.filter((s) => s.followsYou && matches(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, q],
  );
  const discoverList = useMemo(
    () => students.filter((s) => !s.isFollowing && matches(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, q],
  );

  const followingTotal = students.filter((s) => s.isFollowing).length;
  const followersTotal = students.filter((s) => s.followsYou).length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "following" | "followers")}
          className="w-full"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <TabsList>
              <TabsTrigger value="following">Following ({followingTotal})</TabsTrigger>
              <TabsTrigger value="followers">Followers ({followersTotal})</TabsTrigger>
            </TabsList>

            <div className="relative w-full sm:max-w-xs">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
                aria-hidden
              />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, @handle, dept, skill…"
                aria-label="Search students"
                className="pl-8"
              />
            </div>
          </div>

          <TabsContent value="following" className="mt-4">
            {followingList.length === 0 ? (
              <EmptyState
                icon={Users}
                title={q ? "No matching students in Following" : "Not following anyone yet"}
                description={
                  q
                    ? "Try clearing your search query."
                    : "Follow makers below or from project pages to keep up with their builds."
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {followingList.map((s) => (
                  <StudentNetworkCard
                    key={s.id}
                    student={s}
                    mode="following"
                    siteUrl={siteUrl}
                    pendingId={pendingId}
                    onToggle={handleToggle}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="followers" className="mt-4">
            {followersList.length === 0 ? (
              <EmptyState
                icon={Users}
                title={q ? "No matching followers" : "No followers yet"}
                description={
                  q
                    ? "Try clearing your search query."
                    : "Publish projects and collaborate across departments to grow your network."
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {followersList.map((s) => (
                  <StudentNetworkCard
                    key={s.id}
                    student={s}
                    mode="followers"
                    siteUrl={siteUrl}
                    pendingId={pendingId}
                    onToggle={handleToggle}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {discoverList.length > 0 ? (
        <section aria-labelledby="discover-makers" className="grid gap-4 border-t pt-6">
          <div>
            <h2 id="discover-makers" className="text-base font-semibold">
              Discover Fellow Students
            </h2>
            <p className="text-muted-foreground text-sm">
              Connect with innovators across SVCE departments.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {discoverList.slice(0, 12).map((s) => (
              <StudentNetworkCard
                key={s.id}
                student={s}
                mode="discover"
                siteUrl={siteUrl}
                pendingId={pendingId}
                onToggle={handleToggle}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import {
  StudentProfileView,
  type ProfileOrganizationMembership,
} from "@/components/profile/student-profile-view";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import type { StudentCertificate, StudentProfile, StudentProject } from "@/lib/types";
import { UserRound } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type ProfileResponse = {
  ok: boolean;
  error?: string;
  isRegisteredProfile: boolean;
  isOwnProfile: boolean;
  profile: StudentProfile;
  projects: StudentProject[];
  certificates: StudentCertificate[];
  network: {
    followingCount: number;
    followersCount: number;
    isFollowing: boolean;
    followsYou: boolean;
  };
  organizations: ProfileOrganizationMembership[];
};

export default function PublicProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { state, taxonomy, actions } = useStudentStore();

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [followPending, setFollowPending] = useState(false);

  const loadProfile = useCallback(
    () =>
      fetch(`/api/profiles/${encodeURIComponent(id)}`, {
        cache: "no-store",
      })
        .then(async (res) => {
          const json = (await res.json().catch(() => null)) as ProfileResponse | null;
          if (!res.ok || !json?.ok || !json.profile) {
            setError(json?.error ?? "Student profile not found.");
            setData(null);
            return;
          }
          setError("");
          setData(json);
        })
        .catch(() => {
          setError("Network error while loading profile.");
          setData(null);
        })
        .finally(() => setLoading(false)),
    [id],
  );

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleToggleFollow = async () => {
    if (!data || !data.isRegisteredProfile || data.isOwnProfile || followPending) return;
    const targetId = data.profile.id;
    const prevFollowing = data.network.isFollowing;
    const inPeers = state.peers.some((p) => p.id === targetId);

    setFollowPending(true);
    try {
      if (inPeers) {
        const next = actions.toggleFollowPeer(targetId);
        setData((prev) =>
          prev
            ? {
                ...prev,
                network: {
                  ...prev.network,
                  isFollowing: next,
                  followersCount: Math.max(
                    0,
                    prev.network.followersCount + (next ? 1 : -1),
                  ),
                },
              }
            : prev,
        );
        toast.success(next ? `Following ${data.profile.fullName}` : `Unfollowed ${data.profile.fullName}`);
      } else {
        const res = await fetch("/api/portal/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "toggleFollowPeer", targetUserId: targetId }),
        });
        if (!res.ok) {
          toast.error("Unable to update follow status.");
          return;
        }
        const next = !prevFollowing;
        setData((prev) =>
          prev
            ? {
                ...prev,
                network: {
                  ...prev.network,
                  isFollowing: next,
                  followersCount: Math.max(
                    0,
                    prev.network.followersCount + (next ? 1 : -1),
                  ),
                },
              }
            : prev,
        );
        await actions.refreshPortalData();
        toast.success(next ? `Following ${data.profile.fullName}` : `Unfollowed ${data.profile.fullName}`);
      }
    } finally {
      setFollowPending(false);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-64 rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-48 rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="grid gap-6">
        <PageHeader
          title="Student Profile"
          breadcrumbs={[{ label: "Home", href: "/" }, { label: "Profile" }]}
        />
        <ErrorState
          description={error}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setError("");
                setLoading(true);
                void loadProfile();
              }}
            >
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon={UserRound}
        title="Profile not found"
        description="This student profile could not be found."
        action={
          <Button asChild>
            <Link href="/network">Back to Networking</Link>
          </Button>
        }
      />
    );
  }

  const isOwn = data.isOwnProfile || data.profile.id === state.viewer.id;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={data.profile.fullName}
        description={`@${data.profile.handle}${data.profile.departmentCode ? ` · ${data.profile.departmentCode}` : ""}`}
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Networking", href: "/network" },
          { label: data.profile.fullName },
        ]}
      />
      <StudentProfileView
        profile={data.profile}
        projects={data.projects}
        certificates={data.certificates}
        departments={taxonomy.departments}
        followingCount={data.network.followingCount}
        followersCount={data.network.followersCount}
        isOwnProfile={isOwn}
        isFollowing={data.network.isFollowing}
        followsYou={data.network.followsYou}
        isRegisteredProfile={data.isRegisteredProfile}
        organizations={data.organizations}
        onToggleFollow={() => void handleToggleFollow()}
        followPending={followPending}
      />
    </div>
  );
}

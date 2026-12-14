"use client";

import { StudentProfileView } from "@/components/profile/student-profile-view";
import { useStudentStore } from "@/lib/student-store";

export default function ProfilePage() {
  const { state, taxonomy } = useStudentStore();
  const profile = state.viewer;

  const myProjects = state.projects.filter(
    (p) => p.ownerId === profile.id || p.members.some((m) => m.id === profile.id),
  );
  const followingCount = state.peers.filter((p) => p.isFollowing).length;
  const followersCount = state.peers.filter((p) => p.followsYou).length;

  return (
    <StudentProfileView
      profile={profile}
      projects={myProjects}
      certificates={state.certificates}
      departments={taxonomy.departments}
      followingCount={followingCount}
      followersCount={followersCount}
      isOwnProfile
    />
  );
}

"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  CATEGORY_TAGS,
  DEFAULT_GUILD_INVITE_TEMPLATE,
  DEFAULT_NOTIFICATION_PREFS,
  GUILD_DOMAINS,
  PORTAL_FAQS,
  PROFILE_SKILLS,
  TECH_STACKS,
} from "./portal-constants";
import { createBrowserSupabaseClient } from "./supabase/client";
import { pruneExpiredNotifications, withNotificationDateMessage } from "./notifications";
import { loadEducations, normalizeEducationEntries, saveEducations } from "./profile-details";
import { validateReplyMessage, type CooldownStatus, type CreateTicketFormInput } from "./support-validation";
import type {
  CampusEvent,
  DepartmentOption,
  FaqItem,
  GuidanceRequest,
  GuildDomainOption,
  GuildEmailTemplate,
  GuildInvitedMemberInput,
  GuildMemberItem,
  GuildPostItem,
  NetworkPeer,
  NotificationPreferenceItem,
  PortalNotification,
  ProjectInviteItem,
  ProjectKind,
  ProjectAchievement,
  StudentCertificate,
  StudentComment,
  StudentProfile,
  StudentProject,
  StudentTeam,
  SupportSubmission,
  SupportTicket,
  TagOption,
  TechOption,
} from "./types";
import { isProjectEditableStatus, slugify } from "./utils";

const EMPTY_VIEWER: StudentProfile = {
  id: "",
  firstName: "",
  lastName: "",
  fullName: "",
  handle: "",
  email: "",
  rollNumber: "",
  phone: "",
  departmentCode: "",
  graduationYear: 0,
  bio: "",
  avatarUrl: null,
  githubUrl: "",
  linkedinUrl: "",
  portfolioUrl: "",
  visibility: "campus",
  openToCollab: true,
  skills: [],
};

export type StudentStoreState = {
  authMode: "unconfigured" | "supabase";
  authLoading: boolean;
  signedOut: boolean;
  explicitlyLoggedOut: boolean;
  viewer: StudentProfile;
  departments: DepartmentOption[];
  projects: StudentProject[];
  commentsByProject: Record<string, StudentComment[]>;
  peers: NetworkPeer[];
  teams: StudentTeam[];
  invites: ProjectInviteItem[];
  guidanceRequests: GuidanceRequest[];
  guildPosts: GuildPostItem[];
  guildInviteTemplate: GuildEmailTemplate;
  joinedGuildSlugs: string[];
  guildMemberCounts: Record<string, number>;
  guildMembersByDomain: Record<string, GuildMemberItem[]>;
  events: CampusEvent[];
  certificates: StudentCertificate[];
  notifications: PortalNotification[];
  notificationPrefs: NotificationPreferenceItem[];
  supportSubmissions: SupportSubmission[];
  supportTickets: SupportTicket[];
  savedProjectIds: string[];
};

function createInitialState(): StudentStoreState {
  return {
    authMode: "unconfigured",
    authLoading: true,
    signedOut: false,
    explicitlyLoggedOut: false,
    viewer: EMPTY_VIEWER,
    departments: [],
    projects: [],
    commentsByProject: {},
    peers: [],
    teams: [],
    invites: [],
    guidanceRequests: [],
    guildPosts: [],
    guildInviteTemplate: DEFAULT_GUILD_INVITE_TEMPLATE,
    joinedGuildSlugs: [],
    guildMemberCounts: {},
    guildMembersByDomain: {},
    events: [],
    certificates: [],
    notifications: [],
    notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
    supportSubmissions: [],
    supportTickets: [],
    savedProjectIds: [],
  };
}

const SERVER_SNAPSHOT: StudentStoreState = createInitialState();
let memoryState: StudentStoreState = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function getSnapshot(): StudentStoreState {
  return memoryState;
}

function commitState(updater: (prev: StudentStoreState) => StudentStoreState) {
  const next = updater(memoryState);
  memoryState = {
    ...next,
    notifications: pruneExpiredNotifications(next.notifications),
  };
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export type SaveProjectInput = {
  title: string;
  departmentCode: string;
  categorySlug: string;
  tagline: string;
  problem: string;
  solution: string;
  impact?: string;
  kind: ProjectKind;
  techs: string[];
  teamMembers: {
    userId?: string;
    name: string;
    rollNumber: string;
    roleLabel: string;
    email?: string;
  }[];
  achievements?: ProjectAchievement[];
  repoUrl?: string;
  demoUrl?: string;
  videoUrl?: string;
  coverUrl?: string;
  images?: { url: string; alt: string | null }[];
};

type StudentStoreActions = {
  saveProject: (
    input: SaveProjectInput,
    intent: "draft" | "submit",
    existingId?: string,
  ) => Promise<{ ok: boolean; id?: string; error?: string }>;
  submitProject: (projectId: string) => void;
  deleteProject: (projectId: string) => Promise<{ ok: boolean; error?: string }>;
  toggleUpvote: (projectId: string) => void;
  toggleSaveProject: (projectId: string) => boolean;
  addComment: (projectId: string, body: string, parentId?: string | null) => void;
  toggleCommentLike: (projectId: string, commentId: string) => void;
  deleteComment: (projectId: string, commentId: string) => void;
  toggleFollowPeer: (targetUserId: string) => boolean;
  createTeam: (input: { name: string; departmentCode: string; description: string }) => void;
  respondInvite: (inviteId: string, decision: "accept" | "decline") => void;
  revokeInvite: (inviteId: string) => void;
  sendTeamInvite: (input: {
    teamId: string;
    projectId?: string | null;
    email: string;
    inviteeName?: string;
    roleLabel?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  removeTeamMember: (input: {
    teamId: string;
    memberId: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateTeamMemberRole: (input: {
    teamId: string;
    memberId: string;
    roleLabel: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  createGuildPost: (input: {
    domainSlug: string;
    departmentCode: string;
    projectTitle: string;
    teamName: string;
    contactPhone: string;
    problemStatement: string;
    abstract: string;
    invitedMembers?: GuildInvitedMemberInput[];
    repoUrl?: string;
  }) => Promise<{ ok: boolean; id?: string; error?: string }>;
  sendGuildCollabInvite: (guildPostId: string) => Promise<{
    ok: boolean;
    alreadySent?: boolean;
    ownerName?: string;
    ownerEmail?: string;
    subject?: string;
    body?: string;
    gmailUrl?: string | null;
    mailtoUrl?: string | null;
    emailDelivered?: boolean;
    error?: string;
  }>;
  toggleGuildMembership: (domainSlug: string) => Promise<{
    ok: boolean;
    joined?: boolean;
    error?: string;
  }>;
  respondGuildInvite: (
    inviteId: string,
    decision: "accept" | "decline",
  ) => Promise<{ ok: boolean; error?: string }>;
  revokeGuildInvite: (inviteId: string) => Promise<{ ok: boolean; error?: string }>;
  createGuidanceRequest: (input: {
    subject: string;
    departmentCode: string;
    projectId?: string | null;
    abstract: string;
    contactPhone?: string;
    repoUrl?: string;
  }) => GuidanceRequest;
  registerEvent: (eventId: string) => string;
  cancelEventRegistration: (eventId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateNotificationPref: (
    eventType: string,
    patch: Partial<Pick<NotificationPreferenceItem, "inApp" | "email" | "digest">>,
  ) => void;
  updateProfile: (patch: Partial<StudentProfile>) => Promise<{ ok: boolean; error?: string }>;
  addOrganizationNotification: (input: {
    title: string;
    body: string;
    href: string;
  }) => void;
  createSupportMessage: (input: {
    name: string;
    email: string;
    role: string;
    message: string;
  }) => SupportSubmission;
  createSupportTicket: (
    input: CreateTicketFormInput,
    files?: File[],
  ) => Promise<
    | { ok: true; ticketId: string; referenceNumber: string }
    | { ok: false; error: string; cooldown?: CooldownStatus }
  >;
  sendSupportReply: (
    ticketId: string,
    body: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  markSupportTicketRead: (ticketId: string) => void;
  refreshPortalData: () => Promise<void>;
  signOut: () => Promise<void>;
};

type StoreContextValue = {
  state: StudentStoreState;
  taxonomy: {
    departments: DepartmentOption[];
    categories: TagOption[];
    guildDomains: GuildDomainOption[];
    techStacks: TechOption[];
    profileSkills: string[];
  };
  supportCatalogProjects: StudentProject[];
  faqs: FaqItem[];
  actions: StudentStoreActions;
};

async function fetchPortalMeAndCommit() {
  try {
    const res = await fetch("/api/portal/me", { cache: "no-store" });
    const data = (await res.json()) as {
      configured: boolean;
      authenticated: boolean;
      viewer?: StudentProfile;
      departments?: DepartmentOption[];
      projects?: StudentProject[];
      savedProjectIds?: string[];
      commentsByProject?: Record<string, StudentComment[]>;
      peers?: NetworkPeer[];
      teams?: StudentTeam[];
      invites?: ProjectInviteItem[];
      guidanceRequests?: GuidanceRequest[];
      guildPosts?: GuildPostItem[];
      guildInviteTemplate?: GuildEmailTemplate;
      joinedGuildSlugs?: string[];
      guildMemberCounts?: Record<string, number>;
      guildMembersByDomain?: Record<string, GuildMemberItem[]>;
      events?: CampusEvent[];
      certificates?: StudentCertificate[];
      notifications?: PortalNotification[];
      notificationPrefs?: NotificationPreferenceItem[];
      supportSubmissions?: SupportSubmission[];
      supportTickets?: SupportTicket[];
    };

    if (!data.configured) {
      commitState((prev) => ({
        ...createInitialState(),
        authMode: "unconfigured",
        authLoading: false,
        signedOut: true,
        explicitlyLoggedOut: prev.explicitlyLoggedOut,
      }));
      return;
    }

    if (!data.authenticated || !data.viewer) {
      commitState((prev) => ({
        ...createInitialState(),
        authMode: "supabase",
        authLoading: false,
        signedOut: true,
        explicitlyLoggedOut: prev.explicitlyLoggedOut,
      }));
      return;
    }

    const dbEducation = normalizeEducationEntries(data.viewer.education);
    const mergedEducation =
      dbEducation.length > 0 ? dbEducation : loadEducations(data.viewer.id);
    if (dbEducation.length > 0) {
      saveEducations(data.viewer.id, dbEducation);
    }

    commitState((prev) => ({
      ...prev,
      authMode: "supabase",
      authLoading: false,
      signedOut: false,
      explicitlyLoggedOut: false,
      viewer: {
        ...data.viewer!,
        education: mergedEducation,
      },
      departments: data.departments ?? [],
      projects: data.projects ?? [],
      savedProjectIds: data.savedProjectIds ?? [],
      commentsByProject: data.commentsByProject ?? {},
      peers: data.peers ?? [],
      teams: data.teams ?? [],
      invites: data.invites ?? [],
      guidanceRequests: data.guidanceRequests ?? [],
      guildPosts: data.guildPosts ?? [],
      guildInviteTemplate: data.guildInviteTemplate ?? DEFAULT_GUILD_INVITE_TEMPLATE,
      joinedGuildSlugs: data.joinedGuildSlugs ?? [],
      guildMemberCounts: data.guildMemberCounts ?? {},
      guildMembersByDomain: data.guildMembersByDomain ?? {},
      events: data.events ?? [],
      certificates: data.certificates ?? [],
      notifications: pruneExpiredNotifications(data.notifications ?? []),
      notificationPrefs: data.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS,
      supportSubmissions: data.supportSubmissions ?? [],
      supportTickets: data.supportTickets ?? [],
    }));
  } catch {
    commitState((prev) => ({ ...prev, authLoading: false }));
  }
}

function syncSupabaseAction(body: Record<string, unknown>) {
  if (getSnapshot().authMode !== "supabase") return;
  void fetch("/api/portal/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then((res) => (res.ok ? fetchPortalMeAndCommit() : null))
    .catch(() => {
      // Keep optimistic UI on transient network errors
    });
}

const StudentStoreContext = createContext<StoreContextValue | null>(null);

export function StudentStoreProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);

  const actions = useMemo<StudentStoreActions>(
    () => ({
      async saveProject(input, intent, existingId) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required to save projects." };
        }

        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "saveProject", intent, existingId, input }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; id?: string; error?: string }
            | null;
          if (!res.ok || !data?.ok || !data.id) {
            return { ok: false, error: data?.error ?? "Unable to save project." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true, id: data.id };
        } catch {
          return { ok: false, error: "Network error while saving project." };
        }
      },

      submitProject(projectId) {
        const now = new Date().toISOString();
        commitState((prev) => {
          const target = prev.projects.find((p) => p.id === projectId);
          return {
            ...prev,
            projects: prev.projects.map((p) =>
              p.id === projectId
                ? {
                    ...p,
                    status: "unverified" as const,
                    submittedAt: now,
                    updatedAt: now,
                    verifiedBy: "Unverified",
                    history: [
                      ...p.history,
                      {
                        id: `hist-${crypto.randomUUID().slice(0, 6)}`,
                        toStatus: "unverified" as const,
                        note: "Uploaded as Unverified project",
                        createdAt: now,
                      },
                    ],
                  }
                : p,
            ),
            notifications: target
              ? [
                  {
                    id: `notif-${crypto.randomUUID().slice(0, 6)}`,
                    type: "project.status_changed",
                    title: `"${target.title}" uploaded as Unverified`,
                    body: withNotificationDateMessage(
                      "Listed under Unverified until an admin starts review.",
                      now,
                    ),
                    href: `/projects/${target.id}`,
                    readAt: null,
                    createdAt: now,
                  },
                  ...prev.notifications,
                ]
              : prev.notifications,
          };
        });
        syncSupabaseAction({ action: "submitProject", projectId });
      },

      async deleteProject(projectId) {
        const currentState = getSnapshot();
        const target = currentState.projects.find((p) => p.id === projectId);
        if (!target) {
          return { ok: false, error: "Project not found." };
        }
        if (target.ownerId !== currentState.viewer.id) {
          return { ok: false, error: "Only the project owner can delete this project." };
        }
        if (!isProjectEditableStatus(target.status)) {
          return {
            ok: false,
            error: "Only Draft, Revision Required, and Unverified projects can be deleted.",
          };
        }

        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required to delete projects." };
        }

        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "deleteProject", projectId }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to delete project." };
          }
        } catch {
          return { ok: false, error: "Network error while deleting project." };
        }

        const now = new Date().toISOString();
        commitState((prev) => {
          const restComments = { ...prev.commentsByProject };
          delete restComments[projectId];
          return {
            ...prev,
            projects: prev.projects.filter((p) => p.id !== projectId),
            savedProjectIds: prev.savedProjectIds.filter((id) => id !== projectId),
            commentsByProject: restComments,
            notifications: [
              {
                id: `notif-del-${crypto.randomUUID().slice(0, 6)}`,
                type: "project.deleted",
                title: `Project deleted: "${target.title}"`,
                body: withNotificationDateMessage(
                  "Your project and its uploaded media have been removed.",
                  now,
                ),
                href: "/projects",
                readAt: null,
                createdAt: now,
              },
              ...prev.notifications,
            ],
          };
        });

        return { ok: true };
      },

      toggleUpvote(projectId) {
        commitState((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => {
            if (p.id !== projectId) return p;
            const next = !p.upvotedByMe;
            return {
              ...p,
              upvotedByMe: next,
              upvoteCount: Math.max(0, p.upvoteCount + (next ? 1 : -1)),
            };
          }),
        }));
        syncSupabaseAction({ action: "toggleUpvote", projectId });
      },

      toggleSaveProject(projectId) {
        let nextSaved = false;
        commitState((prev) => {
          const exists = prev.savedProjectIds.includes(projectId);
          nextSaved = !exists;
          return {
            ...prev,
            savedProjectIds: exists
              ? prev.savedProjectIds.filter((id) => id !== projectId)
              : [...prev.savedProjectIds, projectId],
          };
        });
        syncSupabaseAction({ action: "toggleSaveProject", projectId });
        return nextSaved;
      },

      addComment(projectId, body, parentId = null) {
        const now = new Date().toISOString();
        commitState((prev) => {
          const newComment: StudentComment = {
            id: `c-${crypto.randomUUID().slice(0, 8)}`,
            projectId,
            parentId,
            body: body.trim(),
            createdAt: now,
            author: {
              id: prev.viewer.id,
              name: prev.viewer.fullName,
              rollNumber: prev.viewer.rollNumber,
              handle: prev.viewer.handle,
              avatarUrl: prev.viewer.avatarUrl,
              departmentCode: prev.viewer.departmentCode,
            },
            likeCount: 0,
            likedByMe: false,
            replies: [],
          };

          const current = prev.commentsByProject[projectId] ?? [];
          const nextList = parentId
            ? current.map((c) =>
                c.id === parentId ? { ...c, replies: [...c.replies, newComment] } : c,
              )
            : [...current, newComment];

          return {
            ...prev,
            commentsByProject: {
              ...prev.commentsByProject,
              [projectId]: nextList,
            },
          };
        });
        syncSupabaseAction({ action: "addComment", projectId, body, parentId });
      },

      toggleCommentLike(projectId, commentId) {
        commitState((prev) => {
          const current = prev.commentsByProject[projectId] ?? [];
          const flip = (c: StudentComment): StudentComment =>
            c.id === commentId
              ? {
                  ...c,
                  likedByMe: !c.likedByMe,
                  likeCount: Math.max(0, c.likeCount + (!c.likedByMe ? 1 : -1)),
                }
              : { ...c, replies: c.replies.map(flip) };
          return {
            ...prev,
            commentsByProject: {
              ...prev.commentsByProject,
              [projectId]: current.map(flip),
            },
          };
        });
        syncSupabaseAction({ action: "toggleCommentLike", commentId });
      },

      deleteComment(projectId, commentId) {
        commitState((prev) => {
          const current = prev.commentsByProject[projectId] ?? [];
          const next = current
            .filter((c) => c.id !== commentId)
            .map((c) => ({
              ...c,
              replies: c.replies.filter((r) => r.id !== commentId),
            }));
          return {
            ...prev,
            commentsByProject: {
              ...prev.commentsByProject,
              [projectId]: next,
            },
          };
        });
        syncSupabaseAction({ action: "deleteComment", commentId });
      },

      toggleFollowPeer(targetUserId) {
        let nowFollowing = false;
        commitState((prev) => {
          const existingPeer = prev.peers.find((peer) => peer.id === targetUserId);
          if (existingPeer) {
            nowFollowing = !existingPeer.isFollowing;
          } else {
            for (const list of Object.values(prev.guildMembersByDomain)) {
              const found = list.find((m) => m.id === targetUserId);
              if (found) {
                nowFollowing = !found.isFollowing;
                break;
              }
            }
          }

          const nextGuildMembersByDomain: typeof prev.guildMembersByDomain = {};
          for (const [slug, list] of Object.entries(prev.guildMembersByDomain)) {
            nextGuildMembersByDomain[slug] = list.map((m) =>
              m.id === targetUserId ? { ...m, isFollowing: nowFollowing } : m,
            );
          }

          return {
            ...prev,
            peers: prev.peers.map((peer) =>
              peer.id === targetUserId ? { ...peer, isFollowing: nowFollowing } : peer,
            ),
            guildMembersByDomain: nextGuildMembersByDomain,
          };
        });
        if (getSnapshot().authMode === "supabase") {
          void fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggleFollowPeer", targetUserId }),
          })
            .then(async (res) => {
              if (!res.ok) {
                await fetchPortalMeAndCommit();
                return;
              }
              await fetchPortalMeAndCommit();
            })
            .catch(() => {
              void fetchPortalMeAndCommit();
            });
        }
        return nowFollowing;
      },

      createTeam({ name, departmentCode, description }) {
        const id = `team-${crypto.randomUUID().slice(0, 8)}`;
        commitState((prev) => ({
          ...prev,
          teams: [
            {
              id,
              name: name.trim(),
              slug: slugify(name),
              description: description.trim(),
              departmentCode: departmentCode || null,
              contactNumber: prev.viewer.phone || null,
              myRole: "lead",
              members: [
                {
                  id: prev.viewer.id,
                  name: prev.viewer.fullName,
                  rollNumber: prev.viewer.rollNumber,
                  email: prev.viewer.email || null,
                  phone: prev.viewer.phone || null,
                  role: "lead",
                  roleLabel: "Team Lead",
                },
              ],
            },
            ...prev.teams,
          ],
        }));
        syncSupabaseAction({ action: "createTeam", name, departmentCode, description });
      },

      respondInvite(inviteId, decision) {
        commitState((prev) => {
          const target = prev.invites.find((i) => i.id === inviteId);
          const nextInvites = prev.invites.map((i) =>
            i.id === inviteId
              ? {
                  ...i,
                  status: (decision === "accept" ? "accepted" : "declined") as
                    | "accepted"
                    | "declined",
                }
              : i,
          );
          let nextTeams = prev.teams;
          if (decision === "accept" && target) {
            const existsTeam = prev.teams.some((t) => t.id === target.teamId);
            if (!existsTeam) {
              nextTeams = [
                ...prev.teams,
                {
                  id: target.teamId,
                  name: target.teamName,
                  slug: slugify(target.teamName),
                  description: target.projectTitle
                    ? `Collaborating on ${target.projectTitle}`
                    : "Campus engineering team",
                  departmentCode: prev.viewer.departmentCode,
                  contactNumber: prev.viewer.phone || null,
                  myRole: "member",
                  members: [
                    {
                      id: prev.viewer.id,
                      name: prev.viewer.fullName,
                      rollNumber: prev.viewer.rollNumber,
                      email: prev.viewer.email || null,
                      phone: prev.viewer.phone || null,
                      role: "member",
                      roleLabel: target.roleLabel || "Contributor",
                    },
                  ],
                },
              ];
            }
          }
          return { ...prev, invites: nextInvites, teams: nextTeams };
        });
        syncSupabaseAction({ action: "respondInvite", inviteId, decision });
      },

      revokeInvite(inviteId) {
        commitState((prev) => ({
          ...prev,
          invites: prev.invites.filter((i) => i.id !== inviteId),
        }));
        syncSupabaseAction({ action: "revokeInvite", inviteId });
      },

      async sendTeamInvite({ teamId, projectId, email, inviteeName, roleLabel }) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required to send team invitations." };
        }
        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "sendTeamInvite",
              teamId,
              projectId,
              email,
              inviteeName,
              roleLabel,
            }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to send team invitation." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true };
        } catch {
          return { ok: false, error: "Network error while sending team invitation." };
        }
      },

      async removeTeamMember({ teamId, memberId }) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required." };
        }
        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "removeTeamMember", teamId, memberId }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to remove team member." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true };
        } catch {
          return { ok: false, error: "Network error while removing team member." };
        }
      },

      async updateTeamMemberRole({ teamId, memberId, roleLabel }) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required." };
        }
        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "updateTeamMemberRole", teamId, memberId, roleLabel }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to update member role." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true };
        } catch {
          return { ok: false, error: "Network error while updating member role." };
        }
      },

      async createGuildPost(input) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required to upload to Guilds." };
        }
        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "createGuildPost", ...input }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; id?: string; teamId?: string; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to submit project to Guild." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true, id: data.id, teamId: data.teamId };
        } catch {
          return { ok: false, error: "Network error while submitting to Guild." };
        }
      },

      async sendGuildCollabInvite(guildPostId) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required to send an invitation." };
        }
        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "sendGuildCollabInvite", guildPostId }),
          });
          const data = (await res.json().catch(() => null)) as
            | {
                ok?: boolean;
                alreadySent?: boolean;
                ownerName?: string;
                ownerEmail?: string;
                subject?: string;
                body?: string;
                gmailUrl?: string | null;
                mailtoUrl?: string | null;
                emailDelivered?: boolean;
                error?: string;
              }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to send collaboration invite." };
          }
          await fetchPortalMeAndCommit();
          return {
            ok: true,
            alreadySent: data.alreadySent,
            ownerName: data.ownerName,
            ownerEmail: data.ownerEmail,
            subject: data.subject,
            body: data.body,
            gmailUrl: data.gmailUrl,
            mailtoUrl: data.mailtoUrl,
            emailDelivered: data.emailDelivered,
          };
        } catch {
          return { ok: false, error: "Network error while sending collaboration invite." };
        }
      },

      async toggleGuildMembership(domainSlug) {
        const currentState = getSnapshot();
        const wasJoined = currentState.joinedGuildSlugs.includes(domainSlug);
        const nextJoined = !wasJoined;

        commitState((prev) => {
          const nextSlugs = nextJoined
            ? [...prev.joinedGuildSlugs, domainSlug]
            : prev.joinedGuildSlugs.filter((s) => s !== domainSlug);
          const currentCount = prev.guildMemberCounts[domainSlug] ?? 0;
          return {
            ...prev,
            joinedGuildSlugs: nextSlugs,
            guildMemberCounts: {
              ...prev.guildMemberCounts,
              [domainSlug]: Math.max(0, currentCount + (nextJoined ? 1 : -1)),
            },
          };
        });

        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required to join a Guild." };
        }

        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggleGuildMembership", domainSlug }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; joined?: boolean; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            await fetchPortalMeAndCommit();
            return { ok: false, error: data?.error ?? "Unable to update Guild membership." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true, joined: data.joined ?? nextJoined };
        } catch {
          await fetchPortalMeAndCommit();
          return { ok: false, error: "Network error while updating Guild membership." };
        }
      },

      async respondGuildInvite(inviteId, decision) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required." };
        }
        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "respondGuildInvite", inviteId, decision }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to update Guild invitation." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true };
        } catch {
          return { ok: false, error: "Network error while responding to Guild invitation." };
        }
      },

      async revokeGuildInvite(inviteId) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase session is required." };
        }
        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "revokeGuildInvite", inviteId }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to revoke Guild invitation." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true };
        } catch {
          return { ok: false, error: "Network error while revoking Guild invitation." };
        }
      },

      createGuidanceRequest(input) {
        const now = new Date().toISOString();
        let created!: GuidanceRequest;
        commitState((prev) => {
          const nextNum =
            prev.guidanceRequests.reduce((max, g) => Math.max(max, g.number), 100) + 1;
          const proj = input.projectId
            ? prev.projects.find((p) => p.id === input.projectId)
            : undefined;
          created = {
            id: `g-${crypto.randomUUID().slice(0, 6)}`,
            number: nextNum,
            subject: input.subject.trim(),
            departmentCode: input.departmentCode,
            projectId: proj?.id ?? null,
            projectTitle: proj?.title ?? null,
            abstract: input.abstract.trim(),
            contactPhone: input.contactPhone?.trim() || null,
            repoUrl: input.repoUrl?.trim() || null,
            status: "open",
            createdAt: now,
            updatedAt: now,
            messages: [
              {
                id: `gm-${crypto.randomUUID().slice(0, 6)}`,
                authorName: prev.viewer.fullName,
                authorRole: "Student",
                body: input.abstract.trim(),
                createdAt: now,
              },
            ],
          };
          return {
            ...prev,
            guidanceRequests: [created, ...prev.guidanceRequests],
            notifications: [
              {
                id: `notif-${crypto.randomUUID().slice(0, 6)}`,
                type: "guidance.created",
                title: `Guidance ticket #${nextNum} submitted`,
                body: withNotificationDateMessage(created.subject, now),
                href: "/projects/new?mode=guidance",
                readAt: null,
                createdAt: now,
              },
              ...prev.notifications,
            ],
          };
        });
        syncSupabaseAction({ action: "createGuidanceRequest", ...input });
        return created;
      },

      registerEvent(eventId) {
        const code = `BX-EVT-2026-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
        commitState((prev) => ({
          ...prev,
          events: prev.events.map((ev) =>
            ev.id === eventId
              ? {
                  ...ev,
                  registeredCount: ev.registeredCount + 1,
                  myRegistration: { status: "registered", ticketCode: code },
                }
              : ev,
          ),
        }));
        syncSupabaseAction({ action: "registerEvent", eventId });
        return code;
      },

      cancelEventRegistration(eventId) {
        commitState((prev) => ({
          ...prev,
          events: prev.events.map((ev) =>
            ev.id === eventId
              ? {
                  ...ev,
                  registeredCount: Math.max(0, ev.registeredCount - 1),
                  myRegistration: null,
                }
              : ev,
          ),
        }));
        syncSupabaseAction({ action: "cancelEventRegistration", eventId });
      },

      markNotificationRead(id) {
        const now = new Date().toISOString();
        commitState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === id && !n.readAt ? { ...n, readAt: now } : n,
          ),
        }));
        syncSupabaseAction({ action: "markNotificationRead", id });
      },

      markAllNotificationsRead() {
        const now = new Date().toISOString();
        commitState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
        }));
        syncSupabaseAction({ action: "markAllNotificationsRead" });
      },

      updateNotificationPref(eventType, patch) {
        commitState((prev) => ({
          ...prev,
          notificationPrefs: prev.notificationPrefs.map((p) =>
            p.eventType === eventType ? { ...p, ...patch } : p,
          ),
        }));
        syncSupabaseAction({ action: "updateNotificationPref", eventType, patch });
      },

      async updateProfile(patch) {
        commitState((prev) => ({
          ...prev,
          viewer: { ...prev.viewer, ...patch },
        }));

        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: true };
        }

        try {
          const res = await fetch("/api/portal/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "updateProfile", patch }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string; educationPersistedToDb?: boolean }
            | null;
          if (!res.ok || !data?.ok) {
            return { ok: false, error: data?.error ?? "Unable to save profile." };
          }
          await fetchPortalMeAndCommit();
          return { ok: true };
        } catch {
          return { ok: false, error: "Network error while saving profile." };
        }
      },

      addOrganizationNotification({ title, body, href }) {
        const now = new Date().toISOString();
        commitState((prev) => ({
          ...prev,
          notifications: [
            {
              id: `notif-org-${crypto.randomUUID().slice(0, 8)}`,
              type: "organization.update",
              title,
              body: withNotificationDateMessage(body, now),
              href,
              readAt: null,
              createdAt: now,
            },
            ...prev.notifications,
          ],
        }));
      },

      createSupportMessage({ name, email, role, message }) {
        const now = new Date().toISOString();
        let submission!: SupportSubmission;
        commitState((prev) => {
          const number = 300 + prev.supportSubmissions.length + 1;
          submission = {
            id: `sup-${crypto.randomUUID().slice(0, 6)}`,
            number,
            name: name.trim(),
            email: email.trim(),
            role,
            message: message.trim(),
            createdAt: now,
          };
          return {
            ...prev,
            supportSubmissions: [submission, ...prev.supportSubmissions],
          };
        });
        syncSupabaseAction({ action: "createSupportMessage", name, email, role, message });
        return submission;
      },

      async refreshPortalData() {
        await fetchPortalMeAndCommit();
      },

      async createSupportTicket(input, files = []) {
        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return {
            ok: false,
            error: "Supabase authentication is required to submit a support ticket.",
          };
        }

        const formData = new FormData();
        formData.append(
          "payload",
          JSON.stringify({
            type: input.type,
            category: input.category,
            priority: input.priority,
            departmentCode: input.departmentCode,
            contactNumber: input.contactNumber,
            isProjectRelated: input.isProjectRelated,
            projectId: input.isProjectRelated ? input.projectId : null,
            subject: input.subject,
            description: input.description,
          }),
        );
        for (const f of files.slice(0, 2)) {
          formData.append("screenshots", f);
        }

        const res = await fetch("/api/support/tickets", {
          method: "POST",
          body: formData,
        });
        const result = (await res.json()) as {
          ok: boolean;
          ticketId?: string;
          referenceNumber?: string;
          error?: string;
        };
        if (!res.ok || !result.ok || !result.ticketId || !result.referenceNumber) {
          return {
            ok: false,
            error: result.error ?? "Unable to create support ticket.",
          };
        }
        await actions.refreshPortalData();
        return {
          ok: true,
          ticketId: result.ticketId,
          referenceNumber: result.referenceNumber,
        };
      },

      async sendSupportReply(ticketId, body) {
        const err = validateReplyMessage(body);
        if (err) return { ok: false, error: err };

        const currentState = getSnapshot();
        if (currentState.authMode !== "supabase") {
          return { ok: false, error: "Supabase authentication is required." };
        }

        const res = await fetch(`/api/support/tickets/${encodeURIComponent(ticketId)}/reply`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body }),
        });
        const result = (await res.json()) as { ok: boolean; error?: string };
        if (!res.ok || !result.ok) {
          return { ok: false, error: result.error ?? "Failed to send reply." };
        }
        await actions.refreshPortalData();
        return { ok: true };
      },

      markSupportTicketRead(ticketId) {
        const currentState = getSnapshot();
        if (currentState.authMode === "supabase") {
          void fetch(`/api/support/tickets/${encodeURIComponent(ticketId)}/read`, {
            method: "POST",
          });
        }
        commitState((prev) => ({
          ...prev,
          supportTickets: prev.supportTickets.map((t) =>
            t.id === ticketId && t.studentId === prev.viewer.id && t.unreadAdminReplyCount > 0
              ? { ...t, unreadAdminReplyCount: 0 }
              : t,
          ),
        }));
      },

      async signOut() {
        const currentState = getSnapshot();
        if (currentState.authMode === "supabase") {
          await fetch("/api/auth/logout", { method: "POST" });
        }
        commitState(() => ({
          ...createInitialState(),
          authMode: currentState.authMode,
          authLoading: false,
          signedOut: true,
          explicitlyLoggedOut: true,
        }));
      },
    }),
    [],
  );

  useEffect(() => {
    void actions.refreshPortalData();
  }, [actions]);

  // Subscribe to Supabase Realtime updates on support tickets & messages
  useEffect(() => {
    if (state.authMode !== "supabase" || state.signedOut || !state.viewer.id) return;
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`student-support-${state.viewer.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "support_tickets",
          filter: `student_id=eq.${state.viewer.id}`,
        },
        () => {
          void actions.refreshPortalData();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "ticket_messages",
        },
        () => {
          void actions.refreshPortalData();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${state.viewer.id}`,
        },
        () => {
          void actions.refreshPortalData();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "team_invites",
        },
        () => {
          void actions.refreshPortalData();
        },
      )
      .subscribe();

    const handleFocus = () => {
      void actions.refreshPortalData();
    };
    window.addEventListener("focus", handleFocus);
    const intervalId = window.setInterval(() => {
      void actions.refreshPortalData();
    }, 30_000);

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.clearInterval(intervalId);
      void supabase.removeChannel(channel);
    };
  }, [state.authMode, state.signedOut, state.viewer.id, actions]);

  const supportCatalogProjects = useMemo(() => {
    const seen = new Set<string>();
    return state.projects.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      const isPublished =
        p.status === "published" || p.status === "featured" || p.status === "approved";
      const isMine =
        p.ownerId === state.viewer.id || p.members.some((m) => m.id === state.viewer.id);
      return isPublished || isMine;
    });
  }, [state.projects, state.viewer.id]);

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      taxonomy: {
        departments: state.departments,
        categories: CATEGORY_TAGS,
        guildDomains: GUILD_DOMAINS,
        techStacks: TECH_STACKS,
        profileSkills: PROFILE_SKILLS,
      },
      supportCatalogProjects,
      faqs: PORTAL_FAQS,
      actions,
    }),
    [state, supportCatalogProjects, actions],
  );

  return <StudentStoreContext.Provider value={value}>{children}</StudentStoreContext.Provider>;
}

export function useStudentStore() {
  const ctx = useContext(StudentStoreContext);
  if (!ctx) throw new Error("useStudentStore must be used inside StudentStoreProvider");
  return ctx;
}

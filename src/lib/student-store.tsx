"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  CATEGORY_TAGS,
  DEPARTMENTS,
  INITIAL_CERTIFICATES,
  INITIAL_COMMENTS,
  INITIAL_EVENTS,
  INITIAL_FAQS,
  INITIAL_GUIDANCE,
  INITIAL_INVITES,
  INITIAL_NOTIFICATIONS,
  INITIAL_NOTIFICATION_PREFS,
  INITIAL_PEERS,
  INITIAL_PROJECTS,
  INITIAL_TEAMS,
  INITIAL_VIEWER,
  PROFILE_SKILLS,
  TECH_STACKS,
} from "./seed-data";
import { createBrowserSupabaseClient } from "./supabase/client";
import {
  computeTicketCooldown,
  sanitizePlainText,
  validateReplyMessage,
  validateTicketSubmissionInput,
  type CooldownStatus,
  type CreateTicketFormInput,
} from "./support-validation";
import type {
  CampusEvent,
  DepartmentOption,
  FaqItem,
  GuidanceRequest,
  NetworkPeer,
  NotificationPreferenceItem,
  PortalNotification,
  ProjectInviteItem,
  ProjectKind,
  ProjectAchievement,
  ProjectStatus,
  StudentCertificate,
  StudentComment,
  StudentProfile,
  StudentProject,
  StudentTeam,
  SupportSubmission,
  SupportTicket,
  SupportTicketStatus,
  TagOption,
  TechOption,
} from "./types";
import { isProjectEditableStatus, slugify } from "./utils";

const STORAGE_KEY = "buildx_student_frontend_state_v1";
const activeSubmissionLocks = new Set<string>();

export type StudentStoreState = {
  authMode: "local" | "supabase";
  authLoading: boolean;
  signedOut: boolean;
  viewer: StudentProfile;
  departments: DepartmentOption[];
  projects: StudentProject[];
  commentsByProject: Record<string, StudentComment[]>;
  peers: NetworkPeer[];
  teams: StudentTeam[];
  invites: ProjectInviteItem[];
  guidanceRequests: GuidanceRequest[];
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
    authMode: "local",
    authLoading: true,
    signedOut: false,
    viewer: INITIAL_VIEWER,
    departments: DEPARTMENTS,
    projects: INITIAL_PROJECTS,
    commentsByProject: INITIAL_COMMENTS,
    peers: INITIAL_PEERS,
    teams: INITIAL_TEAMS,
    invites: INITIAL_INVITES,
    guidanceRequests: INITIAL_GUIDANCE,
    events: INITIAL_EVENTS,
    certificates: INITIAL_CERTIFICATES,
    notifications: INITIAL_NOTIFICATIONS,
    notificationPrefs: INITIAL_NOTIFICATION_PREFS,
    supportSubmissions: [],
    supportTickets: [],
    savedProjectIds: ["proj-campusassist"],
  };
}

const SERVER_SNAPSHOT: StudentStoreState = createInitialState();
let memoryState: StudentStoreState = SERVER_SNAPSHOT;
let hydratedFromStorage = false;
const listeners = new Set<() => void>();

function loadFromStorage(): StudentStoreState {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!hydratedFromStorage) {
    hydratedFromStorage = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StudentStoreState>;
        const initialState = createInitialState();
        memoryState = {
          ...initialState,
          ...parsed,
          authMode: "local",
          authLoading: true,
          departments: parsed.departments ?? initialState.departments,
          supportTickets: (parsed.supportTickets ?? []).filter(
            (t) => t.studentId === (parsed.viewer?.id ?? initialState.viewer.id),
          ),
          projects: (parsed.projects ?? initialState.projects).map((project) => ({
            ...project,
            organizationId:
              project.organizationId ??
              initialState.projects.find((initialProject) => initialProject.id === project.id)
                ?.organizationId ??
              null,
            achievements:
              project.achievements ??
              initialState.projects.find((initialProject) => initialProject.id === project.id)
                ?.achievements ??
              [],
          })),
        };
      } else {
        memoryState = createInitialState();
      }
    } catch {
      memoryState = createInitialState();
    }
  }
  return memoryState;
}

function commitState(updater: (prev: StudentStoreState) => StudentStoreState) {
  const prev = loadFromStorage();
  const next = updater(prev);
  memoryState = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors in private mode
    }
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        hydratedFromStorage = false;
        loadFromStorage();
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }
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
    name: string;
    rollNumber: string;
    roleLabel: string;
    email?: string;
    linkedinUrl?: string;
    githubUrl?: string;
  }[];
  achievements?: ProjectAchievement[];
  repoUrl?: string;
  demoUrl?: string;
  videoUrl?: string;
  coverUrl?: string;
  images?: { url: string; alt: string | null }[];
};

type StudentStoreActions = {
  saveProject: (input: SaveProjectInput, intent: "draft" | "submit", existingId?: string) => string;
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
  }) => void;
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
  updateProfile: (patch: Partial<StudentProfile>) => void;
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
  signInBack: () => void;
  resetDemoData: () => void;
};

type StoreContextValue = {
  state: StudentStoreState;
  taxonomy: {
    departments: DepartmentOption[];
    categories: TagOption[];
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
      events?: CampusEvent[];
      certificates?: StudentCertificate[];
      notifications?: PortalNotification[];
      notificationPrefs?: NotificationPreferenceItem[];
      supportSubmissions?: SupportSubmission[];
      supportTickets?: SupportTicket[];
    };

    if (!data.configured) {
      commitState((prev) => ({
        ...prev,
        authMode: "local",
        authLoading: false,
      }));
      return;
    }

    if (!data.authenticated || !data.viewer) {
      commitState((prev) => ({
        ...prev,
        authMode: "supabase",
        authLoading: false,
        signedOut: true,
        supportTickets: [],
        certificates: [],
        notifications: [],
      }));
      return;
    }

    commitState((prev) => ({
      ...prev,
      authMode: "supabase",
      authLoading: false,
      signedOut: false,
      viewer: data.viewer!,
      departments: data.departments?.length ? data.departments : prev.departments,
      projects: data.projects ?? [],
      savedProjectIds: data.savedProjectIds ?? [],
      commentsByProject: data.commentsByProject ?? {},
      peers: data.peers ?? [],
      teams: data.teams ?? [],
      invites: data.invites ?? [],
      guidanceRequests: data.guidanceRequests ?? [],
      events: data.events ?? [],
      certificates: data.certificates ?? [],
      notifications: data.notifications ?? [],
      notificationPrefs: data.notificationPrefs ?? prev.notificationPrefs,
      supportSubmissions: data.supportSubmissions ?? [],
      supportTickets: data.supportTickets ?? [],
    }));
  } catch {
    commitState((prev) => ({ ...prev, authLoading: false }));
  }
}

function syncSupabaseAction(body: Record<string, unknown>) {
  if (loadFromStorage().authMode !== "supabase") return;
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
  const state = useSyncExternalStore(subscribe, loadFromStorage, () => SERVER_SNAPSHOT);

  const actions = useMemo<StudentStoreActions>(
    () => ({
      saveProject(input, intent, existingId) {
        const now = new Date().toISOString();
        const id = existingId || `proj-${crypto.randomUUID().slice(0, 8)}`;
        const categoryObj = CATEGORY_TAGS.find((c) => c.slug === input.categorySlug);
        const status: ProjectStatus = intent === "submit" ? "unverified" : "draft";

        commitState((prev) => {
          const existing = existingId ? prev.projects.find((p) => p.id === existingId) : undefined;
          const cover = input.coverUrl?.trim() || existing?.coverUrl || "/images/covers/ai.svg";
          const gallery =
            input.images && input.images.length > 0
              ? input.images
              : [{ url: cover, alt: input.title }];
          const builtMembers =
            input.kind === "team" && input.teamMembers.length
              ? input.teamMembers.map((m, idx) => ({
                  id: idx === 0 ? prev.viewer.id : `member-${idx}-${id}`,
                  name: m.name,
                  rollNumber: m.rollNumber || null,
                  handle: slugify(m.name),
                  avatarUrl: idx === 0 ? prev.viewer.avatarUrl : null,
                  departmentCode: input.departmentCode,
                  role: (idx === 0 ? "lead" : "member") as "lead" | "member",
                  roleLabel: m.roleLabel || (idx === 0 ? "Team Lead" : "Collaborator"),
                  email: m.email?.trim() || null,
                  linkedinUrl: m.linkedinUrl?.trim() || null,
                  githubUrl: m.githubUrl?.trim() || null,
                }))
              : [
                  {
                    id: prev.viewer.id,
                    name: prev.viewer.fullName,
                    rollNumber: prev.viewer.rollNumber,
                    handle: prev.viewer.handle,
                    avatarUrl: prev.viewer.avatarUrl,
                    departmentCode: prev.viewer.departmentCode,
                    role: "lead" as const,
                    roleLabel: "Author",
                    email: prev.viewer.email,
                    linkedinUrl: prev.viewer.linkedinUrl,
                    githubUrl: prev.viewer.githubUrl,
                  },
                ];

          const updatedProject: StudentProject = {
            id,
            slug: existing?.slug || `${slugify(input.title)}-${id.slice(-4)}`,
            title: input.title,
            tagline: input.tagline,
            problem: input.problem,
            solution: input.solution,
            impact: input.impact ?? "",
            kind: input.kind,
            status,
            ownerId: prev.viewer.id,
            departmentCode: input.departmentCode,
            academicYearLabel: "2024–25",
            repoUrl: input.repoUrl?.trim() || null,
            demoUrl: input.demoUrl?.trim() || null,
            videoUrl: input.videoUrl?.trim() || null,
            coverUrl: cover,
            images: gallery,
            links: existing?.links ?? [],
            tags: categoryObj ? [categoryObj] : [],
            techs: input.techs,
            members: builtMembers,
            achievements: input.achievements ?? existing?.achievements ?? [],
            upvoteCount: existing?.upvoteCount ?? 0,
            upvotedByMe: existing?.upvotedByMe ?? false,
            readinessScore: existing?.readinessScore ?? null,
            verifiedBy: intent === "submit" ? "Unverified" : null,
            submittedAt: intent === "submit" ? now : existing?.submittedAt ?? null,
            publishedAt: existing?.publishedAt ?? null,
            featuredAt: existing?.featuredAt ?? null,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
            history: [
              ...(existing?.history ?? []),
              {
                id: `hist-${crypto.randomUUID().slice(0, 6)}`,
                toStatus: status,
                note:
                  intent === "submit"
                    ? "Uploaded as Unverified project"
                    : "Saved as draft",
                createdAt: now,
              },
            ],
            latestReview: existing?.latestReview ?? null,
          };

          const projects = existing
            ? prev.projects.map((p) => (p.id === id ? updatedProject : p))
            : [updatedProject, ...prev.projects];

          const notifications = [
            {
              id: `notif-${crypto.randomUUID().slice(0, 6)}`,
              type:
                intent === "submit"
                  ? "project.status_changed"
                  : existing
                    ? "project.updated"
                    : "project.uploaded",
              title:
                intent === "submit"
                  ? `"${input.title}" uploaded as Unverified`
                  : existing
                    ? `Project updated: "${input.title}"`
                    : `Project draft saved: "${input.title}"`,
              body:
                intent === "submit"
                  ? "Your project is listed under Unverified until an admin marks it In Review or Verified."
                  : "Notification recorded for you and Build-X Admin.",
              href: `/projects/${id}`,
              readAt: null,
              createdAt: now,
            },
            ...prev.notifications,
          ];

          return { ...prev, projects, notifications };
        });

        syncSupabaseAction({ action: "saveProject", intent, existingId, input });
        return id;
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
                    body: "Listed under Unverified until an admin starts review.",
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
        const currentState = loadFromStorage();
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

        if (currentState.authMode === "supabase") {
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
                body: "Your project and its uploaded media have been removed.",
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
        commitState((prev) => ({
          ...prev,
          peers: prev.peers.map((peer) => {
            if (peer.id !== targetUserId) return peer;
            nowFollowing = !peer.isFollowing;
            return { ...peer, isFollowing: nowFollowing };
          }),
        }));
        syncSupabaseAction({ action: "toggleFollowPeer", targetUserId });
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
              myRole: "lead",
              members: [
                {
                  id: prev.viewer.id,
                  name: prev.viewer.fullName,
                  rollNumber: prev.viewer.rollNumber,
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
                  myRole: "member",
                  members: [
                    {
                      id: prev.viewer.id,
                      name: prev.viewer.fullName,
                      rollNumber: prev.viewer.rollNumber,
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

      sendTeamInvite({ teamId, projectId, email, inviteeName, roleLabel }) {
        commitState((prev) => {
          const team = prev.teams.find((t) => t.id === teamId);
          const proj = projectId ? prev.projects.find((p) => p.id === projectId) : undefined;
          return {
            ...prev,
            invites: [
              {
                id: `inv-${crypto.randomUUID().slice(0, 6)}`,
                teamId,
                teamName: team?.name ?? "Student Team",
                projectId: proj?.id ?? null,
                projectTitle: proj?.title ?? null,
                email,
                inviteeName: inviteeName || null,
                roleLabel: roleLabel || "Collaborator",
                invitedByName: prev.viewer.fullName,
                status: "pending",
                expiresAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
              },
              ...prev.invites,
            ],
          };
        });
        syncSupabaseAction({
          action: "sendTeamInvite",
          teamId,
          projectId,
          email,
          inviteeName,
          roleLabel,
        });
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
                body: created.subject,
                href: "/guidance",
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

      updateProfile(patch) {
        commitState((prev) => ({
          ...prev,
          viewer: { ...prev.viewer, ...patch },
        }));
        syncSupabaseAction({ action: "updateProfile", patch });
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
              body,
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
        const currentState = loadFromStorage();
        if (currentState.authMode === "supabase") {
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
        }

        const student = currentState.viewer;
        if (!student.id || !student.handle || !student.email || !student.rollNumber) {
          return {
            ok: false,
            error: "Required student profile details are missing. Complete your profile first.",
          };
        }

        if (activeSubmissionLocks.has(student.id)) {
          return {
            ok: false,
            error: "A ticket submission is already in progress. Please wait.",
          };
        }

        activeSubmissionLocks.add(student.id);
        try {
          const fieldErrors = validateTicketSubmissionInput(
            input,
            currentState.departments.map((d) => d.code),
          );
          const firstError = Object.values(fieldErrors)[0];
          if (firstError) {
            return { ok: false, error: firstError };
          }

          let outcome:
            | { ok: true; ticketId: string; referenceNumber: string }
            | { ok: false; error: string; cooldown?: CooldownStatus } = {
            ok: false,
            error: "Unable to create ticket.",
          };

          commitState((prev) => {
            const now = new Date();
            const cooldown = computeTicketCooldown(prev.supportTickets, prev.viewer.id, now);
            if (!cooldown.isEligible) {
              outcome = {
                ok: false,
                error: `You can raise another ticket in ${cooldown.remainingText}. You can continue communicating through your existing support requests.`,
                cooldown,
              };
              return prev;
            }

            let selectedProject: StudentProject | undefined;
            if (input.isProjectRelated && input.projectId) {
              selectedProject = prev.projects.find(
                (p) =>
                  p.id === input.projectId &&
                  (p.status === "published" ||
                    p.status === "featured" ||
                    p.status === "approved" ||
                    p.ownerId === prev.viewer.id ||
                    p.members.some((m) => m.id === prev.viewer.id)),
              );
              if (!selectedProject) {
                outcome = {
                  ok: false,
                  error: "Selected project is invalid or not accessible to your account.",
                };
                return prev;
              }
            }

            const nowIso = now.toISOString();
            const seq = prev.supportTickets.length + 1;
            const referenceNumber = `BX-SUP-${String(seq).padStart(4, "0")}`;
            const cleanSubject = sanitizePlainText(input.subject.trim());
            const cleanDescription = sanitizePlainText(input.description.trim());
            const ticketId = `ticket-${crypto.randomUUID()}`;
            const status: SupportTicketStatus = "unchecked";

            const createdTicket: SupportTicket = {
              id: ticketId,
              referenceNumber,
              studentId: prev.viewer.id,
              studentName: prev.viewer.fullName,
              studentUsername: prev.viewer.handle,
              studentEmail: prev.viewer.email,
              studentRollNumber: prev.viewer.rollNumber,
              type: input.type,
              category: input.category,
              priority: input.priority,
              departmentCode: input.departmentCode,
              contactNumber: input.contactNumber.trim(),
              isProjectRelated: Boolean(input.isProjectRelated && selectedProject),
              projectId: selectedProject?.id ?? null,
              projectTitle: selectedProject?.title ?? null,
              subject: cleanSubject,
              description: cleanDescription,
              attachments: input.attachments.slice(0, 2),
              assignedTo: null,
              isVerified: false,
              status,
              unreadAdminReplyCount: 0,
              createdAt: nowIso,
              updatedAt: nowIso,
              messages: [
                {
                  id: `tmsg-${crypto.randomUUID()}`,
                  ticketId,
                  authorId: prev.viewer.id,
                  authorName: prev.viewer.fullName,
                  authorRole: "student",
                  body: cleanDescription,
                  attachments: input.attachments.slice(0, 2),
                  createdAt: nowIso,
                },
              ],
            };

            outcome = { ok: true, ticketId, referenceNumber };

            return {
              ...prev,
              supportTickets: [createdTicket, ...prev.supportTickets],
              notifications: [
                {
                  id: `notif-sup-${crypto.randomUUID().slice(0, 8)}`,
                  type: "support.ticket_created",
                  title: `Support ticket ${referenceNumber} submitted`,
                  body: cleanSubject,
                  href: "/help",
                  readAt: null,
                  createdAt: nowIso,
                },
                ...prev.notifications,
              ],
            };
          });

          return outcome;
        } finally {
          activeSubmissionLocks.delete(student.id);
        }
      },

      async sendSupportReply(ticketId, body) {
        const err = validateReplyMessage(body);
        if (err) return { ok: false, error: err };

        const currentState = loadFromStorage();
        if (currentState.authMode === "supabase") {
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
        }

        let outcome: { ok: true } | { ok: false; error: string } = {
          ok: false,
          error: "Ticket not found.",
        };

        commitState((prev) => {
          const target = prev.supportTickets.find((t) => t.id === ticketId);
          if (!target || target.studentId !== prev.viewer.id) {
            outcome = { ok: false, error: "Support ticket not found or unauthorized." };
            return prev;
          }
          if (target.status === "closed") {
            outcome = {
              ok: false,
              error: "This ticket is closed and no longer accepts replies.",
            };
            return prev;
          }

          const nowIso = new Date().toISOString();
          const cleanBody = sanitizePlainText(body.trim());
          const newMessage = {
            id: `tmsg-${crypto.randomUUID()}`,
            ticketId,
            authorId: prev.viewer.id,
            authorName: prev.viewer.fullName,
            authorRole: "student" as const,
            body: cleanBody,
            createdAt: nowIso,
          };

          outcome = { ok: true };
          return {
            ...prev,
            supportTickets: prev.supportTickets.map((t) =>
              t.id === ticketId
                ? {
                    ...t,
                    updatedAt: nowIso,
                    unreadAdminReplyCount: 0,
                    messages: [...t.messages, newMessage],
                  }
                : t,
            ),
          };
        });

        return outcome;
      },

      markSupportTicketRead(ticketId) {
        const currentState = loadFromStorage();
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
        const currentState = loadFromStorage();
        if (currentState.authMode === "supabase") {
          await fetch("/api/auth/logout", { method: "POST" });
        }
        commitState((prev) => ({ ...prev, signedOut: true }));
      },

      signInBack() {
        commitState((prev) => ({ ...prev, signedOut: false }));
      },

      resetDemoData() {
        const fresh = createInitialState();
        memoryState = { ...fresh, authLoading: false };
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(STORAGE_KEY);
        }
        for (const l of listeners) l();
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
      .subscribe();

    return () => {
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
        techStacks: TECH_STACKS,
        profileSkills: PROFILE_SKILLS,
      },
      supportCatalogProjects,
      faqs: INITIAL_FAQS,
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

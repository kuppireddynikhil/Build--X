"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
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
  StudentCertificate,
  StudentComment,
  StudentProfile,
  StudentProject,
  StudentTeam,
  SupportSubmission,
  TagOption,
  TechOption,
} from "./types";
import { slugify } from "./utils";

const STORAGE_KEY = "buildx_student_frontend_state_v1";

export type StudentStoreState = {
  signedOut: boolean;
  viewer: StudentProfile;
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
  savedProjectIds: string[];
};

function createInitialState(): StudentStoreState {
  return {
    signedOut: false,
    viewer: INITIAL_VIEWER,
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
          projects: (parsed.projects ?? initialState.projects).map((project) => ({
            ...project,
            achievements:
              project.achievements ??
              initialState.projects.find((initialProject) => initialProject.id === project.id)
                ?.achievements ??
              [],
          })),
        };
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
};

type StudentStoreActions = {
  saveProject: (input: SaveProjectInput, intent: "draft" | "submit", existingId?: string) => string;
  submitProject: (projectId: string) => void;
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
  signOut: () => void;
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
  faqs: FaqItem[];
  actions: StudentStoreActions;
};

const StudentStoreContext = createContext<StoreContextValue | null>(null);

export function StudentStoreProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, loadFromStorage, () => SERVER_SNAPSHOT);

  const actions = useMemo<StudentStoreActions>(
    () => ({
      saveProject(input, intent, existingId) {
        const now = new Date().toISOString();
        const id = existingId || `proj-${crypto.randomUUID().slice(0, 8)}`;
        const categoryObj = CATEGORY_TAGS.find((c) => c.slug === input.categorySlug);
        const status = intent === "submit" ? "submitted" : "draft";

        commitState((prev) => {
          const existing = existingId ? prev.projects.find((p) => p.id === existingId) : undefined;
          const cover = input.coverUrl || "/images/covers/ai.svg";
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
            images: [{ url: cover, alt: input.title }],
            links: existing?.links ?? [],
            tags: categoryObj ? [categoryObj] : [],
            techs: input.techs,
            members: builtMembers,
            achievements: input.achievements ?? existing?.achievements ?? [],
            upvoteCount: existing?.upvoteCount ?? 0,
            upvotedByMe: existing?.upvotedByMe ?? false,
            readinessScore: existing?.readinessScore ?? null,
            verifiedBy: intent === "submit" ? "Pending Admin Review" : null,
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
                    ? "Submitted for Admin Verification"
                    : "Saved as draft",
                createdAt: now,
              },
            ],
            latestReview: existing?.latestReview ?? null,
          };

          const projects = existing
            ? prev.projects.map((p) => (p.id === id ? updatedProject : p))
            : [updatedProject, ...prev.projects];

          const notifications =
            intent === "submit"
              ? [
                  {
                    id: `notif-${crypto.randomUUID().slice(0, 6)}`,
                    type: "project.status_changed",
                    title: `"${input.title}" submitted for review`,
                    body: "Your project is queued for Build-X Admin Verification.",
                    href: `/projects/${id}`,
                    readAt: null,
                    createdAt: now,
                  },
                  ...prev.notifications,
                ]
              : prev.notifications;

          return { ...prev, projects, notifications };
        });

        return id;
      },

      submitProject(projectId) {
        const now = new Date().toISOString();
        commitState((prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  status: "submitted",
                  submittedAt: now,
                  updatedAt: now,
                  verifiedBy: "Pending Admin Review",
                  history: [
                    ...p.history,
                    {
                      id: `hist-${crypto.randomUUID().slice(0, 6)}`,
                      toStatus: "submitted",
                      note: "Submitted for verification",
                      createdAt: now,
                    },
                  ],
                }
              : p,
          ),
        }));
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
      },

      revokeInvite(inviteId) {
        commitState((prev) => ({
          ...prev,
          invites: prev.invites.filter((i) => i.id !== inviteId),
        }));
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
        return created;
      },

      registerEvent(eventId) {
        const code = `BX-EVT-2026-${Math.floor(100 + Math.random() * 900)}`;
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
      },

      markNotificationRead(id) {
        const now = new Date().toISOString();
        commitState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === id && !n.readAt ? { ...n, readAt: now } : n,
          ),
        }));
      },

      markAllNotificationsRead() {
        const now = new Date().toISOString();
        commitState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
        }));
      },

      updateNotificationPref(eventType, patch) {
        commitState((prev) => ({
          ...prev,
          notificationPrefs: prev.notificationPrefs.map((p) =>
            p.eventType === eventType ? { ...p, ...patch } : p,
          ),
        }));
      },

      updateProfile(patch) {
        commitState((prev) => ({
          ...prev,
          viewer: { ...prev.viewer, ...patch },
        }));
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
        return submission;
      },

      signOut() {
        commitState((prev) => ({ ...prev, signedOut: true }));
      },

      signInBack() {
        commitState((prev) => ({ ...prev, signedOut: false }));
      },

      resetDemoData() {
        const fresh = createInitialState();
        memoryState = fresh;
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(STORAGE_KEY);
        }
        for (const l of listeners) l();
      },
    }),
    [],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      taxonomy: {
        departments: DEPARTMENTS,
        categories: CATEGORY_TAGS,
        techStacks: TECH_STACKS,
        profileSkills: PROFILE_SKILLS,
      },
      faqs: INITIAL_FAQS,
      actions,
    }),
    [state, actions],
  );

  return <StudentStoreContext.Provider value={value}>{children}</StudentStoreContext.Provider>;
}

export function useStudentStore() {
  const ctx = useContext(StudentStoreContext);
  if (!ctx) throw new Error("useStudentStore must be used inside StudentStoreProvider");
  return ctx;
}

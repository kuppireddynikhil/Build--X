import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "../database.types";

type Client = SupabaseClient<Database>;

export async function listPortalTaxonomy(client: Client) {
  const [{ data: departments }, { data: tags }, { data: techStacks }, { data: skills }] =
    await Promise.all([
      client.from("departments").select("id, code, name").eq("is_active", true).order("code"),
      client.from("tags").select("id, name, slug, kind").order("name"),
      client.from("tech_stacks").select("id, name, slug").order("name"),
      client.from("skills").select("id, name, slug").order("name"),
    ]);

  return {
    departments: departments ?? [],
    categories: (tags ?? []).filter((t) => t.kind === "category" || t.kind === "domain"),
    awardTags: (tags ?? []).filter((t) => t.kind === "award"),
    techStacks: techStacks ?? [],
    skills: skills ?? [],
  };
}

export type PortalComment = {
  id: string;
  projectId: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  author: {
    id: string;
    name: string;
    rollNumber: string | null;
    handle: string | null;
    avatarUrl: string | null;
    departmentCode: string | null;
  };
  likeCount: number;
  likedByMe: boolean;
  replies: PortalComment[];
};

export async function listProjectComments(
  client: Client,
  projectId: string,
  viewerId: string,
): Promise<PortalComment[]> {
  const { data: rows, error } = await client
    .from("project_comments")
    .select("id, project_id, author_id, parent_id, body, created_at")
    .eq("project_id", projectId)
    .eq("is_internal", false)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  if (!rows?.length) return [];

  const commentIds = rows.map((r) => r.id);
  const authorIds = [...new Set(rows.map((r) => r.author_id))];

  const [{ data: likes }, { data: profiles }] = await Promise.all([
    client
      .from("project_comment_likes")
      .select("comment_id, profile_id")
      .in("comment_id", commentIds),
    client
      .from("profiles")
      .select("id, full_name, handle, avatar_url, department_id, roll_number")
      .in("id", authorIds),
  ]);

  const deptIds = [
    ...new Set((profiles ?? []).map((p) => p.department_id).filter((d): d is string => !!d)),
  ];
  const { data: depts } = deptIds.length
    ? await client.from("departments").select("id, code").in("id", deptIds)
    : { data: [] as { id: string; code: string }[] };
  const deptCode = new Map((depts ?? []).map((d) => [d.id, d.code]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const likesByComment = new Map<string, Set<string>>();
  for (const l of likes ?? []) {
    const set = likesByComment.get(l.comment_id) ?? new Set<string>();
    set.add(l.profile_id);
    likesByComment.set(l.comment_id, set);
  }

  const mapped = new Map<string, PortalComment>();
  for (const r of rows) {
    const p = profileById.get(r.author_id);
    const likeSet = likesByComment.get(r.id);
    mapped.set(r.id, {
      id: r.id,
      projectId: r.project_id,
      parentId: r.parent_id,
      body: r.body,
      createdAt: r.created_at,
      author: {
        id: r.author_id,
        name: p?.full_name ?? "BuildX Student",
        rollNumber: p?.roll_number ?? null,
        handle: p?.handle ?? null,
        avatarUrl: p?.avatar_url ?? null,
        departmentCode: p?.department_id ? (deptCode.get(p.department_id) ?? null) : null,
      },
      likeCount: likeSet?.size ?? 0,
      likedByMe: likeSet?.has(viewerId) ?? false,
      replies: [],
    });
  }

  const roots: PortalComment[] = [];
  for (const item of mapped.values()) {
    if (item.parentId && mapped.has(item.parentId)) {
      mapped.get(item.parentId)!.replies.push(item);
    } else {
      roots.push(item);
    }
  }
  return roots;
}

export type NetworkStudentCard = {
  id: string;
  fullName: string;
  handle: string | null;
  avatarUrl: string | null;
  bio: string | null;
  department: { code: string; name: string } | null;
  graduationYear: number | null;
  skills: string[];
  openToCollab: boolean;
  isFollowing: boolean;
  followsYou: boolean;
};

export async function getNetworkingSnapshot(client: Client, userId: string) {
  const [{ data: followingRows }, { data: followerRows }, { data: profiles }] = await Promise.all([
    client
      .from("connections")
      .select("following_id")
      .eq("follower_id", userId)
      .eq("kind", "follow")
      .eq("status", "accepted"),
    client
      .from("connections")
      .select("follower_id")
      .eq("following_id", userId)
      .eq("kind", "follow")
      .eq("status", "accepted"),
    client
      .from("profiles")
      .select(
        "id, full_name, handle, avatar_url, bio, department_id, graduation_year, open_to_collab",
      )
      .neq("id", userId)
      .in("visibility", ["public", "campus"])
      .eq("status", "active")
      .is("deleted_at", null)
      .not("onboarded_at", "is", null)
      .order("full_name", { ascending: true })
      .limit(120),
  ]);

  const followingSet = new Set((followingRows ?? []).map((r) => r.following_id));
  const followerSet = new Set((followerRows ?? []).map((r) => r.follower_id));
  const profileIds = (profiles ?? []).map((p) => p.id);
  const deptIds = [
    ...new Set((profiles ?? []).map((p) => p.department_id).filter((d): d is string => !!d)),
  ];

  const [{ data: depts }, { data: psLinks }] = await Promise.all([
    deptIds.length
      ? client.from("departments").select("id, code, name").in("id", deptIds)
      : Promise.resolve({ data: [] as { id: string; code: string; name: string }[] }),
    profileIds.length
      ? client.from("profile_skills").select("profile_id, skill_id").in("profile_id", profileIds)
      : Promise.resolve({ data: [] as { profile_id: string; skill_id: string }[] }),
  ]);

  const skillIds = [...new Set((psLinks ?? []).map((l) => l.skill_id))];
  const { data: skills } = skillIds.length
    ? await client.from("skills").select("id, name").in("id", skillIds)
    : { data: [] as { id: string; name: string }[] };

  const deptById = new Map((depts ?? []).map((d) => [d.id, { code: d.code, name: d.name }]));
  const skillById = new Map((skills ?? []).map((s) => [s.id, s.name]));

  const cards: NetworkStudentCard[] = (profiles ?? []).map((p) => ({
    id: p.id,
    fullName: p.full_name ?? "BuildX Student",
    handle: p.handle,
    avatarUrl: p.avatar_url,
    bio: p.bio,
    department: p.department_id ? (deptById.get(p.department_id) ?? null) : null,
    graduationYear: p.graduation_year,
    skills: (psLinks ?? [])
      .filter((l) => l.profile_id === p.id)
      .map((l) => skillById.get(l.skill_id))
      .filter((n): n is string => !!n),
    openToCollab: p.open_to_collab,
    isFollowing: followingSet.has(p.id),
    followsYou: followerSet.has(p.id),
  }));

  return {
    following: cards.filter((c) => c.isFollowing),
    followers: cards.filter((c) => c.followsYou),
    discover: cards.filter((c) => !c.isFollowing),
    counts: {
      following: followingSet.size,
      followers: followerSet.size,
    },
  };
}

export type PortalEventItem = Tables<"events"> & {
  registration: {
    id: string;
    status: Tables<"event_registrations">["status"];
    ticketCode: string;
  } | null;
};

export async function listPortalEvents(client: Client, userId: string): Promise<PortalEventItem[]> {
  const [{ data: events, error }, { data: regs }] = await Promise.all([
    client
      .from("events")
      .select("*")
      .eq("status", "published")
      .is("deleted_at", null)
      .order("starts_at", { ascending: true }),
    client
      .from("event_registrations")
      .select("id, event_id, status, ticket_code")
      .eq("profile_id", userId),
  ]);
  if (error) throw error;
  const regByEvent = new Map(
    (regs ?? []).map((r) => [
      r.event_id,
      { id: r.id, status: r.status, ticketCode: r.ticket_code },
    ]),
  );
  return (events ?? []).map((e) => ({
    ...e,
    registration: regByEvent.get(e.id) ?? null,
  }));
}

export type GuidanceTicketItem = Tables<"support_tickets"> & {
  department: { code: string; name: string } | null;
  project: { id: string; title: string } | null;
  messages: {
    id: string;
    authorId: string | null;
    authorName: string;
    isMine: boolean;
    body: string;
    createdAt: string;
  }[];
};

export async function listMyGuidanceRequests(
  client: Client,
  userId: string,
): Promise<GuidanceTicketItem[]> {
  const { data: tickets, error } = await client
    .from("support_tickets")
    .select("*")
    .eq("requester_id", userId)
    .eq("kind", "guidance")
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!tickets?.length) return [];

  const ticketIds = tickets.map((t) => t.id);
  const deptIds = [...new Set(tickets.map((t) => t.department_id).filter((d): d is string => !!d))];
  const projectIds = [...new Set(tickets.map((t) => t.project_id).filter((p): p is string => !!p))];

  const [{ data: messages }, { data: depts }, { data: projects }] = await Promise.all([
    client
      .from("ticket_messages")
      .select("id, ticket_id, author_id, body, created_at")
      .in("ticket_id", ticketIds)
      .eq("is_internal", false)
      .order("created_at", { ascending: true }),
    deptIds.length
      ? client.from("departments").select("id, code, name").in("id", deptIds)
      : Promise.resolve({ data: [] as { id: string; code: string; name: string }[] }),
    projectIds.length
      ? client.from("projects").select("id, title").in("id", projectIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);

  const authorIds = [
    ...new Set((messages ?? []).map((m) => m.author_id).filter((a): a is string => !!a)),
  ];
  const { data: authors } = authorIds.length
    ? await client.from("profiles").select("id, full_name").in("id", authorIds)
    : { data: [] as { id: string; full_name: string | null }[] };

  const deptById = new Map((depts ?? []).map((d) => [d.id, { code: d.code, name: d.name }]));
  const projectById = new Map((projects ?? []).map((p) => [p.id, { id: p.id, title: p.title }]));
  const authorById = new Map((authors ?? []).map((a) => [a.id, a.full_name ?? "BuildX Mentor"]));

  return tickets.map((t) => ({
    ...t,
    department: t.department_id ? (deptById.get(t.department_id) ?? null) : null,
    project: t.project_id ? (projectById.get(t.project_id) ?? null) : null,
    messages: (messages ?? [])
      .filter((m) => m.ticket_id === t.id)
      .map((m) => ({
        id: m.id,
        authorId: m.author_id,
        authorName:
          m.author_id === userId
            ? "You"
            : m.author_id
              ? (authorById.get(m.author_id) ?? "BuildX Staff")
              : "BuildX Staff",
        isMine: m.author_id === userId,
        body: m.body,
        createdAt: m.created_at,
      })),
  }));
}

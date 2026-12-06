import type { SupabaseClient } from "@supabase/supabase-js";
import { type TableParams, tableRange } from "@buildx/utils";
import type { Database, ProjectStatus, Tables } from "../database.types";

type Client = SupabaseClient<Database>;

export const SHOWCASE_STATUSES: ProjectStatus[] = ["published", "featured"];

export type ShowcaseSort = "trending" | "newest" | "upvoted" | "alpha";

export type ShowcaseCard = Pick<
  Tables<"projects">,
  | "id"
  | "slug"
  | "title"
  | "tagline"
  | "problem"
  | "cover_url"
  | "kind"
  | "status"
  | "upvote_count"
  | "published_at"
  | "department_id"
> & {
  department?: { code: string; name: string } | null;
  techs: string[];
  categories: { name: string; slug: string }[];
  images: string[];
  lead: { id: string; name: string; handle: string | null; avatarUrl: string | null } | null;
};

const CARD_COLUMNS =
  "id, slug, title, tagline, problem, cover_url, kind, status, upvote_count, published_at, department_id, owner_id" as const;

async function attachCardMeta(
  client: Client,
  rows: (Omit<ShowcaseCard, "department" | "techs" | "categories" | "images" | "lead"> & {
    owner_id: string;
  })[],
): Promise<ShowcaseCard[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const deptIds = [...new Set(rows.map((r) => r.department_id))];
  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];

  const [{ data: depts }, { data: links }, { data: tagLinks }, { data: media }, { data: owners }] =
    await Promise.all([
      client.from("departments").select("id, code, name").in("id", deptIds),
      client.from("project_tech_stacks").select("project_id, tech_stack_id").in("project_id", ids),
      client.from("project_tags").select("project_id, tag_id").in("project_id", ids),
      client
        .from("project_media")
        .select("project_id, url, kind, position")
        .in("project_id", ids)
        .eq("kind", "image")
        .order("position"),
      client.from("public_profiles").select("id, full_name, handle, avatar_url").in("id", ownerIds),
    ]);

  const techIds = [...new Set((links ?? []).map((l) => l.tech_stack_id))];
  const tagIds = [...new Set((tagLinks ?? []).map((l) => l.tag_id))];

  const [{ data: techs }, { data: tags }] = await Promise.all([
    techIds.length
      ? client.from("tech_stacks").select("id, name").in("id", techIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    tagIds.length
      ? client.from("tags").select("id, name, slug, kind").in("id", tagIds)
      : Promise.resolve({ data: [] as { id: string; name: string; slug: string; kind: string }[] }),
  ]);

  const techName = new Map((techs ?? []).map((t) => [t.id, t.name]));
  const tagById = new Map((tags ?? []).map((t) => [t.id, t]));
  const deptById = new Map((depts ?? []).map((d) => [d.id, { code: d.code, name: d.name }]));
  const ownerById = new Map((owners ?? []).map((o) => [o.id, o]));

  return rows.map(({ owner_id, ...r }) => {
    const owner = ownerById.get(owner_id);
    const gallery = (media ?? []).filter((m) => m.project_id === r.id).map((m) => m.url);
    const images = [
      ...(r.cover_url ? [r.cover_url] : []),
      ...gallery.filter((u) => u !== r.cover_url),
    ];
    const projectTags = (tagLinks ?? [])
      .filter((l) => l.project_id === r.id)
      .map((l) => tagById.get(l.tag_id))
      .filter((t): t is { id: string; name: string; slug: string; kind: string } => !!t);
    const categories = projectTags
      .filter((t) => t.kind === "category" || t.kind === "domain")
      .map((t) => ({ name: t.name, slug: t.slug }));

    return {
      ...r,
      department: deptById.get(r.department_id) ?? null,
      techs: (links ?? [])
        .filter((l) => l.project_id === r.id)
        .map((l) => techName.get(l.tech_stack_id))
        .filter((n): n is string => !!n),
      categories,
      images,
      lead: owner
        ? {
            id: owner.id,
            name: owner.full_name ?? "BuildX maker",
            handle: owner.handle ?? null,
            avatarUrl: owner.avatar_url ?? null,
          }
        : null,
    };
  });
}

/** Public showcase listing (anon client friendly). */
export async function listShowcaseProjects(
  client: Client,
  opts: {
    q?: string;
    departmentCodes?: string[];
    categorySlugs?: string[];
    techSlugs?: string[];
    kind?: "solo" | "team";
    sort?: ShowcaseSort;
    page?: number;
    perPage?: number;
    featuredOnly?: boolean;
  } = {},
) {
  const perPage = opts.perPage ?? 12;
  const page = Math.max(1, opts.page ?? 1);
  let projectIdsFilter: string[] | null = null;

  if (opts.categorySlugs?.length) {
    const { data: tagRows } = await client.from("tags").select("id").in("slug", opts.categorySlugs);
    const tagIds = (tagRows ?? []).map((t) => t.id);
    if (!tagIds.length) return { items: [], total: 0, page, perPage };
    const { data: ptRows } = await client
      .from("project_tags")
      .select("project_id")
      .in("tag_id", tagIds);
    projectIdsFilter = [...new Set((ptRows ?? []).map((r) => r.project_id))];
    if (!projectIdsFilter.length) return { items: [], total: 0, page, perPage };
  }

  if (opts.techSlugs?.length) {
    const { data: techRows } = await client
      .from("tech_stacks")
      .select("id")
      .in("slug", opts.techSlugs);
    const techIds = (techRows ?? []).map((t) => t.id);
    if (!techIds.length) return { items: [], total: 0, page, perPage };
    const { data: ptsRows } = await client
      .from("project_tech_stacks")
      .select("project_id")
      .in("tech_stack_id", techIds);
    const techProjectIds = new Set((ptsRows ?? []).map((r) => r.project_id));
    projectIdsFilter = projectIdsFilter
      ? projectIdsFilter.filter((id) => techProjectIds.has(id))
      : [...techProjectIds];
    if (!projectIdsFilter.length) return { items: [], total: 0, page, perPage };
  }

  let query = client
    .from("projects")
    .select(CARD_COLUMNS, { count: "exact" })
    .in("status", opts.featuredOnly ? ["featured"] : SHOWCASE_STATUSES)
    .is("deleted_at", null);

  if (projectIdsFilter) query = query.in("id", projectIdsFilter);
  if (opts.kind) query = query.eq("kind", opts.kind);
  if (opts.q) query = query.textSearch("search", opts.q, { type: "websearch", config: "english" });
  if (opts.departmentCodes?.length) {
    const { data: depts } = await client
      .from("departments")
      .select("id")
      .in("code", opts.departmentCodes);
    const deptIds = (depts ?? []).map((d) => d.id);
    if (!deptIds.length) return { items: [], total: 0, page, perPage };
    query = query.in("department_id", deptIds);
  }
  query =
    opts.sort === "upvoted"
      ? query.order("upvote_count", { ascending: false })
      : opts.sort === "alpha"
        ? query.order("title", { ascending: true })
        : opts.sort === "trending"
          ? query
              .order("featured_at", { ascending: false, nullsFirst: false })
              .order("upvote_count", { ascending: false })
          : query.order("published_at", { ascending: false, nullsFirst: false });

  const [from, to] = tableRange({ page, perPage });
  const { data, count, error } = await query.range(from, to);
  if (error) throw error;
  return { items: await attachCardMeta(client, data ?? []), total: count ?? 0, page, perPage };
}

export type ProjectDetail = Tables<"projects"> & {
  department: { code: string; name: string } | null;
  members: {
    id: string;
    name: string;
    rollNumber: string | null;
    handle: string | null;
    avatarUrl: string | null;
    department: { code: string; name: string } | null;
    role: "lead" | "member";
    roleLabel: string | null;
  }[];
  techs: string[];
  tags: { name: string; slug: string; kind: string }[];
  media: {
    id: string;
    kind: "image" | "video";
    storage_key: string | null;
    url: string;
    alt: string | null;
    position: number;
  }[];
  links: { id: string; label: string; url: string }[];
};

async function hydrateProject(
  client: Client,
  project: Tables<"projects">,
  opts: { includeCampusProfiles?: boolean } = {},
): Promise<ProjectDetail> {
  const [
    { data: dept },
    { data: members },
    { data: techLinks },
    { data: tagLinks },
    { data: mediaRows },
    { data: linkRows },
  ] = await Promise.all([
    client.from("departments").select("code, name").eq("id", project.department_id).maybeSingle(),
    client
      .from("project_members")
      .select("profile_id, role, role_label")
      .eq("project_id", project.id),
    client.from("project_tech_stacks").select("tech_stack_id").eq("project_id", project.id),
    client.from("project_tags").select("tag_id").eq("project_id", project.id),
    client
      .from("project_media")
      .select("id, kind, storage_key, url, alt, position")
      .eq("project_id", project.id)
      .order("position"),
    client.from("project_links").select("id, label, url").eq("project_id", project.id),
  ]);
  const memberIds = (members ?? []).map((m) => m.profile_id);
  const profileSelect = "id, full_name, handle, avatar_url, department_id";
  const campusProfileSelect = "id, full_name, handle, avatar_url, department_id, roll_number";
  const [{ data: publicProfiles }, { data: campusProfiles }, { data: techs }, { data: tags }] =
    await Promise.all([
      memberIds.length
        ? client.from("public_profiles").select(profileSelect).in("id", memberIds)
        : Promise.resolve({
            data: [] as {
              id: string;
              full_name: string | null;
              handle: string | null;
              avatar_url: string | null;
              department_id: string | null;
            }[],
          }),
      memberIds.length && opts.includeCampusProfiles
        ? client.from("profiles").select(campusProfileSelect).in("id", memberIds)
        : Promise.resolve({
            data: [] as {
              id: string;
              full_name: string | null;
              handle: string | null;
              avatar_url: string | null;
              department_id: string | null;
              roll_number: string | null;
            }[],
          }),
      techLinks?.length
        ? client
            .from("tech_stacks")
            .select("name")
            .in(
              "id",
              techLinks.map((t) => t.tech_stack_id),
            )
        : Promise.resolve({ data: [] as { name: string }[] }),
      tagLinks?.length
        ? client
            .from("tags")
            .select("name, slug, kind")
            .in(
              "id",
              tagLinks.map((t) => t.tag_id),
            )
        : Promise.resolve({ data: [] as { name: string; slug: string; kind: string }[] }),
    ]);

  const byId = new Map<
    string,
    {
      id: string;
      full_name: string | null;
      handle: string | null;
      avatar_url: string | null;
      department_id: string | null;
      roll_number?: string | null;
    }
  >();
  for (const p of publicProfiles ?? []) byId.set(p.id, p);
  for (const p of campusProfiles ?? []) byId.set(p.id, p);

  const memberDeptIds = [
    ...new Set([...byId.values()].map((p) => p.department_id).filter((d): d is string => !!d)),
  ];
  const { data: memberDepts } = memberDeptIds.length
    ? await client.from("departments").select("id, code, name").in("id", memberDeptIds)
    : { data: [] as { id: string; code: string; name: string }[] };
  const deptById = new Map((memberDepts ?? []).map((d) => [d.id, { code: d.code, name: d.name }]));

  return {
    ...project,
    department: dept ?? null,
    members: (members ?? []).map((m) => {
      const p = byId.get(m.profile_id);
      return {
        id: m.profile_id,
        name: p?.full_name ?? "BuildX maker",
        rollNumber: p?.roll_number ?? null,
        handle: p?.handle ?? null,
        avatarUrl: p?.avatar_url ?? null,
        department: p?.department_id ? (deptById.get(p.department_id) ?? null) : null,
        role: m.role,
        roleLabel: m.role_label ?? null,
      };
    }),
    techs: (techs ?? []).map((t) => t.name),
    tags: tags ?? [],
    media: mediaRows ?? [],
    links: linkRows ?? [],
  };
}

export async function getPublishedProjectBySlug(client: Client, slug: string) {
  const { data, error } = await client
    .from("projects")
    .select("*")
    .eq("slug", slug)
    .in("status", SHOWCASE_STATUSES)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return data ? hydrateProject(client, data) : null;
}

/** Any project the caller can see under RLS (portal detail, admin review). */
export async function getProjectById(client: Client, id: string) {
  const { data, error } = await client
    .from("projects")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return data ? hydrateProject(client, data, { includeCampusProfiles: true }) : null;
}

export type MyProjectSummary = {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  cover_url: string | null;
  status: ProjectStatus;
  kind: "solo" | "team";
  owner_id: string;
  department_id: string;
  department: { code: string; name: string } | null;
  categories: { name: string; slug: string }[];
  myRole: "lead" | "member";
  myRoleLabel: string;
  updated_at: string;
  submitted_at: string | null;
  published_at: string | null;
};

export async function listMyProjects(client: Client, userId: string): Promise<MyProjectSummary[]> {
  const [{ data: memberships }, { data: owned }] = await Promise.all([
    client.from("project_members").select("project_id, role, role_label").eq("profile_id", userId),
    client.from("projects").select("id").eq("owner_id", userId).is("deleted_at", null),
  ]);

  const roleByProject = new Map(
    (memberships ?? []).map((m) => [m.project_id, { role: m.role, roleLabel: m.role_label }]),
  );
  const ids = [
    ...new Set([
      ...(memberships ?? []).map((m) => m.project_id),
      ...(owned ?? []).map((o) => o.id),
    ]),
  ];
  if (!ids.length) return [];

  const { data, error } = await client
    .from("projects")
    .select(
      "id, slug, title, tagline, cover_url, status, kind, owner_id, department_id, updated_at, submitted_at, published_at",
    )
    .in("id", ids)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  const rows = data ?? [];
  if (!rows.length) return [];

  const deptIds = [...new Set(rows.map((r) => r.department_id))];
  const projectIds = rows.map((r) => r.id);
  const [{ data: depts }, { data: tagLinks }] = await Promise.all([
    client.from("departments").select("id, code, name").in("id", deptIds),
    client.from("project_tags").select("project_id, tag_id").in("project_id", projectIds),
  ]);
  const tagIds = [...new Set((tagLinks ?? []).map((l) => l.tag_id))];
  const { data: tags } = tagIds.length
    ? await client.from("tags").select("id, name, slug, kind").in("id", tagIds)
    : { data: [] as { id: string; name: string; slug: string; kind: string }[] };
  const deptById = new Map((depts ?? []).map((d) => [d.id, { code: d.code, name: d.name }]));
  const tagById = new Map((tags ?? []).map((t) => [t.id, t]));

  return rows.map((r) => {
    const member = roleByProject.get(r.id);
    const isOwner = r.owner_id === userId;
    const role: "lead" | "member" = member?.role ?? (isOwner ? "lead" : "member");
    const myRoleLabel =
      member?.roleLabel?.trim() || (role === "lead" ? "Team Lead" : "Team Member");
    const categories = (tagLinks ?? [])
      .filter((l) => l.project_id === r.id)
      .map((l) => tagById.get(l.tag_id))
      .filter(
        (t): t is { id: string; name: string; slug: string; kind: string } =>
          !!t && (t.kind === "category" || t.kind === "domain"),
      )
      .map((t) => ({ name: t.name, slug: t.slug }));

    return {
      ...r,
      department: deptById.get(r.department_id) ?? null,
      categories,
      myRole: role,
      myRoleLabel,
    };
  });
}

export async function getStatusHistory(client: Client, projectId: string) {
  const { data, error } = await client
    .from("project_status_history")
    .select("id, from_status, to_status, note, actor_id, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export type ApprovalRow = Pick<
  Tables<"projects">,
  | "id"
  | "slug"
  | "title"
  | "status"
  | "kind"
  | "submitted_at"
  | "department_id"
  | "assigned_reviewer_id"
  | "updated_at"
> & { department: string | null; owner: string | null };

const APPROVAL_SORTABLE = new Set(["title", "status", "submitted_at", "updated_at"]);

/** Admin approvals table (server-side pagination, sorting, search, facets). */
export async function listProjectsForAdmin(client: Client, params: TableParams) {
  let query = client
    .from("projects")
    .select(
      "id, slug, title, status, kind, submitted_at, department_id, assigned_reviewer_id, updated_at, owner_id",
      { count: "exact" },
    )
    .is("deleted_at", null);

  const statuses = params.filters.status as ProjectStatus[] | undefined;
  if (statuses?.length) query = query.in("status", statuses);
  if (params.filters.department?.length)
    query = query.in("department_id", params.filters.department);
  if (params.q) query = query.ilike("title", `%${params.q.replace(/[%_]/g, "")}%`);
  const sort =
    params.sort && APPROVAL_SORTABLE.has(params.sort.id)
      ? params.sort
      : { id: "submitted_at", desc: true };
  query = query.order(sort.id as "submitted_at", { ascending: !sort.desc, nullsFirst: false });

  const [from, to] = tableRange(params);
  const { data, count, error } = await query.range(from, to);
  if (error) throw error;

  const rows = data ?? [];
  const deptIds = [...new Set(rows.map((r) => r.department_id))];
  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const [{ data: depts }, { data: owners }] = await Promise.all([
    deptIds.length
      ? client.from("departments").select("id, code").in("id", deptIds)
      : Promise.resolve({ data: [] as { id: string; code: string }[] }),
    ownerIds.length
      ? client.from("profiles").select("id, full_name").in("id", ownerIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
  ]);
  const dept = new Map((depts ?? []).map((d) => [d.id, d.code]));
  const owner = new Map((owners ?? []).map((o) => [o.id, o.full_name]));
  const items: ApprovalRow[] = rows.map(({ owner_id, ...r }) => ({
    ...r,
    department: dept.get(r.department_id) ?? null,
    owner: owner.get(owner_id) ?? null,
  }));
  return { items, total: count ?? 0 };
}

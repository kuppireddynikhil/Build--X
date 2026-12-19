import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import type { Organization, OrganizationEvent, OrganizationTeamMember } from "@/lib/types";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        source: "error",
        organizations: [],
        events: [],
        error: "Supabase environment variables are not configured in .env.local.",
      },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      {
        source: "error",
        organizations: [],
        events: [],
        error: "Supabase client could not be initialized.",
      },
      { status: 503 },
    );
  }

  const [{ data: orgRows, error: orgErr }, { data: eventRows, error: eventsErr }] =
    await Promise.all([
      supabase
        .from("organizations")
        .select("*, organization_members(*)")
        .eq("status", "approved")
        .order("created_at", { ascending: false }),
      supabase
        .from("organization_events")
        .select("*")
        .order("event_date", { ascending: true }),
    ]);

  if (orgErr || eventsErr) {
    return NextResponse.json(
      {
        source: "error",
        organizations: [],
        events: [],
        error: orgErr?.message ?? eventsErr?.message ?? "Unable to load organizations from Supabase.",
      },
      { status: 500 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError) {
    return NextResponse.json({ error: authError.message }, { status: 500 });
  }
  const registrationsRes = user
    ? await supabase
        .from("organization_event_registrations")
        .select("event_id, ticket_code")
        .eq("user_id", user.id)
    : { data: [], error: null };
  const registrationTableMissing =
    registrationsRes.error?.code === "PGRST205" ||
    (registrationsRes.error?.message.toLowerCase().includes("organization_event_registrations") &&
      registrationsRes.error.message.toLowerCase().includes("schema cache"));
  if (registrationsRes.error && !registrationTableMissing) {
    return NextResponse.json(
      {
        error: registrationsRes.error.message,
      },
      { status: 500 },
    );
  }
  const registrationByEvent = new Map(
    (registrationsRes.data ?? []).map((registration) => [
      registration.event_id,
      { status: "registered" as const, ticketCode: registration.ticket_code },
    ]),
  );
  const organizationEventRegistrationAvailable = !registrationTableMissing;

  if (!orgRows || orgRows.length === 0) {
    return NextResponse.json({
      source: "supabase",
      organizations: [],
      events: [],
      organizationEventRegistrationAvailable,
    });
  }

  const memberEmails = [
    ...new Set(
      orgRows.flatMap((row) =>
        Array.isArray(row.organization_members)
          ? row.organization_members
              .map((member: { email?: string }) => member.email?.trim().toLowerCase())
              .filter((email: string | undefined): email is string => Boolean(email))
          : [],
      ),
    ),
  ];
  const supabaseUser = await supabase.auth.getUser();
  const profileLookupClient = createAdminSupabaseClient() ?? supabase;
  const fetchOrgMemberProfiles = async (
    client: NonNullable<ReturnType<typeof createAdminSupabaseClient>> | typeof supabase,
  ) =>
    client
      .from("profiles")
      .select("id, email, username, department_code, study_year, avatar_url")
      .in("email", memberEmails);

  const [profilesResInit, departmentsRes] = await Promise.all([
    supabaseUser.data.user && memberEmails.length > 0
      ? fetchOrgMemberProfiles(profileLookupClient)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("departments").select("code, name"),
  ]);

  let profilesRes = profilesResInit;
  if (profilesRes.error && profileLookupClient !== supabase && memberEmails.length > 0) {
    profilesRes = await fetchOrgMemberProfiles(supabase);
  }

  if (profilesRes.error || departmentsRes.error) {
    return NextResponse.json(
      {
        error:
          profilesRes.error?.message ??
          departmentsRes.error?.message ??
          "Unable to load organization member profiles.",
      },
      { status: 500 },
    );
  }

  const departmentNames = new Map(
    (departmentsRes.data ?? []).map((department) => [department.code, department.name]),
  );
  const profilesByEmail = new Map(
    (profilesRes.data ?? []).map((profile) => [profile.email.toLowerCase(), profile]),
  );

  const sortedOrgRows = [...orgRows].sort(
    (
      a: { id: string; slug: string; display_priority?: number | null; created_at?: string },
      b: { id: string; slug: string; display_priority?: number | null; created_at?: string },
    ) => {
      const pA =
        a.id === "org-gdg" || a.slug === "google-developer-groups-on-campus"
          ? 0
          : (a.display_priority ?? 100);
      const pB =
        b.id === "org-gdg" || b.slug === "google-developer-groups-on-campus"
          ? 0
          : (b.display_priority ?? 100);
      if (pA !== pB) return pA - pB;
      return (b.created_at ?? "").localeCompare(a.created_at ?? "");
    },
  );

  const organizations: Organization[] = sortedOrgRows.map((row) => {
    const members: OrganizationTeamMember[] = Array.isArray(row.organization_members)
      ? [...row.organization_members]
          .sort(
            (a: { display_order?: number }, b: { display_order?: number }) =>
              (a.display_order ?? 0) - (b.display_order ?? 0),
          )
          .map((m: {
              id: string;
              name: string;
              role: OrganizationTeamMember["role"];
              role_title: string;
              email: string;
              branch_code?: string | null;
              study_year?: number | null;
            }) => {
            const profile = profilesByEmail.get(m.email.trim().toLowerCase());
            const departmentCode = profile?.department_code ?? m.branch_code ?? null;
            return {
              id: m.id,
              name: m.name,
              role: m.role,
              roleTitle: m.role_title,
              profileId: profile?.id,
              profileHandle: profile?.username ?? undefined,
              avatarUrl: profile?.avatar_url ?? null,
              branchName: departmentCode
                ? departmentNames.get(departmentCode) ?? departmentCode
                : undefined,
              studyYear: profile?.study_year ?? m.study_year ?? undefined,
            };
          })
      : [];

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      logo: row.logo,
      coverImage: row.cover_image,
      category: row.category,
      shortDescription: row.short_description,
      description: row.description,
      objectives: Array.isArray(row.objectives) ? row.objectives : [],
      activities: Array.isArray(row.activities) ? row.activities : [],
      head: {
        name: row.head_name,
      },
      teamMembers: members,
      memberCount: row.member_count ?? 0,
      status: row.status,
      createdAt: row.created_at,
    };
  });

  const events: OrganizationEvent[] = (eventRows ?? []).map((ev) => ({
    id: ev.id,
    organizationId: ev.organization_id,
    title: ev.title,
    description: ev.description,
    image: ev.image ?? null,
    date: ev.event_date,
    time: ev.event_time,
    venue: ev.venue,
    status: ev.status,
    myRegistration: registrationByEvent.get(ev.id) ?? null,
  }));

  return NextResponse.json({
    source: "supabase",
    organizations,
    events,
    organizationEventRegistrationAvailable,
  });
}

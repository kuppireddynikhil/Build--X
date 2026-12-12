import { NextResponse } from "next/server";
import { MOCK_EVENTS, MOCK_ORGANIZATIONS } from "@/lib/organizations/organizationMockData";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Organization, OrganizationEvent, OrganizationTeamMember } from "@/lib/types";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      source: "fallback",
      organizations: MOCK_ORGANIZATIONS.filter((o) => o.status === "approved"),
      events: MOCK_EVENTS,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({
      source: "fallback",
      organizations: MOCK_ORGANIZATIONS.filter((o) => o.status === "approved"),
      events: MOCK_EVENTS,
    });
  }

  const [{ data: orgRows, error: orgErr }, { data: eventRows }] = await Promise.all([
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

  if (orgErr || !orgRows || orgRows.length === 0) {
    return NextResponse.json({
      source: "fallback",
      organizations: MOCK_ORGANIZATIONS.filter((o) => o.status === "approved"),
      events: MOCK_EVENTS,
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
  const [profilesRes, departmentsRes] =
    supabaseUser.data.user && memberEmails.length > 0
      ? await Promise.all([
          supabase
            .from("profiles")
            .select("id, email, department_code, study_year")
            .in("email", memberEmails),
          supabase.from("departments").select("code, name"),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];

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

  const organizations: Organization[] = orgRows.map((row) => {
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
            }) => {
            const profile = profilesByEmail.get(m.email.trim().toLowerCase());
            const departmentCode = profile?.department_code ?? null;
            return {
              id: m.id,
              name: m.name,
              role: m.role,
              roleTitle: m.role_title,
              profileId: profile?.id,
              branchName: departmentCode
                ? departmentNames.get(departmentCode) ?? departmentCode
                : undefined,
              studyYear: profile?.study_year ?? undefined,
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
  }));

  return NextResponse.json({
    source: "supabase",
    organizations,
    events,
  });
}

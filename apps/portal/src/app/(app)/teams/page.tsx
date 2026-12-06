import { requireAccess } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { EmptyState } from "@buildx/ui/blocks/states";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { formatDate } from "@buildx/utils";
import { FilePlus2, Mail, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InviteResponse } from "../invites/[token]/invite-response";

export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage() {
  const access = await requireAccess();
  const supabase = await createClient();

  const [{ data: incomingInvites }, { data: memberships }] = await Promise.all([
    supabase
      .from("team_invites")
      .select("id, token, team_id, project_id, role_label, expires_at, status")
      .eq("email", access.email.toLowerCase())
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    supabase
      .from("team_members")
      .select("team_id, role, role_label")
      .eq("profile_id", access.userId),
  ]);

  const myTeamIds = [...new Set((memberships ?? []).map((m) => m.team_id))];
  const inviteTeamIds = [...new Set((incomingInvites ?? []).map((i) => i.team_id))];
  const allTeamIds = [...new Set([...myTeamIds, ...inviteTeamIds])];

  const [{ data: teams }, { data: projects }, { data: allMembers }] = await Promise.all([
    allTeamIds.length
      ? supabase.from("teams").select("id, name, slug, created_at").in("id", allTeamIds)
      : Promise.resolve({
          data: [] as { id: string; name: string; slug: string; created_at: string }[],
        }),
    allTeamIds.length
      ? supabase
          .from("projects")
          .select("id, title, status, team_id")
          .in("team_id", allTeamIds)
          .is("deleted_at", null)
      : Promise.resolve({
          data: [] as { id: string; title: string; status: string; team_id: string | null }[],
        }),
    myTeamIds.length
      ? supabase
          .from("team_members")
          .select("team_id, profile_id, role, role_label")
          .in("team_id", myTeamIds)
      : Promise.resolve({
          data: [] as {
            team_id: string;
            profile_id: string;
            role: string;
            role_label: string | null;
          }[],
        }),
  ]);

  const memberIds = [...new Set((allMembers ?? []).map((m) => m.profile_id))];
  const { data: profiles } = memberIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", memberIds)
    : { data: [] as { id: string; full_name: string | null }[] };

  const teamById = new Map((teams ?? []).map((t) => [t.id, t]));
  const profileName = new Map((profiles ?? []).map((p) => [p.id, p.full_name ?? "BuildX Student"]));

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Teams"
        description="Manage your project teams and respond to pending team invitations."
        actions={
          <Button asChild>
            <Link href="/projects/new">
              <FilePlus2 className="size-4" aria-hidden /> New Team Project
            </Link>
          </Button>
        }
      />

      {incomingInvites?.length ? (
        <section aria-labelledby="pending-invites" className="grid gap-3">
          <h2 id="pending-invites" className="flex items-center gap-2 text-base font-semibold">
            <Mail className="text-primary size-4" aria-hidden />
            Pending Invitations ({incomingInvites.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {incomingInvites.map((inv) => {
              const team = teamById.get(inv.team_id);
              const project = projects?.find((p) => p.id === inv.project_id);
              const expired = new Date(inv.expires_at) < new Date();
              return (
                <Card key={inv.id} className="border-primary/30 bg-primary/5">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">{team?.name ?? "Build-X Team"}</CardTitle>
                    <CardDescription>
                      {project ? `Project: ${project.title}` : "Team collaboration invite"}
                      {inv.role_label ? ` · Role: ${inv.role_label}` : ""}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {expired ? (
                      <p className="text-muted-foreground text-sm">This invite has expired.</p>
                    ) : (
                      <InviteResponse token={inv.token} />
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="my-teams" className="grid gap-3">
        <h2 id="my-teams" className="text-base font-semibold">
          Your Teams
        </h2>
        {myTeamIds.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No teams yet"
            description="Create a team project or accept a teammate's invitation to collaborate."
            action={
              <Button asChild size="sm">
                <Link href="/projects/new">Start a team project</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {myTeamIds.map((teamId) => {
              const team = teamById.get(teamId);
              const teamProjects = (projects ?? []).filter((p) => p.team_id === teamId);
              const members = (allMembers ?? []).filter((m) => m.team_id === teamId);
              return (
                <Card key={teamId}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">{team?.name ?? "Team"}</CardTitle>
                    {team ? (
                      <CardDescription>Created {formatDate(team.created_at)}</CardDescription>
                    ) : null}
                  </CardHeader>
                  <CardContent className="grid gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground mb-1.5 text-xs font-medium uppercase">
                        Members ({members.length})
                      </p>
                      <ul className="grid gap-1.5">
                        {members.map((m) => (
                          <li key={m.profile_id} className="flex items-center justify-between">
                            <span>{profileName.get(m.profile_id) ?? "Student"}</span>
                            <Badge variant="secondary" className="text-xs">
                              {m.role_label ?? (m.role === "lead" ? "Team Lead" : "Team Member")}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {teamProjects.length ? (
                      <div>
                        <p className="text-muted-foreground mb-1.5 text-xs font-medium uppercase">
                          Projects
                        </p>
                        <ul className="grid gap-1.5">
                          {teamProjects.map((p) => (
                            <li key={p.id} className="flex items-center justify-between gap-2">
                              <Link
                                href={`/projects/${p.id}`}
                                className="truncate font-medium hover:underline"
                              >
                                {p.title}
                              </Link>
                              <StatusBadge status={p.status} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

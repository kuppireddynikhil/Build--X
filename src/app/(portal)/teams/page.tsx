"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { StatusBadge } from "@/components/blocks/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import { formatDate, formatStudentTag } from "@/lib/utils";
import { Check, Mail, Plus, Users, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

export default function TeamsPage() {
  const { state, taxonomy, actions } = useStudentStore();

  const [teamName, setTeamName] = useState("");
  const [teamDept, setTeamDept] = useState(state.viewer.departmentCode || "CSE");
  const [teamDesc, setTeamDesc] = useState("");

  const [invTeamId, setInvTeamId] = useState(state.teams[0]?.id ?? "");
  const [invName, setInvName] = useState("");
  const [invEmail, setInvEmail] = useState("");
  const [invRole, setInvRole] = useState("Frontend Developer");

  const incomingInvites = state.invites.filter(
    (i) =>
      i.email.toLowerCase() === state.viewer.email.toLowerCase() &&
      i.status === "pending",
  );
  const outgoingInvites = state.invites.filter(
    (i) => i.email.toLowerCase() !== state.viewer.email.toLowerCase(),
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Teams & Collaborations"
        description="Form project squads, manage invitations, and organize contributor roles."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Teams" }]}
      />

      {incomingInvites.length ? (
        <Card className="border-accent-brand/30 bg-accent-brand/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Pending Invitations for You</CardTitle>
            <CardDescription>Accept or decline team requests from campus builders.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {incomingInvites.map((inv) => (
              <div
                key={inv.id}
                className="bg-card flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-semibold">{inv.teamName}</p>
                  <p className="text-muted-foreground text-xs">
                    Invited by {inv.invitedByName} · Role: {inv.roleLabel || "Collaborator"}
                    {inv.projectTitle ? ` · Project: ${inv.projectTitle}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      actions.respondInvite(inv.id, "accept");
                      toast.success(`Joined ${inv.teamName}!`);
                    }}
                  >
                    <Check className="size-3.5" aria-hidden /> Accept
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      actions.respondInvite(inv.id, "decline");
                      toast.success("Invitation declined.");
                    }}
                  >
                    <X className="size-3.5" aria-hidden /> Decline
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Your Active Teams ({state.teams.length})</CardTitle>
              <CardDescription>Squads you lead or contribute to on Build-X.</CardDescription>
            </CardHeader>
            <CardContent>
              {state.teams.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No teams yet"
                  description="Create your first team on the right to start collaborating."
                />
              ) : (
                <div className="grid gap-4">
                  {state.teams.map((team) => (
                    <div key={team.id} className="rounded-xl border p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold">{team.name}</h3>
                            {team.departmentCode ? (
                              <Badge variant="secondary">{team.departmentCode}</Badge>
                            ) : null}
                            <Badge variant="outline" className="capitalize">
                              {team.myRole}
                            </Badge>
                          </div>
                          {team.description ? (
                            <p className="text-muted-foreground mt-1 text-xs">{team.description}</p>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {team.members.map((m) => (
                          <Link
                            key={m.id}
                            href={m.id === state.viewer.id ? "/profile" : `/profile/${m.id}`}
                            className="bg-muted text-foreground hover:text-accent-brand rounded-lg px-2.5 py-1 text-xs font-medium hover:underline"
                          >
                            {formatStudentTag(m.name, m.rollNumber)} · {m.roleLabel}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sent Team Invitations ({outgoingInvites.length})</CardTitle>
              <CardDescription>Track pending or accepted collaborator invites.</CardDescription>
            </CardHeader>
            <CardContent>
              {outgoingInvites.length === 0 ? (
                <p className="text-muted-foreground text-sm">No outgoing invites right now.</p>
              ) : (
                <ul className="grid gap-2.5">
                  {outgoingInvites.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {inv.inviteeName || inv.email}{" "}
                          <span className="text-muted-foreground text-xs font-normal">
                            ({inv.email})
                          </span>
                        </p>
                        <p className="text-muted-foreground text-xs">
                          Team: {inv.teamName} · Role: {inv.roleLabel} · Expires{" "}
                          {formatDate(inv.expiresAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={inv.status} />
                        {inv.status === "pending" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              actions.revokeInvite(inv.id);
                              toast.success("Invite revoked.");
                            }}
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Create a New Team</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (teamName.trim().length < 2) {
                    toast.error("Enter a team name.");
                    return;
                  }
                  actions.createTeam({
                    name: teamName,
                    departmentCode: teamDept,
                    description: teamDesc,
                  });
                  toast.success(`Team "${teamName.trim()}" created.`);
                  setTeamName("");
                  setTeamDesc("");
                }}
              >
                <FormField label="Team Name" htmlFor="t-name" required>
                  <Input
                    id="t-name"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Neural Campus Squad"
                    required
                  />
                </FormField>
                <FormField label="Department" htmlFor="t-dept">
                  <select
                    id="t-dept"
                    className={selectClass}
                    value={teamDept}
                    onChange={(e) => setTeamDept(e.target.value)}
                  >
                    {taxonomy.departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Description" htmlFor="t-desc">
                  <Textarea
                    id="t-desc"
                    rows={2}
                    value={teamDesc}
                    onChange={(e) => setTeamDesc(e.target.value)}
                    placeholder="What is this team building?"
                  />
                </FormField>
                <Button type="submit" size="sm">
                  <Plus className="size-4" aria-hidden /> Create Team
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Invite a Teammate</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!invEmail.trim() || !invTeamId) {
                    toast.error("Select a team and enter an email.");
                    return;
                  }
                  actions.sendTeamInvite({
                    teamId: invTeamId,
                    email: invEmail.trim(),
                    inviteeName: invName.trim(),
                    roleLabel: invRole.trim(),
                  });
                  toast.success(`Invitation sent to ${invEmail.trim()}.`);
                  setInvName("");
                  setInvEmail("");
                }}
              >
                <FormField label="Team" htmlFor="inv-team">
                  <select
                    id="inv-team"
                    className={selectClass}
                    value={invTeamId}
                    onChange={(e) => setInvTeamId(e.target.value)}
                  >
                    {state.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Student Name" htmlFor="inv-name">
                  <Input
                    id="inv-name"
                    value={invName}
                    onChange={(e) => setInvName(e.target.value)}
                    placeholder="e.g. P. Harsha"
                  />
                </FormField>
                <FormField label="Campus Email" htmlFor="inv-email" required>
                  <Input
                    id="inv-email"
                    type="email"
                    value={invEmail}
                    onChange={(e) => setInvEmail(e.target.value)}
                    placeholder="student@svce.ac.in"
                    required
                  />
                </FormField>
                <FormField label="Role" htmlFor="inv-role">
                  <Input
                    id="inv-role"
                    value={invRole}
                    onChange={(e) => setInvRole(e.target.value)}
                    placeholder="Frontend / ML / Hardware"
                  />
                </FormField>
                <Button type="submit" variant="outline" size="sm">
                  <Mail className="size-4" aria-hidden /> Send Invite
                </Button>
              </form>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

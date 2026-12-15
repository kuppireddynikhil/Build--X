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
import { formatDate, formatStudentTag, isValidEmailLookupPrefix } from "@/lib/utils";
import { Check, Loader2, Lock, Mail, Plus, Search, Users, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type ProfileLookupMatch = {
  id: string;
  fullName: string;
  rollNumber: string;
  username: string;
  email: string;
  departmentCode: string | null;
  avatarUrl: string | null;
};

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
  const [invRole, setInvRole] = useState("Collaborator");
  const [selectedInvitee, setSelectedInvitee] = useState<ProfileLookupMatch | null>(null);
  const [lookupResults, setLookupResults] = useState<ProfileLookupMatch[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const effectiveTeamId = invTeamId || state.teams[0]?.id || "";
  const activeTeam = state.teams.find((t) => t.id === effectiveTeamId) ?? null;

  const cleanInvEmail = invEmail.trim().toLowerCase();
  const canQueryInviteEmail =
    !selectedInvitee && isValidEmailLookupPrefix(cleanInvEmail);

  useEffect(() => {
    if (!canQueryInviteEmail) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLookupLoading(true);
      setLookupError(null);
      try {
        const res = await fetch(
          `/api/profiles/lookup?email=${encodeURIComponent(cleanInvEmail)}`,
          {
            signal: controller.signal,
            cache: "no-store",
          },
        );
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; error?: string; members?: ProfileLookupMatch[] }
          | null;

        if (!controller.signal.aborted) {
          if (!res.ok || !data?.ok) {
            setLookupResults([]);
            setLookupError(data?.error ?? `Lookup failed (HTTP ${res.status}).`);
          } else {
            const members = Array.isArray(data.members) ? data.members : [];
            setLookupResults(members);
            setLookupError(null);

            // Auto-select when the full exact registered email is entered
            if (
              members.length === 1 &&
              members[0].email.toLowerCase() === cleanInvEmail
            ) {
              setSelectedInvitee(members[0]);
              setInvEmail(members[0].email);
              setInvName(members[0].fullName);
              setLookupResults([]);
            }
          }
          setLookupAttempted(true);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLookupResults([]);
          setLookupError("Network error while searching student email.");
          setLookupAttempted(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLookupLoading(false);
        }
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [canQueryInviteEmail, cleanInvEmail]);

  const handleSelectInvitee = (match: ProfileLookupMatch) => {
    setSelectedInvitee(match);
    setInvEmail(match.email);
    setInvName(match.fullName);
    setLookupResults([]);
    setLookupAttempted(false);
    setLookupError(null);
  };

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
                  if (!effectiveTeamId) {
                    toast.error("Create or select a team first.");
                    return;
                  }
                  if (!selectedInvitee) {
                    toast.error("Search by email and select a registered student.");
                    return;
                  }
                  if (activeTeam?.members.some((m) => m.id === selectedInvitee.id)) {
                    toast.info(`${selectedInvitee.fullName} is already a member of ${activeTeam.name}.`);
                    return;
                  }
                  actions.sendTeamInvite({
                    teamId: effectiveTeamId,
                    email: selectedInvitee.email,
                    inviteeName: selectedInvitee.fullName,
                    roleLabel: invRole.trim() || "Collaborator",
                  });
                  toast.success(
                    `Invitation sent to ${selectedInvitee.fullName} (${selectedInvitee.email}).`,
                  );
                  setSelectedInvitee(null);
                  setInvName("");
                  setInvEmail("");
                  setLookupResults([]);
                  setLookupAttempted(false);
                  setLookupError(null);
                }}
              >
                <FormField label="Team Name" htmlFor="inv-team" required>
                  <select
                    id="inv-team"
                    className={selectClass}
                    value={effectiveTeamId}
                    onChange={(e) => setInvTeamId(e.target.value)}
                    required
                  >
                    {state.teams.length === 0 ? (
                      <option value="">No active teams available</option>
                    ) : (
                      state.teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))
                    )}
                  </select>
                </FormField>

                <FormField label="Inviting Member Email" htmlFor="inv-email" required>
                  <div className="relative">
                    <div className="relative">
                      <Search
                        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                        aria-hidden
                      />
                      <Input
                        id="inv-email"
                        type="search"
                        inputMode="email"
                        value={invEmail}
                        onChange={(e) => {
                          setInvEmail(e.target.value);
                          setSelectedInvitee(null);
                          setInvName("");
                          setLookupAttempted(false);
                          setLookupError(null);
                        }}
                        placeholder="e.g. 2024csm, 2024csm.r1, or full @svce.edu.in email"
                        className="pr-9 pl-9"
                        autoComplete="off"
                        required
                      />
                      {lookupLoading ? (
                        <Loader2
                          className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin"
                          aria-hidden
                        />
                      ) : null}
                    </div>

                    {!selectedInvitee && cleanInvEmail.length > 0 && !canQueryInviteEmail ? (
                      <p className="text-muted-foreground mt-1.5 text-xs">
                        Specify the branch after the year (e.g.{" "}
                        <span className="font-mono">2024csm</span>) or include{" "}
                        <span className="font-mono">@</span> to find registered students.
                      </p>
                    ) : null}

                    {canQueryInviteEmail &&
                    (lookupResults.length > 0 || lookupAttempted || lookupError) ? (
                      <div
                        role="listbox"
                        aria-label="Matching students by email"
                        className="bg-popover border-border mt-1.5 max-h-60 overflow-y-auto rounded-xl border shadow-md"
                      >
                        {lookupError ? (
                          <p className="text-destructive px-3 py-2 text-xs font-medium">
                            {lookupError}
                          </p>
                        ) : lookupResults.length === 0 ? (
                          <p className="text-muted-foreground px-3 py-2 text-xs">
                            No registered Build-X student found matching &ldquo;{cleanInvEmail}&rdquo;.
                          </p>
                        ) : (
                          <>
                            <div className="bg-muted/60 text-muted-foreground sticky top-0 z-10 border-b px-3 py-1.5 text-[11px] font-medium backdrop-blur-xs">
                              {lookupResults.length} matching student
                              {lookupResults.length === 1 ? "" : "s"} — select to fill name
                            </div>
                            {lookupResults.map((match) => {
                              const inTeam = Boolean(
                                activeTeam?.members.some((m) => m.id === match.id),
                              );
                              return (
                                <button
                                  key={match.id}
                                  type="button"
                                  role="option"
                                  aria-selected={false}
                                  disabled={inTeam}
                                  onClick={() => handleSelectInvitee(match)}
                                  className="hover:bg-accent disabled:bg-muted/40 flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left transition last:border-b-0 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold">{match.fullName}</p>
                                    <p className="text-muted-foreground truncate text-xs">
                                      {match.email}
                                      {match.rollNumber ? ` · ${match.rollNumber}` : ""}
                                    </p>
                                  </div>
                                  <span className="text-accent-brand shrink-0 text-xs font-semibold">
                                    {inTeam ? "In team" : "Select"}
                                  </span>
                                </button>
                              );
                            })}
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                </FormField>

                <FormField
                  label="Student Name"
                  htmlFor="inv-name"
                  hint="Automatically filled from the student's Build-X profile."
                >
                  <div className="relative">
                    <Input
                      id="inv-name"
                      value={invName}
                      readOnly
                      placeholder="Select a student email above"
                      className="bg-muted/40 pr-9"
                    />
                    <Lock
                      className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2"
                      aria-hidden
                    />
                  </div>
                </FormField>

                <FormField label="Role" htmlFor="inv-role">
                  <Input
                    id="inv-role"
                    value={invRole}
                    onChange={(e) => setInvRole(e.target.value)}
                    placeholder="Frontend / ML / Hardware"
                  />
                </FormField>
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={!effectiveTeamId || !selectedInvitee}
                >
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

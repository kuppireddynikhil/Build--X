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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import { formatDate, isValidEmailLookupPrefix } from "@/lib/utils";
import { Check, ChevronDown, Loader2, Lock, Mail, Pencil, Phone, Search, Trash2, Users, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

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
  "h-9 w-full min-w-0 max-w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

export default function TeamsPage() {
  const { state, actions } = useStudentStore();

  const [expandedTeamIds, setExpandedTeamIds] = useState<Record<string, boolean>>({});
  const [removeTarget, setRemoveTarget] = useState<{
    teamId: string;
    teamName: string;
    memberId: string;
    memberName: string;
  } | null>(null);
  const [removingMember, setRemovingMember] = useState(false);

  const [editRoleTarget, setEditRoleTarget] = useState<{
    teamId: string;
    teamName: string;
    memberId: string;
    memberName: string;
    roleLabel: string;
  } | null>(null);
  const [savingRole, setSavingRole] = useState(false);

  const [invTeamId, setInvTeamId] = useState(state.teams[0]?.id ?? "");
  const [invName, setInvName] = useState("");
  const [invEmail, setInvEmail] = useState("");
  const [invRole, setInvRole] = useState("Collaborator");
  const [selectedInvitee, setSelectedInvitee] = useState<ProfileLookupMatch | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [lookupResults, setLookupResults] = useState<ProfileLookupMatch[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const effectiveTeamId = invTeamId || state.teams[0]?.id || "";
  const activeTeam = state.teams.find((t) => t.id === effectiveTeamId) ?? null;

  const cleanInvEmail = invEmail.trim().toLowerCase();
  const canQueryInviteEmail =
    !selectedInvitee && isValidEmailLookupPrefix(cleanInvEmail);

  const getTeamInviteBlockReason = useCallback(
    (
      match: { id: string; email: string },
      teamId: string = effectiveTeamId,
    ): "in_team" | "already_invited" | null => {
      const targetTeam = state.teams.find((t) => t.id === teamId) ?? null;
      const emailLower = match.email.toLowerCase();
      if (
        targetTeam?.members.some(
          (m) => m.id === match.id || (m.email ?? "").toLowerCase() === emailLower,
        )
      ) {
        return "in_team";
      }
      if (
        state.invites.some(
          (inv) => inv.teamId === teamId && inv.email.toLowerCase() === emailLower,
        )
      ) {
        return "already_invited";
      }
      return null;
    },
    [effectiveTeamId, state.invites, state.teams],
  );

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

            // Auto-select exact email only when eligible to be invited to this team
            if (
              members.length === 1 &&
              members[0].email.toLowerCase() === cleanInvEmail &&
              !getTeamInviteBlockReason(members[0])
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
  }, [canQueryInviteEmail, cleanInvEmail, getTeamInviteBlockReason]);

  const handleSelectInvitee = (match: ProfileLookupMatch) => {
    if (getTeamInviteBlockReason(match)) {
      return;
    }
    setSelectedInvitee(match);
    setInvEmail(match.email);
    setInvName(match.fullName);
    setLookupResults([]);
    setLookupAttempted(false);
    setLookupError(null);
  };

  const incomingInvites = state.invites.filter(
    (i) =>
      i.status === "pending" &&
      (i.direction === "received" ||
        (i.direction !== "sent" && i.email.toLowerCase() === state.viewer.email.toLowerCase())),
  );
  const sentOrReceivedInvites = state.invites.filter(
    (i) =>
      i.direction === "sent" ||
      i.direction === "received" ||
      i.email.toLowerCase() !== state.viewer.email.toLowerCase(),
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
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{inv.teamName}</p>
                    {inv.source === "guild_collab" ? (
                      <Badge variant="outline">Guild Collaboration</Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {inv.source === "guild_collab" ? "Request from " : "Invited by "}
                    {inv.senderUserId ? (
                      <Link
                        href={
                          inv.senderUserId === state.viewer.id
                            ? "/profile"
                            : `/profile/${inv.senderUserId}`
                        }
                        className="text-foreground hover:text-accent-brand font-medium hover:underline"
                      >
                        {inv.invitedByName}
                        {inv.source === "guild_collab" && inv.applicantRollNumber
                          ? ` (${inv.applicantRollNumber})`
                          : ""}
                      </Link>
                    ) : (
                      <span>
                        {inv.invitedByName}
                        {inv.source === "guild_collab" && inv.applicantRollNumber
                          ? ` (${inv.applicantRollNumber})`
                          : ""}
                      </span>
                    )}{" "}
                    · Role: {inv.roleLabel || "Collaborator"}
                    {inv.projectTitle ? ` · Project: ${inv.projectTitle}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={async () => {
                      if (inv.source === "guild_collab") {
                        const res = await actions.respondGuildInvite(inv.id, "accept");
                        if (!res.ok) {
                          toast.error(res.error ?? "Unable to accept request.");
                          return;
                        }
                        toast.success(`Added ${inv.invitedByName} to ${inv.teamName}!`);
                        return;
                      }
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
                    onClick={async () => {
                      if (inv.source === "guild_collab") {
                        const res = await actions.respondGuildInvite(inv.id, "decline");
                        if (!res.ok) {
                          toast.error(res.error ?? "Unable to decline request.");
                          return;
                        }
                        toast.success("Guild collaboration request declined.");
                        return;
                      }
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

      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Your Active Teams ({state.teams.length})</CardTitle>
              <CardDescription>
                Teams from your Guild project submissions and accepted team invitations.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {state.teams.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No teams yet"
                  description="Upload a project in Guilds with your team name, or accept a team invitation to get started."
                />
              ) : (
                <div className="grid gap-4">
                  {state.teams.map((team) => {
                    const sortedMembers = [...team.members].sort((a, b) =>
                      a.role === "lead" && b.role !== "lead"
                        ? -1
                        : a.role !== "lead" && b.role === "lead"
                          ? 1
                          : 0,
                    );
                    const leadMember = sortedMembers.find((m) => m.role === "lead");
                    const teamContact = team.contactNumber ?? leadMember?.phone ?? null;
                    const isDropdownOpen = Boolean(expandedTeamIds[team.id]);

                    return (
                      <div key={team.id} className="min-w-0 rounded-xl border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold">{team.name}</h3>
                              <Badge variant="secondary">
                                {team.members.length}{" "}
                                {team.members.length === 1 ? "member" : "members"}
                              </Badge>
                              {teamContact ? (
                                <span className="text-muted-foreground inline-flex items-center gap-1 text-xs font-medium">
                                  <Phone className="size-3" />
                                  {teamContact}
                                </span>
                              ) : null}
                              {team.departmentCode ? (
                                <Badge variant="secondary">{team.departmentCode}</Badge>
                              ) : null}
                              <Badge variant="outline" className="capitalize">
                                {team.myRole}
                              </Badge>
                            </div>
                            {team.description ? (
                              <p className="text-muted-foreground mt-1 text-xs">
                                {team.description}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="mt-3 border-t pt-3">
                          <button
                            type="button"
                            aria-expanded={isDropdownOpen}
                            onClick={() =>
                              setExpandedTeamIds((prev) => ({
                                ...prev,
                                [team.id]: !prev[team.id],
                              }))
                            }
                            className="bg-muted/50 hover:bg-muted text-foreground flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="size-3.5" aria-hidden />
                              Team Members &amp; Contact Numbers ({sortedMembers.length})
                            </span>
                            <ChevronDown
                              className={`size-4 transition-transform ${
                                isDropdownOpen ? "rotate-180" : ""
                              }`}
                              aria-hidden
                            />
                          </button>

                          {isDropdownOpen ? (
                            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                              {sortedMembers.map((m) => (
                                <div
                                  key={m.id}
                                  className="bg-muted/60 flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <Link
                                      href={
                                        m.id === state.viewer.id ? "/profile" : `/profile/${m.id}`
                                      }
                                      className="text-foreground hover:text-accent-brand block truncate font-medium hover:underline"
                                    >
                                      {m.name}
                                      {m.email ? ` (${m.email})` : ""}
                                    </Link>
                                    <p className="text-muted-foreground mt-0.5">
                                      {m.role === "lead"
                                        ? `Team Lead (${m.roleLabel})`
                                        : m.roleLabel}
                                    </p>
                                    <p className="text-muted-foreground mt-0.5 inline-flex items-center gap-1 font-medium">
                                      <Phone className="size-3" aria-hidden />
                                      {m.phone || "No contact number"}
                                    </p>
                                  </div>

                                  {team.myRole === "lead" ? (
                                    <div className="flex shrink-0 items-center gap-1">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="size-7"
                                        aria-label={`Edit role for ${m.name}`}
                                        title="Edit role"
                                        onClick={() =>
                                          setEditRoleTarget({
                                            teamId: team.id,
                                            teamName: team.name,
                                            memberId: m.id,
                                            memberName: m.name,
                                            roleLabel: m.roleLabel,
                                          })
                                        }
                                      >
                                        <Pencil className="size-3.5" aria-hidden />
                                      </Button>
                                      {m.role !== "lead" && m.id !== state.viewer.id ? (
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          className="text-destructive hover:text-destructive size-7"
                                          aria-label={`Remove ${m.name} from ${team.name}`}
                                          title="Remove member"
                                          onClick={() =>
                                            setRemoveTarget({
                                              teamId: team.id,
                                              teamName: team.name,
                                              memberId: m.id,
                                              memberName: m.name,
                                            })
                                          }
                                        >
                                          <Trash2 className="size-3.5" aria-hidden />
                                        </Button>
                                      ) : null}
                                    </div>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Sent or Received Team Invitations ({sentOrReceivedInvites.length})
              </CardTitle>
              <CardDescription>
                Track outgoing team &amp; Guild collaboration invites and incoming requests.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sentOrReceivedInvites.length === 0 ? (
                <p className="text-muted-foreground text-sm">No sent or received invitations right now.</p>
              ) : (
                <ul className="grid gap-2.5">
                  {sentOrReceivedInvites.map((inv) => {
                    const isReceived =
                      inv.direction === "received" ||
                      (inv.direction !== "sent" &&
                        inv.email.toLowerCase() === state.viewer.email.toLowerCase());
                    const peerProfileId = isReceived ? inv.senderUserId : inv.recipientUserId;
                    const displayUserName = isReceived
                      ? inv.source === "guild_collab"
                        ? `${inv.invitedByName}${inv.applicantRollNumber ? ` (${inv.applicantRollNumber})` : ""}`
                        : `From ${inv.invitedByName}`
                      : inv.inviteeName || inv.email;
                    const peerProfileHref = peerProfileId
                      ? peerProfileId === state.viewer.id
                        ? "/profile"
                        : `/profile/${peerProfileId}`
                      : null;

                    return (
                      <li
                        key={inv.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={isReceived ? "secondary" : "outline"}>
                              {isReceived ? "Received" : "Sent"}
                            </Badge>
                            {inv.source === "guild_collab" ? (
                              <Badge variant="outline">Guild Request</Badge>
                            ) : null}
                            <p className="truncate text-sm font-medium">
                              {peerProfileHref ? (
                                <Link
                                  href={peerProfileHref}
                                  className="hover:text-accent-brand hover:underline"
                                >
                                  {displayUserName}
                                </Link>
                              ) : (
                                displayUserName
                              )}{" "}
                              {inv.email ? (
                                <span className="text-muted-foreground text-xs font-normal">
                                  ({inv.email})
                                </span>
                              ) : null}
                            </p>
                          </div>
                          <p className="text-muted-foreground mt-0.5 text-xs">
                            Team: {inv.teamName} · Role: {inv.roleLabel}
                            {inv.projectTitle ? ` · Project: ${inv.projectTitle}` : ""} ·{" "}
                            {inv.source === "guild_collab"
                              ? `Sent ${formatDate(inv.createdAt ?? inv.expiresAt)}`
                              : `Expires ${formatDate(inv.expiresAt)}`}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusBadge status={inv.status} />
                          {inv.status === "pending" && !isReceived ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={async () => {
                                if (inv.source === "guild_collab") {
                                  const res = await actions.revokeGuildInvite(inv.id);
                                  if (!res.ok) {
                                    toast.error(res.error ?? "Unable to withdraw invitation.");
                                    return;
                                  }
                                  toast.success("Guild collaboration invite withdrawn.");
                                  return;
                                }
                                actions.revokeInvite(inv.id);
                                toast.success("Invite revoked.");
                              }}
                            >
                              Revoke
                            </Button>
                          ) : null}
                          {inv.status === "pending" && isReceived ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                onClick={async () => {
                                  if (inv.source === "guild_collab") {
                                    const res = await actions.respondGuildInvite(inv.id, "accept");
                                    if (!res.ok) {
                                      toast.error(res.error ?? "Unable to accept request.");
                                      return;
                                    }
                                    toast.success(`Added ${inv.invitedByName} to ${inv.teamName}!`);
                                    return;
                                  }
                                  actions.respondInvite(inv.id, "accept");
                                  toast.success(`Joined ${inv.teamName}!`);
                                }}
                              >
                                Accept
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  if (inv.source === "guild_collab") {
                                    const res = await actions.respondGuildInvite(inv.id, "decline");
                                    if (!res.ok) {
                                      toast.error(res.error ?? "Unable to decline request.");
                                      return;
                                    }
                                    toast.success("Guild request declined.");
                                    return;
                                  }
                                  actions.respondInvite(inv.id, "decline");
                                  toast.success("Invitation declined.");
                                }}
                              >
                                Decline
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="grid min-w-0 content-start gap-6">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="text-base">Invite a Teammate</CardTitle>
              <CardDescription>
                Invite registered students to your teams. A teammate can be invited across multiple teams.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="grid w-full min-w-0 gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!effectiveTeamId) {
                    toast.error("Upload a project in Guilds first to create a team.");
                    return;
                  }
                  if (!selectedInvitee) {
                    toast.error("Search by email and select a registered student.");
                    return;
                  }
                  const targetEmailLower = selectedInvitee.email.toLowerCase();
                  if (
                    activeTeam?.members.some(
                      (m) =>
                        m.id === selectedInvitee.id ||
                        (m.email ?? "").toLowerCase() === targetEmailLower,
                    )
                  ) {
                    toast.error(
                      `Cannot send invitation — ${selectedInvitee.fullName} is already a member of ${activeTeam.name}.`,
                    );
                    return;
                  }
                  const alreadyInvitedForTeam = state.invites.some(
                    (inv) =>
                      inv.teamId === effectiveTeamId &&
                      inv.email.toLowerCase() === targetEmailLower,
                  );
                  if (alreadyInvitedForTeam) {
                    toast.error(
                      `Cannot send invitation — an invitation has already been sent to ${selectedInvitee.fullName} for ${activeTeam?.name ?? "this team"}.`,
                    );
                    return;
                  }

                  setSendingInvite(true);
                  try {
                    const result = await actions.sendTeamInvite({
                      teamId: effectiveTeamId,
                      email: selectedInvitee.email,
                      inviteeName: selectedInvitee.fullName,
                      roleLabel: invRole.trim() || "Collaborator",
                    });
                    if (!result.ok) {
                      toast.error(result.error ?? "Unable to send team invitation.");
                      return;
                    }
                    toast.success(
                      `Invitation sent to ${selectedInvitee.fullName} (${selectedInvitee.email}).`,
                    );
                    setSelectedInvitee(null);
                    setInvName("");
                    setInvEmail("");
                    setLookupResults([]);
                    setLookupAttempted(false);
                    setLookupError(null);
                  } finally {
                    setSendingInvite(false);
                  }
                }}
              >
                <FormField label="Team Name" htmlFor="inv-team" required>
                  <select
                    id="inv-team"
                    className={selectClass}
                    value={effectiveTeamId}
                    onChange={(e) => {
                      const nextTeamId = e.target.value;
                      setInvTeamId(nextTeamId);
                      if (selectedInvitee && getTeamInviteBlockReason(selectedInvitee, nextTeamId)) {
                        setSelectedInvitee(null);
                        setInvName("");
                      }
                    }}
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
                  <div className="relative w-full min-w-0">
                    <div className="relative w-full min-w-0">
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
                        className="bg-popover border-border mt-1.5 max-h-60 w-full max-w-full overflow-x-hidden overflow-y-auto rounded-xl border shadow-md"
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
                              const blockReason = getTeamInviteBlockReason(match);
                              const isBlocked = blockReason !== null;
                              return (
                                <button
                                  key={match.id}
                                  type="button"
                                  role="option"
                                  aria-selected={false}
                                  aria-disabled={isBlocked}
                                  disabled={isBlocked}
                                  onClick={() => handleSelectInvitee(match)}
                                  className="hover:bg-accent disabled:bg-muted/40 flex w-full min-w-0 items-center justify-between gap-2 border-b px-3 py-2 text-left transition last:border-b-0 disabled:cursor-not-allowed disabled:opacity-65"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold">{match.fullName}</p>
                                    <p className="text-muted-foreground truncate text-xs">
                                      {match.email}
                                      {match.rollNumber ? ` · ${match.rollNumber}` : ""}
                                    </p>
                                  </div>
                                  <span
                                    className={`shrink-0 text-xs font-semibold ${
                                      isBlocked
                                        ? "text-amber-600 dark:text-amber-400"
                                        : "text-accent-brand"
                                    }`}
                                  >
                                    {blockReason === "in_team"
                                      ? "In this team"
                                      : blockReason === "already_invited"
                                        ? "Already invited"
                                        : "Select"}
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
                  <div className="relative w-full min-w-0">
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
                {selectedInvitee &&
                Boolean(getTeamInviteBlockReason(selectedInvitee)) ? (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    An invitation has already been sent to {selectedInvitee.fullName} for{" "}
                    {activeTeam?.name ?? "this team"}. You can still invite them to your other teams.
                  </p>
                ) : null}
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={!effectiveTeamId || !selectedInvitee || sendingInvite}
                >
                  {sendingInvite ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Mail className="size-4" aria-hidden />
                  )}
                  {sendingInvite ? "Sending..." : "Send Invite"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Confirmation dialog to remove a member from a specific team */}
      <Dialog open={Boolean(removeTarget)} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Team Member</DialogTitle>
            <DialogDescription>
              Do you want to remove{" "}
              <span className="text-foreground font-semibold">{removeTarget?.memberName}</span> from{" "}
              <span className="text-foreground font-semibold">{removeTarget?.teamName}</span>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={removingMember}
              onClick={() => setRemoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={removingMember}
              onClick={async () => {
                if (!removeTarget) return;
                setRemovingMember(true);
                try {
                  const res = await actions.removeTeamMember({
                    teamId: removeTarget.teamId,
                    memberId: removeTarget.memberId,
                  });
                  if (!res.ok) {
                    toast.error(res.error ?? "Unable to remove team member.");
                    return;
                  }
                  toast.success(
                    `${removeTarget.memberName} was removed from ${removeTarget.teamName}.`,
                  );
                  setRemoveTarget(null);
                } finally {
                  setRemovingMember(false);
                }
              }}
            >
              {removingMember ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Removing...
                </>
              ) : (
                "Remove Member"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog to modify a team member's role */}
      <Dialog
        open={Boolean(editRoleTarget)}
        onOpenChange={(open) => !open && setEditRoleTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Member Role</DialogTitle>
            <DialogDescription>
              Update{" "}
              <span className="text-foreground font-semibold">{editRoleTarget?.memberName}</span>
              &apos;s role in{" "}
              <span className="text-foreground font-semibold">{editRoleTarget?.teamName}</span>.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editRoleTarget) return;
              const trimmedRole = editRoleTarget.roleLabel.trim();
              if (trimmedRole.length < 2) {
                toast.error("Role title must be at least 2 characters.");
                return;
              }
              setSavingRole(true);
              try {
                const res = await actions.updateTeamMemberRole({
                  teamId: editRoleTarget.teamId,
                  memberId: editRoleTarget.memberId,
                  roleLabel: trimmedRole,
                });
                if (!res.ok) {
                  toast.error(res.error ?? "Unable to update member role.");
                  return;
                }
                toast.success(`Updated role for ${editRoleTarget.memberName}.`);
                setEditRoleTarget(null);
              } finally {
                setSavingRole(false);
              }
            }}
          >
            <FormField label="Member Role Title" htmlFor="edit-member-role" required>
              <Input
                id="edit-member-role"
                value={editRoleTarget?.roleLabel ?? ""}
                onChange={(e) =>
                  setEditRoleTarget((prev) =>
                    prev ? { ...prev, roleLabel: e.target.value } : prev,
                  )
                }
                placeholder="e.g. AI Lead, Backend Developer, Hardware Engineer"
                required
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingRole}
                onClick={() => setEditRoleTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingRole}>
                {savingRole ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden /> Saving...
                  </>
                ) : (
                  "Save Role"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

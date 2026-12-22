"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { doesProjectMatchDomain } from "@/components/guilds/guilds-directory";
import { PortalProjectCard } from "@/components/projects/portal-project-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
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
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { validatePhoneNumber } from "@/lib/auth-config";
import { useStudentStore } from "@/lib/student-store";
import type { GuildInvitedMemberInput, GuildPostItem } from "@/lib/types";
import {
  formatDate,
  formatStudentTag,
  initials,
  isValidEmailLookupPrefix,
  isVerifiedProjectStatus,
} from "@/lib/utils";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  FilePlus2,
  FolderKanban,
  Loader2,
  Lock,
  Mail,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const MAX_GUILD_INVITE_MEMBERS = 4;

const selectClass =
  "h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-2xs focus-visible:outline-2 focus-visible:outline-ring";

function formatCooldownRemaining(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

type SentMailPreview = {
  projectTitle: string;
  ownerName: string;
  ownerEmail: string;
  subject: string;
  body: string;
  gmailUrl: string | null;
  mailtoUrl: string | null;
  emailDelivered: boolean;
  alreadySent: boolean;
};

type ProfileLookupMatch = {
  id: string;
  fullName: string;
  rollNumber: string;
  username: string;
  email: string;
  departmentCode: string | null;
  avatarUrl: string | null;
};

export default function GuildDomainPage() {
  const params = useParams<{ domain: string }>();
  const domainSlug = decodeURIComponent(params.domain ?? "");
  const { state, taxonomy, actions } = useStudentStore();

  const domain = taxonomy.guildDomains.find((d) => d.slug === domainSlug) ?? null;

  // Upload Guidance Project modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedDomainSlug, setSelectedDomainSlug] = useState(domain?.slug || "web-cloud");
  const [projectTitle, setProjectTitle] = useState("");
  const [teamName, setTeamName] = useState("");
  const [departmentCode, setDepartmentCode] = useState(state.viewer.departmentCode || "CSE");
  const [problemStatement, setProblemStatement] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Multi-member search picker inside Upload modal (up to 4 members)
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [selectedInvitees, setSelectedInvitees] = useState<GuildInvitedMemberInput[]>([]);
  const [lookupResults, setLookupResults] = useState<ProfileLookupMatch[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Chatbot-style View Members popup state
  const [membersPopupOpen, setMembersPopupOpen] = useState(false);
  const [memberFilterQuery, setMemberFilterQuery] = useState("");

  // Collaboration email modal + 2-day resend lock
  const [invitingPostId, setInvitingPostId] = useState<string | null>(null);
  const [mailPreview, setMailPreview] = useState<SentMailPreview | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const contactPhone = (state.viewer.phone ?? "").trim();

  // Verified Explore Projects belonging to this domain
  const domainVerifiedProjects = useMemo(
    () =>
      state.projects
        .filter(
          (p) =>
            isVerifiedProjectStatus(p.status) &&
            doesProjectMatchDomain(p.tags, domainSlug),
        )
        .sort(
          (a, b) =>
            new Date(b.publishedAt ?? b.updatedAt).getTime() -
            new Date(a.publishedAt ?? a.updatedAt).getTime(),
        ),
    [state.projects, domainSlug],
  );

  // Admin-verified collaboration requests in this domain
  const verifiedPosts = useMemo(
    () =>
      state.guildPosts.filter(
        (post) => post.domainSlug === domainSlug && post.status === "verified",
      ),
    [state.guildPosts, domainSlug],
  );

  const myPendingOrRejected = useMemo(
    () =>
      state.guildPosts.filter(
        (post) =>
          post.domainSlug === domainSlug &&
          post.authorId === state.viewer.id &&
          post.status !== "verified",
      ),
    [state.guildPosts, domainSlug, state.viewer.id],
  );

  // Joined members list for this specific guild domain
  const domainMembers = useMemo(
    () => state.guildMembersByDomain[domainSlug] ?? [],
    [state.guildMembersByDomain, domainSlug],
  );

  const filteredDomainMembers = useMemo(() => {
    const q = memberFilterQuery.trim().toLowerCase();
    if (!q) return domainMembers;
    return domainMembers.filter((m) =>
      `${m.fullName} ${m.handle} ${m.rollNumber} ${m.departmentCode} ${m.email}`
        .toLowerCase()
        .includes(q),
    );
  }, [domainMembers, memberFilterQuery]);

  // Members who joined the selected domain in the Upload modal
  const selectedDomainJoinedMembers = useMemo(
    () =>
      (state.guildMembersByDomain[selectedDomainSlug] ?? []).filter(
        (m) => m.id !== state.viewer.id,
      ),
    [state.guildMembersByDomain, selectedDomainSlug, state.viewer.id],
  );

  const cleanMemberQuery = memberSearchQuery.trim().toLowerCase();
  const canQueryEmailApi = isValidEmailLookupPrefix(cleanMemberQuery);

  useEffect(() => {
    if (!uploadOpen || !canQueryEmailApi) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLookupLoading(true);
      try {
        const res = await fetch(
          `/api/profiles/lookup?email=${encodeURIComponent(cleanMemberQuery)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; members?: ProfileLookupMatch[] }
          | null;

        if (!controller.signal.aborted && res.ok && data?.ok && Array.isArray(data.members)) {
          setLookupResults(data.members);
        } else if (!controller.signal.aborted) {
          setLookupResults([]);
        }
      } catch {
        if (!controller.signal.aborted) setLookupResults([]);
      } finally {
        if (!controller.signal.aborted) setLookupLoading(false);
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [uploadOpen, canQueryEmailApi, cleanMemberQuery]);

  // Combined search suggestions: guild members matching query + API email matches (deduped)
  const searchCandidates = useMemo(() => {
    const q = cleanMemberQuery;
    const byId = new Map<
      string,
      {
        id: string;
        fullName: string;
        email: string;
        rollNumber: string;
        inGuild: boolean;
      }
    >();

    for (const gm of selectedDomainJoinedMembers) {
      const hay = `${gm.fullName} ${gm.email} ${gm.rollNumber} ${gm.handle}`.toLowerCase();
      if (!q || hay.includes(q)) {
        byId.set(gm.id, {
          id: gm.id,
          fullName: gm.fullName,
          email: gm.email,
          rollNumber: gm.rollNumber,
          inGuild: true,
        });
      }
    }

    if (canQueryEmailApi) {
      for (const match of lookupResults) {
        if (!byId.has(match.id)) {
          byId.set(match.id, {
            id: match.id,
            fullName: match.fullName,
            email: match.email,
            rollNumber: match.rollNumber,
            inGuild: selectedDomainJoinedMembers.some((gm) => gm.id === match.id),
          });
        }
      }
    }

    return [...byId.values()].slice(0, 12);
  }, [cleanMemberQuery, selectedDomainJoinedMembers, canQueryEmailApi, lookupResults]);

  const handleToggleCandidate = (candidate: {
    id: string;
    fullName: string;
    email: string;
    rollNumber: string;
  }) => {
    setSelectedInvitees((prev) => {
      const already = prev.some(
        (m) => m.id === candidate.id || m.email.toLowerCase() === candidate.email.toLowerCase(),
      );
      if (already) {
        return prev.filter(
          (m) => m.id !== candidate.id && m.email.toLowerCase() !== candidate.email.toLowerCase(),
        );
      }
      if (prev.length >= MAX_GUILD_INVITE_MEMBERS) {
        toast.error(`You can select a maximum of ${MAX_GUILD_INVITE_MEMBERS} members.`);
        return prev;
      }
      return [
        ...prev,
        {
          id: candidate.id,
          name: candidate.fullName,
          email: candidate.email,
          rollNumber: candidate.rollNumber,
        },
      ];
    });
  };

  const handleOpenUpload = () => {
    setSelectedDomainSlug(domain?.slug ?? taxonomy.guildDomains[0]?.slug ?? "web-cloud");
    setDepartmentCode(state.viewer.departmentCode || taxonomy.departments[0]?.code || "CSE");
    setUploadOpen(true);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (projectTitle.trim().length < 2) {
      toast.error("Please enter a project title.");
      return;
    }
    if (teamName.trim().length < 2) {
      toast.error("Please enter a team name.");
      return;
    }
    const phoneErr = validatePhoneNumber(contactPhone);
    if (phoneErr) {
      toast.error("Add a valid contact number in Edit Profile before submitting.");
      return;
    }
    if (problemStatement.trim().length < 15) {
      toast.error("Please describe the problem statement (min 15 chars).");
      return;
    }
    if (abstractText.trim().length < 15) {
      toast.error("Please describe the project abstract (min 15 chars).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await actions.createGuildPost({
        domainSlug: selectedDomainSlug,
        departmentCode,
        projectTitle: projectTitle.trim(),
        teamName: teamName.trim(),
        contactPhone: contactPhone.trim(),
        problemStatement: problemStatement.trim(),
        abstract: abstractText.trim(),
        invitedMembers: selectedInvitees,
        repoUrl: repoUrl.trim() || undefined,
      });

      if (!res.ok) {
        toast.error(res.error ?? "Failed to upload project for Admin verification.");
        return;
      }

      toast.success(
        `Submitted "${projectTitle.trim()}" for Admin Verification. Team "${teamName.trim()}" will appear on Teams once verified.`,
      );
      setProjectTitle("");
      setTeamName("");
      setProblemStatement("");
      setAbstractText("");
      setSelectedInvitees([]);
      setMemberSearchQuery("");
      setLookupResults([]);
      setRepoUrl("");
      setUploadOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendCollabInvite = async (post: GuildPostItem) => {
    if (invitingPostId) return;
    setInvitingPostId(post.id);
    try {
      const res = await actions.sendGuildCollabInvite(post.id);
      if (!res.ok) {
        toast.error(res.error ?? "Unable to send collaboration invitation.");
        return;
      }

      toast.success(
        res.alreadySent
          ? `Opened collaboration email template for "${post.projectTitle}".`
          : `Collaboration invite sent and added to Teams!`,
      );

      if (res.subject && res.body) {
        setMailPreview({
          projectTitle: post.projectTitle,
          ownerName: res.ownerName ?? post.authorName,
          ownerEmail: res.ownerEmail ?? post.authorEmail,
          subject: res.subject,
          body: res.body,
          gmailUrl: res.gmailUrl ?? null,
          mailtoUrl: res.mailtoUrl ?? null,
          emailDelivered: Boolean(res.emailDelivered),
          alreadySent: Boolean(res.alreadySent),
        });
      }
    } finally {
      setInvitingPostId(null);
    }
  };

  if (!domain) {
    return (
      <div className="grid gap-6">
        <PageHeader
          title="Guild Domain Not Found"
          description="Select a valid technical domain from Networking → Guilds."
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Networking", href: "/network?tab=guilds" },
            { label: "Unknown" },
          ]}
        />
        <Button asChild variant="outline" className="w-fit">
          <Link href="/network?tab=guilds">
            <ArrowLeft className="size-4" aria-hidden /> Back to Guilds
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`${domain.name} Guild`}
        description={domain.description}
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Networking", href: "/network?tab=guilds" },
          { label: domain.name },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/network?tab=guilds">
                <ArrowLeft className="size-4" aria-hidden /> All Domains
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setMembersPopupOpen((prev) => !prev)}
            >
              <Users className="size-4" aria-hidden /> View Members ({domainMembers.length})
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-accent-brand hover:bg-accent-brand/90 text-white"
              onClick={handleOpenUpload}
            >
              <FilePlus2 className="size-4" aria-hidden /> Upload Guidance Required Project
            </Button>
          </div>
        }
      />

      {myPendingOrRejected.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="text-sm font-semibold">
            Your Submissions Awaiting Verification ({myPendingOrRejected.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {myPendingOrRejected.map((post) => (
              <Card key={post.id} className="border-amber-500/30 bg-amber-500/5">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant={post.status === "rejected" ? "danger" : "secondary"}>
                      {post.status === "rejected" ? (
                        "Needs Updates"
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" aria-hidden /> Pending Admin Verification
                        </span>
                      )}
                    </Badge>
                    <span className="text-muted-foreground text-xs">
                      Team: {post.teamName}
                    </span>
                  </div>
                  <CardTitle className="mt-1 text-base">{post.projectTitle}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 text-xs">
                  <p className="text-muted-foreground">
                    Once verified by a Build-X administrator, this project will appear publicly in the{" "}
                    {domain.name} Guild and your team will appear on Teams.
                  </p>
                  {post.adminNote ? (
                    <p className="text-destructive font-medium">Admin Note: {post.adminNote}</p>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {/* Complete Admin-Verified Projects in this Category (matching Explore Projects) */}
      <section className="grid gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderKanban className="text-accent-brand size-4" aria-hidden />
            <h2 className="text-base font-bold">
              Verified {domain.name} Projects ({domainVerifiedProjects.length})
            </h2>
          </div>
          <Link href="/explore" className="text-primary text-xs font-medium hover:underline">
            View Explore Projects
          </Link>
        </div>

        {domainVerifiedProjects.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground py-6 text-center text-sm">
              No verified showcase projects in {domain.name} yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {domainVerifiedProjects.map((project) => (
              <PortalProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </section>

      {/* Admin-Verified Collaboration Projects (with Send Invite / Resend Invite) */}
      <section className="grid gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">
            Admin-Verified Collaboration Projects ({verifiedPosts.length})
          </h2>
        </div>

        {verifiedPosts.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={`No verified collaboration builds in ${domain.name} yet`}
            description="Upload a guidance-required project to find specialists. Once verified by an admin, it will appear here for collaborators."
            action={
              <Button type="button" onClick={handleOpenUpload}>
                <FilePlus2 className="size-4" aria-hidden /> Upload Guidance Required Project
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {verifiedPosts.map((post) => {
              const isOwn = post.authorId === state.viewer.id;
              return (
                <Card key={post.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                          Admin Verified
                        </Badge>
                        <Badge variant="secondary">{post.departmentCode}</Badge>
                      </div>
                      <span className="text-muted-foreground text-xs">
                        {formatDate(post.verifiedAt ?? post.createdAt)}
                      </span>
                    </div>
                    <CardTitle className="mt-2 text-lg">{post.projectTitle}</CardTitle>
                  </CardHeader>

                  <CardContent className="grid gap-4 text-sm">
                    {post.problemStatement ? (
                      <div className="grid gap-1 text-xs">
                        <p className="font-semibold">Problem Statement</p>
                        <p className="text-muted-foreground whitespace-pre-line leading-relaxed">
                          {post.problemStatement}
                        </p>
                      </div>
                    ) : null}

                    <div className="grid gap-1 text-xs">
                      <p className="font-semibold">Project Abstract</p>
                      <p className="text-muted-foreground whitespace-pre-line leading-relaxed">
                        {post.abstract}
                      </p>
                    </div>

                    <div className="bg-muted/50 grid gap-1.5 rounded-xl border p-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Users className="size-3.5 text-accent-brand" aria-hidden />
                        Team: {post.teamName}
                      </span>
                      <p className="text-muted-foreground">
                        Uploaded by{" "}
                        <Link
                          href={isOwn ? "/profile" : `/profile/${post.authorId}`}
                          className="text-foreground hover:text-accent-brand font-medium hover:underline"
                        >
                          {post.authorName}
                        </Link>
                      </p>
                      {post.repoUrl ? (
                        <a
                          href={post.repoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent-brand inline-flex w-fit items-center gap-1 font-medium hover:underline"
                        >
                          GitHub URL <ExternalLink className="size-3" aria-hidden />
                        </a>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                      {isOwn ? (
                        <span className="text-muted-foreground text-xs font-medium">
                          Your verified project · {post.inviteCount} collaboration{" "}
                          {post.inviteCount === 1 ? "request" : "requests"} received
                        </span>
                      ) : (
                        (() => {
                          const sentMs = post.myInviteSentAt
                            ? new Date(post.myInviteSentAt).getTime()
                            : NaN;
                          const remainingLockMs =
                            post.hasSentInvite && Number.isFinite(sentMs)
                              ? Math.max(0, TWO_DAYS_MS - (nowMs - sentMs))
                              : 0;
                          const isLockedByCooldown = post.hasSentInvite && remainingLockMs > 0;

                          return (
                            <>
                              <span className="text-muted-foreground text-xs">
                                {post.hasSentInvite
                                  ? isLockedByCooldown
                                    ? `On a recent interest · Locked (${formatCooldownRemaining(remainingLockMs)})`
                                    : "On a recent interest"
                                  : "Interested in helping this team?"}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant={post.hasSentInvite ? "outline" : "default"}
                                disabled={invitingPostId === post.id || isLockedByCooldown}
                                onClick={() => void handleSendCollabInvite(post)}
                              >
                                {invitingPostId === post.id ? (
                                  <Loader2 className="size-4 animate-spin" aria-hidden />
                                ) : isLockedByCooldown ? (
                                  <Lock className="size-4" aria-hidden />
                                ) : (
                                  <Send className="size-4" aria-hidden />
                                )}
                                {post.hasSentInvite ? "Resend Invite" : "Send Invite"}
                              </Button>
                            </>
                          );
                        })()
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Chatbot-style Joined Members Popup (vertical stacked list with hidden scrollbar) */}
      {membersPopupOpen ? (
        <section
          role="dialog"
          aria-label={`${domain.name} Members`}
          className="bg-card border-border fixed right-4 bottom-20 z-50 flex h-[min(520px,calc(100svh-6.5rem))] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl border shadow-2xl sm:right-5"
        >
          <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--hero-to)] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Users className="size-5" aria-hidden />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold">{domain.name} Members</h2>
                <p className="truncate text-[11px] text-white/80">
                  {domainMembers.length} joined {domainMembers.length === 1 ? "member" : "members"}
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Close Guild Members popup"
              onClick={() => setMembersPopupOpen(false)}
              className="inline-flex size-8 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          <div className="border-b px-3.5 py-2.5">
            <div className="relative">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                aria-hidden
              />
              <Input
                value={memberFilterQuery}
                onChange={(e) => setMemberFilterQuery(e.target.value)}
                placeholder="Search members by name or roll number..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="no-scrollbar bg-muted/20 flex-1 overflow-y-auto p-3">
            {filteredDomainMembers.length === 0 ? (
              <p className="text-muted-foreground py-8 text-center text-xs">
                {domainMembers.length === 0
                  ? `No members have joined ${domain.name} yet.`
                  : "No matching guild members found."}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {filteredDomainMembers.map((m) => {
                  const isSelf = m.id === state.viewer.id;
                  return (
                    <li
                      key={m.id}
                      className="bg-card flex items-center justify-between gap-2.5 rounded-xl border p-3 shadow-2xs"
                    >
                      <Link
                        href={isSelf ? "/profile" : `/profile/${m.id}`}
                        onClick={() => setMembersPopupOpen(false)}
                        className="group flex min-w-0 flex-1 items-center gap-2.5"
                      >
                        <Avatar className="size-9 shrink-0">
                          {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt={m.fullName} /> : null}
                          <AvatarFallback className="text-xs">{initials(m.fullName)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="group-hover:text-accent-brand truncate text-xs font-semibold group-hover:underline">
                            {m.fullName}
                          </p>
                          <p className="text-muted-foreground truncate text-[11px]">
                            {formatStudentTag(m.fullName, m.rollNumber)} · {m.departmentCode}
                          </p>
                        </div>
                      </Link>

                      {isSelf ? (
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          You
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant={m.isFollowing ? "secondary" : "outline"}
                          className="h-7 shrink-0 px-2.5 text-[11px]"
                          onClick={() => {
                            const next = actions.toggleFollowPeer(m.id);
                            toast.success(
                              next ? `Following ${m.fullName}` : `Unfollowed ${m.fullName}`,
                            );
                          }}
                        >
                          {m.isFollowing ? (
                            <>
                              <UserCheck className="size-3" aria-hidden /> Following
                            </>
                          ) : (
                            <>
                              <UserPlus className="size-3" aria-hidden /> Follow
                            </>
                          )}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {/* Upload Guidance Required Project Modal */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Upload Guidance Required Project</DialogTitle>
            <DialogDescription>
              Submit your project problem statement and select up to 4 collaborators for Admin
              Verification.
            </DialogDescription>
          </DialogHeader>

          <form className="grid gap-4" onSubmit={handleUploadSubmit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Student Name" htmlFor="guild-student">
                <Input id="guild-student" value={state.viewer.fullName} disabled />
              </FormField>
              <FormField label="Campus Email" htmlFor="guild-email">
                <Input id="guild-email" value={state.viewer.email} disabled />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Department" htmlFor="guild-dept" required>
                <select
                  id="guild-dept"
                  className={selectClass}
                  value={departmentCode}
                  onChange={(e) => setDepartmentCode(e.target.value)}
                  required
                >
                  {taxonomy.departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Project Title" htmlFor="guild-project-title" required>
                <Input
                  id="guild-project-title"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g. Campus Health Triage Web App"
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Team Name" htmlFor="guild-team-name" required>
                <Input
                  id="guild-team-name"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. MediPulse Builders"
                  required
                />
              </FormField>

              <FormField label="Contact Information" htmlFor="guild-phone" required>
                <div className="relative">
                  <Input
                    id="guild-phone"
                    type="tel"
                    value={contactPhone || "Not set in profile"}
                    readOnly
                    className="bg-muted/40 pr-9"
                  />
                  <Lock
                    className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2"
                    aria-hidden
                  />
                </div>
              </FormField>
            </div>

            {/* Guild Domain placed directly above Problem Statement */}
            <FormField label="Guild Domain" htmlFor="guild-domain" required>
              <select
                id="guild-domain"
                className={selectClass}
                value={selectedDomainSlug}
                onChange={(e) => setSelectedDomainSlug(e.target.value)}
                required
              >
                {taxonomy.guildDomains.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Problem Statement" htmlFor="guild-problem" required>
              <Textarea
                id="guild-problem"
                rows={3}
                value={problemStatement}
                onChange={(e) => setProblemStatement(e.target.value)}
                placeholder="What campus or industry problem does this project solve?"
                required
              />
            </FormField>

            <FormField label="Project Abstract" htmlFor="guild-abstract" required>
              <Textarea
                id="guild-abstract"
                rows={4}
                value={abstractText}
                onChange={(e) => setAbstractText(e.target.value)}
                placeholder="Summarize what you have built, your stack, and architecture..."
                required
              />
            </FormField>

            {/* Multi-select member picker (up to 4 members at a time) */}
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="guild-member-search" className="text-sm font-medium">
                  Select Guild Collaborators (optional)
                </label>
                <span className="text-muted-foreground text-xs">
                  {selectedInvitees.length} / {MAX_GUILD_INVITE_MEMBERS} selected
                </span>
              </div>

              <div className="relative">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden
                />
                <Input
                  id="guild-member-search"
                  type="search"
                  value={memberSearchQuery}
                  onChange={(e) => setMemberSearchQuery(e.target.value)}
                  placeholder="Search joined guild members or enter college email (e.g. 2024csm.r1)..."
                  className="pr-9 pl-9"
                  autoComplete="off"
                />
                {lookupLoading ? (
                  <Loader2
                    className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin"
                    aria-hidden
                  />
                ) : null}
              </div>

              {selectedInvitees.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedInvitees.map((member) => (
                    <Badge key={member.id} variant="secondary" className="gap-1.5 pr-1.5">
                      <span>
                        {member.name} ({member.email})
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${member.name}`}
                        onClick={() =>
                          setSelectedInvitees((prev) =>
                            prev.filter((item) => item.id !== member.id),
                          )
                        }
                        className="hover:text-foreground rounded-full"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : null}

              {searchCandidates.length > 0 ? (
                <div className="bg-popover border-border max-h-48 overflow-y-auto rounded-xl border shadow-xs">
                  {searchCandidates.map((cand) => {
                    const isPicked = selectedInvitees.some(
                      (m) =>
                        m.id === cand.id ||
                        m.email.toLowerCase() === cand.email.toLowerCase(),
                    );
                    const atLimit =
                      !isPicked && selectedInvitees.length >= MAX_GUILD_INVITE_MEMBERS;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        disabled={atLimit}
                        onClick={() => handleToggleCandidate(cand)}
                        className="hover:bg-accent disabled:bg-muted/40 flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left transition last:border-b-0 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">
                            {cand.fullName}
                            {cand.inGuild ? (
                              <span className="text-accent-brand ml-1.5 text-[10px] font-medium">
                                · Joined Guild
                              </span>
                            ) : null}
                          </p>
                          <p className="text-muted-foreground truncate text-[11px]">
                            {cand.email}
                            {cand.rollNumber ? ` · ${cand.rollNumber}` : ""}
                          </p>
                        </div>
                        <span className="text-accent-brand shrink-0 text-xs font-semibold">
                          {isPicked ? "Selected ✓" : atLimit ? "Max 4" : "Select"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : memberSearchQuery.trim() ? (
                <p className="text-muted-foreground text-xs">
                  No matching guild members or registered students found for &ldquo;
                  {memberSearchQuery.trim()}&rdquo;.
                </p>
              ) : null}
            </div>

            <FormField label="GitHub URL (optional)" htmlFor="guild-repo">
              <Input
                id="guild-repo"
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/..."
              />
            </FormField>

            <DialogFooter className="border-t pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setUploadOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-accent-brand hover:bg-accent-brand/90 text-white"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden /> Submitting...
                  </>
                ) : (
                  <>
                    <Send className="size-4" aria-hidden /> Submit for Admin Verification
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Predefined Collaboration Invitation Email Preview Dialog */}
      <Dialog open={Boolean(mailPreview)} onOpenChange={(open) => !open && setMailPreview(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="text-accent-brand size-5" aria-hidden />
              Collaboration Email Ready
            </DialogTitle>
            <DialogDescription>
              {mailPreview?.emailDelivered
                ? `Email delivered to ${mailPreview.ownerEmail} using the Admin Dashboard template.`
                : `Your collaboration invite was recorded in Teams & Build-X. Send this predefined mail directly to ${mailPreview?.ownerName} (${mailPreview?.ownerEmail || "project owner"}) with your name and roll number.`}
            </DialogDescription>
          </DialogHeader>

          {mailPreview ? (
            <div className="grid gap-3 text-xs">
              <div className="bg-muted/40 rounded-lg border p-3">
                <p className="text-muted-foreground">To:</p>
                <p className="font-medium">
                  {mailPreview.ownerEmail
                    ? `${mailPreview.ownerName} (${mailPreview.ownerEmail})`
                    : mailPreview.ownerName}
                </p>
                <p className="text-muted-foreground mt-2">Subject:</p>
                <p className="font-medium">{mailPreview.subject}</p>
                <p className="text-muted-foreground mt-2">Predefined Message:</p>
                <pre className="mt-1 font-sans leading-relaxed whitespace-pre-wrap">
                  {mailPreview.body}
                </pre>
              </div>
            </div>
          ) : null}

          <DialogFooter className="flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setMailPreview(null)}>
              Close
            </Button>
            {mailPreview?.mailtoUrl ? (
              <Button asChild variant="outline">
                <a href={mailPreview.mailtoUrl}>Send via Email</a>
              </Button>
            ) : null}
            {mailPreview?.gmailUrl ? (
              <Button asChild className="bg-accent-brand hover:bg-accent-brand/90 text-white">
                <a href={mailPreview.gmailUrl} target="_blank" rel="noopener noreferrer">
                  <Mail className="size-4" aria-hidden /> Send via Gmail
                </a>
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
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
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { validatePhoneNumber } from "@/lib/auth-config";
import { useStudentStore } from "@/lib/student-store";
import type { GuildPostItem } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  FilePlus2,
  Loader2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

function formatCooldownRemaining(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

const selectClass =
  "h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-2xs focus-visible:outline-2 focus-visible:outline-ring";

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

export default function GuildDomainPage() {
  const params = useParams<{ domain: string }>();
  const domainSlug = decodeURIComponent(params.domain ?? "");
  const { state, taxonomy, actions } = useStudentStore();

  const domain = taxonomy.guildDomains.find((d) => d.slug === domainSlug) ?? null;

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedDomainSlug, setSelectedDomainSlug] = useState(domain?.slug || "web-cloud");
  const [projectTitle, setProjectTitle] = useState("");
  const [teamName, setTeamName] = useState("");
  const [departmentCode, setDepartmentCode] = useState(state.viewer.departmentCode || "CSE");
  const [projectId, setProjectId] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [subject, setSubject] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [invitingPostId, setInvitingPostId] = useState<string | null>(null);
  const [joiningGuild, setJoiningGuild] = useState(false);
  const [mailPreview, setMailPreview] = useState<SentMailPreview | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const contactPhone = (state.viewer.phone ?? "").trim();
  const isJoinedGuild = domain ? state.joinedGuildSlugs.includes(domain.slug) : false;
  const guildMemberCount = domain ? (state.guildMemberCounts[domain.slug] ?? 0) : 0;

  const myProjects = useMemo(
    () =>
      state.projects.filter(
        (p) => p.ownerId === state.viewer.id || p.members.some((m) => m.id === state.viewer.id),
      ),
    [state.projects, state.viewer.id],
  );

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
    if (subject.trim().length < 5) {
      toast.error("Please enter the guidance or help required (min 5 chars).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await actions.createGuildPost({
        domainSlug: selectedDomainSlug,
        departmentCode,
        projectId: projectId || null,
        projectTitle: projectTitle.trim(),
        teamName: teamName.trim(),
        contactPhone: contactPhone.trim(),
        problemStatement: problemStatement.trim(),
        subject: subject.trim(),
        abstract: abstractText.trim(),
        repoUrl: repoUrl.trim() || undefined,
      });

      if (!res.ok) {
        toast.error(res.error ?? "Failed to upload project for Guild verification.");
        return;
      }

      toast.success(
        `Submitted "${projectTitle.trim()}" for Admin Verification. Team "${teamName.trim()}" will appear on Teams once verified.`,
      );
      setProjectTitle("");
      setTeamName("");
      setProjectId("");
      setProblemStatement("");
      setAbstractText("");
      setSubject("");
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
          description="Select a valid technical domain from the Guilds directory."
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Guilds", href: "/guilds" },
            { label: "Unknown" },
          ]}
        />
        <Button asChild variant="outline" className="w-fit">
          <Link href="/guilds">
            <ArrowLeft className="size-4" aria-hidden /> Back to All Guilds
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
          { label: "Guilds", href: "/guilds" },
          { label: domain.name },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/guilds">
                <ArrowLeft className="size-4" aria-hidden /> All Domains
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isJoinedGuild ? "secondary" : "outline"}
              disabled={joiningGuild}
              onClick={async () => {
                setJoiningGuild(true);
                try {
                  const res = await actions.toggleGuildMembership(domain.slug);
                  if (!res.ok) {
                    toast.error(res.error ?? "Unable to update Guild membership.");
                    return;
                  }
                  toast.success(
                    res.joined
                      ? `Joined ${domain.name} Guild (${guildMemberCount + 1} members).`
                      : `Left ${domain.name} Guild.`,
                  );
                } finally {
                  setJoiningGuild(false);
                }
              }}
            >
              {joiningGuild ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : isJoinedGuild ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <UserPlus className="size-4" aria-hidden />
              )}
              {isJoinedGuild ? `Joined (${guildMemberCount})` : `Join Guild (${guildMemberCount})`}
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
                  <CardDescription className="text-xs">{post.subject}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 text-xs">
                  <p className="text-muted-foreground">
                    Once verified by a Build-X administrator, this project will appear publicly in the{" "}
                    {domain.name} Guild so specialists can send collaboration invites.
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

      <section className="grid gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">
            Admin-Verified Collaboration Projects ({verifiedPosts.length})
          </h2>
        </div>

        {verifiedPosts.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={`No verified projects in ${domain.name} yet`}
            description="Upload a guidance-required project that needs specialists. Once verified by an admin, it will appear here for collaborators."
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
                    <CardDescription className="text-foreground/90 font-medium">
                      {post.subject}
                    </CardDescription>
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

      {/* Guidance-style Upload Form Modal */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Upload Guidance Required Project</DialogTitle>
            <DialogDescription>
              Submit your project problem statement for Admin Verification. Once verified, it appears
              in the selected Guild so collaborators can send invites to join your team.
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
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Project Title" htmlFor="guild-project-title" required>
                <Input
                  id="guild-project-title"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g. Campus Health Triage Web App"
                  required
                />
              </FormField>

              <FormField label="Team Name" htmlFor="guild-team-name" required>
                <Input
                  id="guild-team-name"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. MediPulse Builders"
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Contact Number" htmlFor="guild-phone" required>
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

              <FormField label="Related Project (optional)" htmlFor="guild-related-project">
                <select
                  id="guild-related-project"
                  className={selectClass}
                  value={projectId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setProjectId(nextId);
                    if (nextId && !projectTitle.trim()) {
                      const picked = myProjects.find((p) => p.id === nextId);
                      if (picked) setProjectTitle(picked.title);
                    }
                  }}
                >
                  <option value="">Not linked to an existing draft</option>
                  {myProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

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

            <FormField label="Guidance / Help Needed" htmlFor="guild-subject" required>
              <Input
                id="guild-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Need AI developer to integrate chatbot assistant into React web app"
                required
              />
            </FormField>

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

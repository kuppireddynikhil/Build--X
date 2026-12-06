import { requireAccess } from "@buildx/auth/server";
import { listPortalTaxonomy } from "@buildx/db/queries/portal";
import { listMyProjects, listShowcaseProjects } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { StatCard } from "@buildx/ui/blocks/stat-card";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Avatar, AvatarFallback, AvatarImage } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { formatDate, formatDateTime, initials, timeAgo } from "@buildx/utils";
import {
  ArrowRight,
  Award,
  Bell,
  CalendarDays,
  Clock,
  Compass,
  FileEdit,
  FilePlus2,
  FolderKanban,
  LifeBuoy,
  MessageSquare,
  Plus,
  Rocket,
  SearchX,
  Sparkles,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExploreFilters } from "@/components/explore-filters";
import { PortalProjectCard } from "@/components/portal-project-card";

export const metadata: Metadata = { title: "Home" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireAccess();
  const sp = await searchParams;
  const supabase = await createClient();

  const q = one(sp.q)?.trim() || undefined;
  const department = one(sp.department)?.trim() || undefined;
  const category = one(sp.category)?.trim() || undefined;
  const tech = one(sp.tech)?.trim() || undefined;

  const [
    projects,
    { count: certCount },
    { count: followingCount },
    { data: recentCerts },
    { data: events },
    { data: notifications },
    { data: profile },
    taxonomy,
    showcase,
  ] = await Promise.all([
    listMyProjects(supabase, access.userId),
    supabase
      .from("certificates")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", access.userId)
      .eq("status", "valid"),
    supabase
      .from("connections")
      .select("id", { count: "exact", head: true })
      .eq("follower_id", access.userId)
      .eq("kind", "follow")
      .eq("status", "accepted"),
    supabase
      .from("certificates")
      .select("id, code, title, issued_at")
      .eq("recipient_id", access.userId)
      .eq("status", "valid")
      .order("issued_at", { ascending: false })
      .limit(1),
    supabase
      .from("events")
      .select("id, slug, title, starts_at, venue, is_online")
      .eq("status", "published")
      .is("deleted_at", null)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(2),
    supabase
      .from("notifications")
      .select("id, title, href, read_at, created_at")
      .eq("user_id", access.userId)
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("profiles")
      .select("full_name, handle, avatar_url, department_id, last_portal_visit_at")
      .eq("id", access.userId)
      .maybeSingle(),
    listPortalTaxonomy(supabase),
    listShowcaseProjects(supabase, {
      q,
      departmentCodes: department ? [department] : undefined,
      categorySlugs: category ? [category] : undefined,
      techSlugs: tech ? [tech] : undefined,
      sort: "newest",
      perPage: 6,
    }),
  ]);

  const isFirstVisit = profile ? !profile.last_portal_visit_at : false;
  if (profile && !profile.last_portal_visit_at) {
    // Persist first-visit completion without failing in no-DB dev mode.
    await supabase
      .from("profiles")
      .update({ last_portal_visit_at: new Date().toISOString() })
      .eq("id", access.userId)
      .then(undefined, () => undefined);
  }

  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || "Maker";
  const greeting = isFirstVisit ? `Welcome, ${firstName}!` : `Welcome back, ${firstName}!`;

  const liveCount = projects.filter(
    (p) => p.status === "published" || p.status === "featured",
  ).length;
  const underReviewCount = projects.filter((p) =>
    ["submitted", "under_review"].includes(p.status),
  ).length;
  const savedDrafts = projects.filter(
    (p) => p.status === "draft" || p.status === "revision_required",
  );
  const savedDraft = savedDrafts[0];
  const latestCert = recentCerts?.[0];
  const deptName = profile?.department_id
    ? taxonomy.departments.find((d) => d.id === profile.department_id)?.code
    : null;

  return (
    <div className="grid min-w-0 gap-6">
      <section className="relative min-w-0 overflow-hidden rounded-2xl border bg-gradient-to-r from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--hero-to)] p-6 text-white shadow-sm sm:p-8">
        {/* Campus illustration blended into the deep-navy to electric-blue gradient */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/campus-hero.png"
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full object-cover object-center opacity-25 mix-blend-luminosity"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--hero-from)]/92 via-[var(--hero-via)]/75 to-[var(--hero-to)]/80"
        />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl min-w-0 space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/95 backdrop-blur-sm">
              <Sparkles className="size-3.5" aria-hidden />
              {deptName ? `${deptName} Student Hub` : "Build-X Student Hub"} · SVCE
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-4xl">{greeting}</h1>
            <p className="max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
              Browse verified student builds across campus, resume your in-progress drafts, or
              submit a new project for Admin Verification.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                asChild
                className="bg-white font-semibold text-[var(--hero-via)] hover:bg-white/90"
              >
                <Link href="/projects/new">
                  <Plus className="size-4" aria-hidden /> Upload Project
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20 hover:text-white"
              >
                <Link href="/guidance">
                  <MessageSquare className="size-4" aria-hidden /> Request Guidance
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="text-white/90 hover:bg-white/10 hover:text-white"
              >
                <Link href="/projects">
                  <FolderKanban className="size-4" aria-hidden /> My Projects ({projects.length})
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="text-white/90 hover:bg-white/10 hover:text-white"
              >
                <Link href="/explore">
                  <Compass className="size-4" aria-hidden /> Discover Projects
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid w-full shrink-0 gap-2.5 sm:grid-cols-3 lg:w-60 lg:grid-cols-1">
            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-md">
              <p className="text-xs text-white/75">Verified Showcase</p>
              <p className="mt-0.5 text-xl font-bold text-white tabular-nums">{showcase.total}</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-md">
              <p className="text-xs text-white/75">My Verified Builds</p>
              <p className="mt-0.5 text-xl font-bold text-white tabular-nums">{liveCount}</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-md">
              <p className="text-xs text-white/75">Campus Network</p>
              <p className="mt-0.5 text-xl font-bold text-white tabular-nums">
                {followingCount ?? 0} Following
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label="My Projects" value={projects.length} icon={FolderKanban} />
        <StatCard label="Verified / Published" value={liveCount} icon={Rocket} />
        <StatCard label="Under Review" value={underReviewCount} icon={Clock} />
        <StatCard label="Following" value={followingCount ?? 0} icon={Users} />
        <StatCard label="Earned Certificates" value={certCount ?? 0} icon={Award} />
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid min-w-0 content-start gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Verified Projects</h2>
              <p className="text-muted-foreground text-sm">
                Approved and published student projects across campus.
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/explore">
                View all <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          </div>

          <Suspense fallback={null}>
            <ExploreFilters
              basePath="/"
              showKindAndSort={false}
              departments={taxonomy.departments.map((d) => ({
                value: d.code,
                label: `${d.code} — ${d.name}`,
              }))}
              categories={taxonomy.categories.map((c) => ({ value: c.slug, label: c.name }))}
              techStacks={taxonomy.techStacks.map((t) => ({ value: t.slug, label: t.name }))}
            />
          </Suspense>

          {showcase.items.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No verified projects match"
              description="Try another filter or explore all projects."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href="/explore">Browse Explore Projects</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {showcase.items.map((project) => (
                <PortalProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}

          <section aria-labelledby="saved-drafts-heading" className="grid gap-4 border-t pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="saved-drafts-heading" className="text-lg font-semibold tracking-tight">
                  Saved Drafts ({savedDrafts.length})
                </h2>
                <p className="text-muted-foreground text-sm">
                  Projects saved as drafts or awaiting updates — pick up and submit anytime.
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/projects">
                  Your Projects <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            </div>

            {savedDrafts.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-start justify-between gap-3 py-5 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-medium">No saved project drafts</p>
                    <p className="text-muted-foreground text-xs">
                      Start a project and save it as a draft while you gather screenshots and team
                      invites.
                    </p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/projects/new">Start a draft</Link>
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <ul className="grid gap-3">
                {savedDrafts.map((draft) => (
                  <li
                    key={draft.id}
                    className="bg-card shadow-card flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/projects/${draft.id}`}
                          className="truncate font-semibold hover:underline"
                        >
                          {draft.title}
                        </Link>
                        <StatusBadge status={draft.status} />
                        {draft.department ? (
                          <Badge variant="secondary">{draft.department.code}</Badge>
                        ) : null}
                      </div>
                      <p className="text-muted-foreground line-clamp-1 text-sm">{draft.tagline}</p>
                      <p className="text-muted-foreground text-xs">
                        {draft.myRoleLabel} · Updated {timeAgo(draft.updated_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/projects/${draft.id}`}>Review</Link>
                      </Button>
                      <Button asChild size="sm">
                        <Link href={`/projects/${draft.id}/edit`}>
                          Continue <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="grid min-w-0 content-start gap-5 sm:grid-cols-2 xl:grid-cols-1">
          <Card className="sm:col-span-2 xl:col-span-1">
            <CardContent className="flex items-center gap-3 pt-5">
              <Avatar className="size-11">
                {profile?.avatar_url ? <AvatarImage src={profile.avatar_url} alt="" /> : null}
                <AvatarFallback>{initials(profile?.full_name ?? access.email)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{profile?.full_name ?? access.email}</p>
                <p className="text-muted-foreground truncate text-xs">
                  {profile?.handle ? `@${profile.handle}` : access.email}
                  {deptName ? ` · ${deptName}` : ""}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/settings">Profile</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button asChild variant="outline" className="justify-start">
                <Link href="/projects/new">
                  <FilePlus2 className="size-4" aria-hidden /> Upload a Project
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <Link href="/projects">
                  <FolderKanban className="size-4" aria-hidden /> Your Projects
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <Link href="/guidance">
                  <LifeBuoy className="size-4" aria-hidden /> Request Guidance
                </Link>
              </Button>
            </CardContent>
          </Card>

          {savedDraft ? (
            <Card className="border-primary/25 bg-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileEdit className="text-primary size-4" aria-hidden />
                  Continue Saved Draft
                </CardTitle>
                <CardDescription>Pick up where you left off.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium">{savedDraft.title}</p>
                  <StatusBadge status={savedDraft.status} />
                </div>
                <Button asChild size="sm">
                  <Link href={`/projects/${savedDraft.id}`}>Continue editing</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Award className="text-primary size-4" aria-hidden />
                  Recent Certificate
                </span>
                <Link
                  href="/certificates"
                  className="text-primary text-xs font-normal hover:underline"
                >
                  All
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {latestCert ? (
                <Link
                  href="/certificates"
                  className="hover:bg-accent block rounded-lg border p-3 transition-colors"
                >
                  <p className="truncate text-sm font-medium">{latestCert.title}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Issued {formatDate(latestCert.issued_at)} ·{" "}
                    <span className="font-mono">{latestCert.code}</span>
                  </p>
                </Link>
              ) : (
                <p className="text-muted-foreground text-sm">
                  No certificates earned yet. Ship a project or attend an event to earn one.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <CalendarDays className="text-primary size-4" aria-hidden />
                  Upcoming Events
                </span>
                <Link href="/events" className="text-primary text-xs font-normal hover:underline">
                  All
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {events?.length ? (
                <ul className="grid gap-3 text-sm">
                  {events.map((e) => (
                    <li key={e.id} className="rounded-lg border p-3">
                      <Link href="/events" className="font-medium hover:underline">
                        {e.title}
                      </Link>
                      <p className="text-muted-foreground mt-1 text-xs">
                        {formatDateTime(e.starts_at)}
                        {e.venue ? ` · ${e.venue}` : e.is_online ? " · Online" : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">No upcoming events right now.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Bell className="text-primary size-4" aria-hidden />
                  Latest Notifications
                </span>
                <Link
                  href="/notifications"
                  className="text-primary text-xs font-normal hover:underline"
                >
                  Inbox
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {notifications?.length ? (
                <ul className="divide-y text-sm">
                  {notifications.map((n) => (
                    <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                      <Link href={n.href ?? "/notifications"} className="block hover:underline">
                        <p className={n.read_at ? "text-muted-foreground" : "font-medium"}>
                          {n.title}
                        </p>
                        <p className="text-muted-foreground text-xs">{timeAgo(n.created_at)}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">You&apos;re all caught up.</p>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

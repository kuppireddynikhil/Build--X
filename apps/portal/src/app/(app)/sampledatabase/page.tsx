import { requireAccess } from "@buildx/auth/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { StatCard } from "@buildx/ui/blocks/stat-card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@buildx/ui/components/tabs";
import { formatDate } from "@buildx/utils";
import { Award, CalendarDays, Database, FolderKanban, LifeBuoy, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getSampleDatabaseSnapshot, STUDENT_QUERY_SPECS } from "./queries";

export const metadata: Metadata = { title: "Student Sample Database & Queries" };

export default async function SampleDatabasePage() {
  await requireAccess();
  const snapshot = getSampleDatabaseSnapshot();

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        title="Student View Sample Database & Queries"
        description="Reference student-view RLS queries and sample dataset across every Build-X portal feature."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/">Back to Home</Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Sample Projects"
          value={snapshot.yourProjects.length}
          icon={FolderKanban}
        />
        <StatCard
          label="Showcase Verified"
          value={snapshot.exploreProjects.length}
          icon={Database}
        />
        <StatCard
          label="Following / Followers"
          value={`${snapshot.networking.following.length} / ${snapshot.networking.followers.length}`}
          icon={Users}
        />
        <StatCard label="Certificates" value={snapshot.certificates.length} icon={Award} />
        <StatCard label="Events" value={snapshot.events.length} icon={CalendarDays} />
      </div>

      <Tabs defaultValue="queries" className="min-w-0 gap-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="queries">Query Specs ({STUDENT_QUERY_SPECS.length})</TabsTrigger>
          <TabsTrigger value="projects">Projects & Comments</TabsTrigger>
          <TabsTrigger value="network">Networking & Profile</TabsTrigger>
          <TabsTrigger value="modules">Certificates, Events, Guidance & Alerts</TabsTrigger>
        </TabsList>

        <TabsContent value="queries" className="grid gap-4">
          {STUDENT_QUERY_SPECS.map((spec) => (
            <Card key={spec.feature}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">{spec.feature}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{spec.sampleCount} sample rows</Badge>
                    <Button asChild size="sm" variant="outline">
                      <Link href={spec.route}>Open {spec.route}</Link>
                    </Button>
                  </div>
                </div>
                <CardDescription>{spec.queryDescription}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {spec.tables.map((t) => (
                  <Badge key={t} variant="outline" className="font-mono text-[11px]">
                    public.{t}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="projects" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Your Projects (Canonical + Team Roles)</CardTitle>
              <CardDescription>
                Deduplicated owned and accepted team projects for {snapshot.student.name}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {snapshot.yourProjects.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {p.kind} · {p.myRoleLabel} · {p.department?.code}
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Project Detail & Threaded Comments</CardTitle>
              <CardDescription>{snapshot.projectDetail.title}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <p className="text-muted-foreground">{snapshot.projectDetail.problem}</p>
              <div className="flex flex-wrap gap-1.5">
                {snapshot.projectDetail.techs.map((t) => (
                  <Badge key={t} variant="secondary">
                    {t}
                  </Badge>
                ))}
              </div>
              {snapshot.projectComments.map((c) => (
                <div key={c.id} className="rounded-lg border p-3 text-xs">
                  <p className="font-semibold">
                    {c.author.name} ({c.likeCount} likes)
                  </p>
                  <p className="text-muted-foreground mt-1">{c.body}</p>
                  {c.replies.map((r) => (
                    <div key={r.id} className="mt-2 border-l-2 pl-3">
                      <p className="font-medium">{r.author.name}</p>
                      <p className="text-muted-foreground">{r.body}</p>
                    </div>
                  ))}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="network" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Profile Settings Sample</CardTitle>
              <CardDescription>
                {snapshot.profileSettings.email} · {snapshot.profileSettings.rollNumber}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <p>{snapshot.profileSettings.bio}</p>
              <div className="flex flex-wrap gap-1.5">
                {snapshot.profileSettings.skills.map((s) => (
                  <Badge key={s} variant="secondary">
                    {s}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Networking Connections</CardTitle>
              <CardDescription>
                Following ({snapshot.networking.following.length}) · Followers (
                {snapshot.networking.followers.length})
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {[...snapshot.networking.following, ...snapshot.networking.followers].map(
                (s, idx) => (
                  <div
                    key={`${s.id}-${idx}`}
                    className="flex items-center justify-between rounded-lg border p-2.5"
                  >
                    <div>
                      <p className="font-medium">{s.fullName}</p>
                      <p className="text-muted-foreground text-xs">
                        @{s.handle} · {s.department?.code}
                      </p>
                    </div>
                    <Badge variant={s.isFollowing ? "secondary" : "outline"}>
                      {s.isFollowing ? "Following" : "Follow Back"}
                    </Badge>
                  </div>
                ),
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="modules" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Certificates & Events</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              {snapshot.certificates.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-medium">{c.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {c.code} · {formatDate(c.issuedAt)}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
              ))}
              {snapshot.events.map((e) => (
                <div key={e.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-medium">{e.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {formatDate(e.starts_at)} · {e.venue}
                    </p>
                  </div>
                  <Badge variant="outline">{e.type}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <LifeBuoy className="size-4" aria-hidden />
                Guidance & Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              {snapshot.guidanceTickets.map((t) => (
                <div key={t.id} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">
                      #{t.number} {t.subject}
                    </p>
                    <StatusBadge status={t.status} />
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">{t.abstract}</p>
                </div>
              ))}
              {snapshot.notifications.map((n) => (
                <div key={n.id} className="rounded-lg border p-2.5 text-xs">
                  <p className="font-medium">{n.title}</p>
                  {n.body ? <p className="text-muted-foreground mt-0.5">{n.body}</p> : null}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

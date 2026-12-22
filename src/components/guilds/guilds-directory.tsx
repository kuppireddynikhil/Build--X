"use client";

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
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import { formatDate, isVerifiedProjectStatus } from "@/lib/utils";
import {
  ArrowRight,
  Bot,
  Check,
  Cpu,
  Globe,
  HeartPulse,
  Layers,
  Leaf,
  Loader2,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const DOMAIN_ICONS: Record<string, React.ElementType> = {
  "ai-ml": Sparkles,
  iot: Cpu,
  healthcare: HeartPulse,
  "web-cloud": Globe,
  cybersecurity: ShieldCheck,
  sustainability: Leaf,
  robotics: Bot,
  "mobile-apps": Smartphone,
  "fintech-blockchain": Wallet,
  "ar-vr": Layers,
};

export const DOMAIN_TAG_ALIASES: Record<string, string[]> = {
  "ai-ml": ["ai-ml", "ai"],
  iot: ["iot"],
  healthcare: ["healthcare", "healthtech"],
  "web-cloud": ["web-cloud", "web", "cloud"],
  cybersecurity: ["cybersecurity"],
  sustainability: ["sustainability", "cleantech"],
  robotics: ["robotics"],
  "mobile-apps": ["mobile-apps", "mobile"],
  "fintech-blockchain": ["fintech-blockchain", "fintech", "blockchain", "web3"],
  "ar-vr": ["ar-vr", "ar", "vr"],
};

export function doesProjectMatchDomain(
  projectTags: { slug: string; name: string }[],
  domainSlug: string,
): boolean {
  const aliases = DOMAIN_TAG_ALIASES[domainSlug] ?? [domainSlug];
  return projectTags.some(
    (t) =>
      aliases.includes(t.slug.toLowerCase()) ||
      aliases.includes(t.name.toLowerCase()),
  );
}

function guildStatusBadge(status: string) {
  if (status === "verified") {
    return (
      <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
        Admin Verified
      </Badge>
    );
  }
  if (status === "rejected") {
    return <Badge variant="danger">Needs Updates</Badge>;
  }
  return <Badge variant="secondary">Pending Admin Verification</Badge>;
}

export function GuildsDirectory() {
  const { state, taxonomy, actions } = useStudentStore();
  const [query, setQuery] = useState("");
  const [joiningSlug, setJoiningSlug] = useState<string | null>(null);

  const verifiedCountsByDomain = useMemo(() => {
    const counts = new Map<string, number>();

    for (const domain of taxonomy.guildDomains) {
      const showcaseCount = state.projects.filter(
        (p) =>
          isVerifiedProjectStatus(p.status) &&
          doesProjectMatchDomain(p.tags, domain.slug),
      ).length;
      const collabCount = state.guildPosts.filter(
        (post) => post.domainSlug === domain.slug && post.status === "verified",
      ).length;
      counts.set(domain.slug, showcaseCount + collabCount);
    }

    return counts;
  }, [state.projects, state.guildPosts, taxonomy.guildDomains]);

  const mySubmissions = useMemo(
    () => state.guildPosts.filter((post) => post.authorId === state.viewer.id),
    [state.guildPosts, state.viewer.id],
  );

  const filteredDomains = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return taxonomy.guildDomains;
    return taxonomy.guildDomains.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.slug.toLowerCase().includes(q),
    );
  }, [query, taxonomy.guildDomains]);

  return (
    <div className="grid gap-6">
      <Card className="border-accent-brand/25 bg-accent-brand/5">
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Domain Guilds &amp; Verified Showcase</h2>
            <p className="text-muted-foreground text-sm">
              Browse Admin-verified projects organized by technical domain, connect with joined guild
              members, or upload a build for cross-domain collaboration.
            </p>
          </div>
          <div className="relative w-full shrink-0 sm:w-72">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search domains (AI, IoT, Web...)"
              className="bg-background pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {filteredDomains.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No matching guild domains"
          description="Try another domain keyword like AI, IoT, Web, Cybersecurity, or Robotics."
        />
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDomains.map((domain) => {
            const Icon = DOMAIN_ICONS[domain.slug] ?? Layers;
            const verifiedCount = verifiedCountsByDomain.get(domain.slug) ?? 0;
            const isJoined = state.joinedGuildSlugs.includes(domain.slug);
            const memberCount = state.guildMemberCounts[domain.slug] ?? 0;
            const isJoining = joiningSlug === domain.slug;

            return (
              <Card key={domain.slug} className="flex flex-col justify-between transition hover:shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="bg-accent-brand/10 text-accent-brand flex size-10 items-center justify-center rounded-xl">
                      <Icon className="size-5" aria-hidden />
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Badge variant="outline">
                        {memberCount} {memberCount === 1 ? "Member" : "Members"}
                      </Badge>
                      <Badge variant={verifiedCount > 0 ? "default" : "secondary"}>
                        {verifiedCount} Verified {verifiedCount === 1 ? "Project" : "Projects"}
                      </Badge>
                    </div>
                  </div>
                  <CardTitle className="mt-3 text-base">{domain.name}</CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    {domain.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center gap-2 pt-0">
                  {isJoined ? (
                    <Badge variant="secondary" className="h-8 gap-1 px-2.5 text-xs">
                      <Check className="size-3.5" aria-hidden />
                      Joined
                    </Badge>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isJoining}
                      className="bg-accent-brand hover:bg-accent-brand/90 shrink-0 text-white"
                      onClick={async () => {
                        setJoiningSlug(domain.slug);
                        try {
                          const res = await actions.toggleGuildMembership(domain.slug);
                          if (!res.ok) {
                            toast.error(res.error ?? "Unable to join Guild.");
                            return;
                          }
                          toast.success(
                            `Joined ${domain.name} Guild! You will get notified when new projects are uploaded.`,
                          );
                        } finally {
                          setJoiningSlug(null);
                        }
                      }}
                    >
                      {isJoining ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <UserPlus className="size-3.5" aria-hidden />
                      )}
                      Join
                    </Button>
                  )}
                  <Button asChild variant="outline" size="sm" className="min-w-0 flex-1 justify-between">
                    <Link href={`/guilds/${domain.slug}`}>
                      <span className="truncate">Open Guild</span>
                      <ArrowRight className="size-4 shrink-0" aria-hidden />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}

      {mySubmissions.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="text-base font-bold">Your Guild Project Submissions ({mySubmissions.length})</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {mySubmissions.map((post) => (
              <Card key={post.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{post.domainName}</Badge>
                      {guildStatusBadge(post.status)}
                    </div>
                    <span className="text-muted-foreground text-xs">{formatDate(post.createdAt)}</span>
                  </div>
                  <CardTitle className="mt-1 text-base">{post.projectTitle}</CardTitle>
                  <CardDescription className="flex items-center gap-2 text-xs">
                    <Users className="size-3.5" aria-hidden />
                    Team: <span className="text-foreground font-medium">{post.teamName}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 text-xs">
                  {post.problemStatement ? (
                    <p className="text-muted-foreground line-clamp-2">{post.problemStatement}</p>
                  ) : null}
                  <p className="text-muted-foreground line-clamp-2">{post.abstract}</p>
                  {post.adminNote && post.status === "rejected" ? (
                    <p className="text-destructive font-medium">Admin Note: {post.adminNote}</p>
                  ) : null}
                  <div className="pt-1">
                    <Button asChild size="sm" variant="ghost" className="px-0">
                      <Link href={`/guilds/${post.domainSlug}`}>
                        View in {post.domainName} <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

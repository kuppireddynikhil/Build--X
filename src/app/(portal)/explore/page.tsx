"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { ExploreFilters, type ExploreFilterState } from "@/components/projects/explore-filters";
import { PortalProjectCard } from "@/components/projects/portal-project-card";
import { useStudentStore } from "@/lib/student-store";
import { slugify } from "@/lib/utils";
import { FilePlus2, SearchX } from "lucide-react";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

function ExploreContent() {
  const { state, taxonomy } = useStudentStore();
  const sp = useSearchParams();
  const initialQ = sp.get("q") ?? "";

  const [filters, setFilters] = useState<ExploreFilterState>({
    q: initialQ,
    department: "",
    category: "",
    tech: "",
    kind: "",
    sort: "newest",
  });

  const filtered = useMemo(() => {
    const qLower = filters.q.trim().toLowerCase();
    const list = state.projects.filter((p) => {
      if (p.status !== "approved" && p.status !== "published" && p.status !== "featured") {
        return false;
      }
      if (filters.department && p.departmentCode !== filters.department) return false;
      if (filters.category && !p.tags.some((t) => t.slug === filters.category)) return false;
      if (filters.tech && !p.techs.some((t) => slugify(t) === filters.tech)) return false;
      if (filters.kind && p.kind !== filters.kind) return false;
      if (qLower) {
        const hay = `${p.title} ${p.tagline} ${p.problem} ${p.techs.join(" ")}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    if (filters.sort === "upvoted") {
      list.sort((a, b) => b.upvoteCount - a.upvoteCount);
    } else if (filters.sort === "alpha") {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (filters.sort === "trending") {
      list.sort(
        (a, b) =>
          (b.status === "featured" ? 1 : 0) - (a.status === "featured" ? 1 : 0) ||
          b.upvoteCount - a.upvoteCount,
      );
    } else {
      list.sort(
        (a, b) =>
          new Date(b.publishedAt ?? b.updatedAt).getTime() -
          new Date(a.publishedAt ?? a.updatedAt).getTime(),
      );
    }
    return list;
  }, [state.projects, filters]);

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        title="Explore Projects"
        description="Discover verified student prototypes and research builds across campus."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Explore Projects" }]}
        actions={
          <Button asChild size="sm">
            <Link href="/projects/new">
              <FilePlus2 className="size-4" aria-hidden /> Upload Project
            </Link>
          </Button>
        }
      />

      <ExploreFilters
        departments={taxonomy.departments.map((d) => ({
          value: d.code,
          label: `${d.code} — ${d.name}`,
        }))}
        categories={taxonomy.categories.map((c) => ({ value: c.slug, label: c.name }))}
        techStacks={taxonomy.techStacks.map((t) => ({ value: t.slug, label: t.name }))}
        value={filters}
        onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
      />

      <p className="text-muted-foreground text-sm">
        Showing <span className="text-foreground font-semibold">{filtered.length}</span> verified
        project{filtered.length === 1 ? "" : "s"}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No matching showcase projects"
          description="Try resetting your filters or search keyword."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setFilters({
                  q: "",
                  department: "",
                  category: "",
                  tech: "",
                  kind: "",
                  sort: "newest",
                })
              }
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => (
            <PortalProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={null}>
      <ExploreContent />
    </Suspense>
  );
}

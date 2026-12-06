import { requireAccess } from "@buildx/auth/server";
import { listPortalTaxonomy } from "@buildx/db/queries/portal";
import { listShowcaseProjects, type ShowcaseSort } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Button, buttonVariants } from "@buildx/ui/components/button";
import { cn } from "@buildx/ui/lib/utils";
import { FilePlus2, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExploreFilters } from "@/components/explore-filters";
import { PortalProjectCard } from "@/components/portal-project-card";

export const metadata: Metadata = { title: "Explore Projects" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function ExplorePage({ searchParams }: { searchParams: SearchParams }) {
  await requireAccess();
  const sp = await searchParams;
  const supabase = await createClient();

  const sortRaw = one(sp.sort) ?? "newest";
  const sort: ShowcaseSort = ["newest", "upvoted", "alpha", "trending"].includes(sortRaw)
    ? (sortRaw as ShowcaseSort)
    : "newest";
  const page = Math.max(1, Number(one(sp.page) ?? 1) || 1);
  const department = one(sp.department)?.trim() || undefined;
  const category = one(sp.category)?.trim() || undefined;
  const tech = one(sp.tech)?.trim() || undefined;
  const kindRaw = one(sp.kind);
  const kind = kindRaw === "solo" || kindRaw === "team" ? kindRaw : undefined;
  const q = one(sp.q)?.trim() || undefined;

  const [taxonomy, result] = await Promise.all([
    listPortalTaxonomy(supabase),
    listShowcaseProjects(supabase, {
      q,
      departmentCodes: department ? [department] : undefined,
      categorySlugs: category ? [category] : undefined,
      techSlugs: tech ? [tech] : undefined,
      kind,
      sort,
      page,
      perPage: 12,
    }),
  ]);

  const pages = Math.max(1, Math.ceil(result.total / result.perPage));
  const pageHref = (n: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (typeof v === "string" && k !== "page") params.set(k, v);
    }
    params.set("page", String(n));
    return `/explore?${params.toString()}`;
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Explore Projects"
        description="Discover verified student innovations built across SVCE departments."
        actions={
          <Button asChild>
            <Link href="/projects/new">
              <FilePlus2 className="size-4" aria-hidden /> Upload Project
            </Link>
          </Button>
        }
      />

      <Suspense fallback={null}>
        <ExploreFilters
          departments={taxonomy.departments.map((d) => ({
            value: d.code,
            label: `${d.code} — ${d.name}`,
          }))}
          categories={taxonomy.categories.map((c) => ({ value: c.slug, label: c.name }))}
          techStacks={taxonomy.techStacks.map((t) => ({ value: t.slug, label: t.name }))}
        />
      </Suspense>

      {result.items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No verified projects found"
          description={
            q || department || category || tech || kind
              ? "Try adjusting your search or clearing active filters."
              : "Published student projects will appear here once approved and published."
          }
          action={
            q || department || category || tech || kind ? (
              <Link href="/explore" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Clear filters
              </Link>
            ) : (
              <Button asChild size="sm">
                <Link href="/projects/new">Upload a project</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <p className="text-muted-foreground text-sm" aria-live="polite">
            Showing {result.items.length} of {result.total} verified project
            {result.total === 1 ? "" : "s"}
          </p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((project) => (
              <PortalProjectCard key={project.id} project={project} />
            ))}
          </div>
          {pages > 1 ? (
            <nav aria-label="Pagination" className="mt-4 flex items-center justify-center gap-3">
              <Link
                aria-disabled={page <= 1}
                href={pageHref(Math.max(1, page - 1))}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  page <= 1 && "pointer-events-none opacity-50",
                )}
              >
                Previous
              </Link>
              <span className="text-muted-foreground text-sm tabular-nums">
                Page {page} of {pages}
              </span>
              <Link
                aria-disabled={page >= pages}
                href={pageHref(Math.min(pages, page + 1))}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  page >= pages && "pointer-events-none opacity-50",
                )}
              >
                Next
              </Link>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}

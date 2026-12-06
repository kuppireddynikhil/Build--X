"use client";

import { Button } from "@buildx/ui/components/button";
import { Input } from "@buildx/ui/components/input";
import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

type Option = { value: string; label: string };

const selectClass =
  "h-9 w-full min-w-0 rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring sm:w-auto sm:max-w-[220px]";

export function ExploreFilters({
  departments,
  categories,
  techStacks,
  showKindAndSort = true,
  basePath,
}: {
  departments: Option[];
  categories: Option[];
  techStacks: Option[];
  showKindAndSort?: boolean;
  basePath?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const targetPath = basePath ?? pathname;
  const [q, setQ] = useState(sp.get("q") ?? "");
  const department = sp.get("department") ?? "";
  const category = sp.get("category") ?? "";
  const tech = sp.get("tech") ?? "";
  const kind = sp.get("kind") ?? "";
  const sort = sp.get("sort") ?? "newest";

  const update = (patch: Record<string, string>) => {
    const params = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    params.delete("page");
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `${targetPath}?${qs}` : targetPath);
    });
  };

  const hasFilters = !!(q || department || category || tech || kind);

  return (
    <div className="bg-card shadow-card grid min-w-0 gap-3 rounded-xl border p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <form
          className="relative flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: q.trim() });
          }}
        >
          <div className="relative flex-1">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              aria-hidden
            />
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by title, problem, or keyword…"
              aria-label="Search projects"
              className="pl-8"
            />
          </div>
          <Button type="submit" variant="secondary" disabled={isPending}>
            Search
          </Button>
        </form>

        {showKindAndSort ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort projects"
              className={selectClass}
              value={sort}
              onChange={(e) => update({ sort: e.target.value })}
            >
              <option value="newest">Recently published</option>
              <option value="upvoted">Most appreciated</option>
              <option value="alpha">Alphabetical (A–Z)</option>
              <option value="trending">Featured & trending</option>
            </select>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by department"
          className={selectClass}
          value={department}
          onChange={(e) => update({ department: e.target.value })}
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          className={selectClass}
          value={category}
          onChange={(e) => update({ category: e.target.value })}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by technology"
          className={selectClass}
          value={tech}
          onChange={(e) => update({ tech: e.target.value })}
        >
          <option value="">All technologies</option>
          {techStacks.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>

        {showKindAndSort ? (
          <select
            aria-label="Filter by project type"
            className={selectClass}
            value={kind}
            onChange={(e) => update({ kind: e.target.value })}
          >
            <option value="">Individual & team</option>
            <option value="solo">Individual projects</option>
            <option value="team">Team projects</option>
          </select>
        ) : null}

        {hasFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ("");
              startTransition(() => router.push(targetPath));
            }}
          >
            <X className="size-3.5" aria-hidden /> Clear filters
          </Button>
        ) : null}
      </div>
    </div>
  );
}

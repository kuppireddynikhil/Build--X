"use client";

import { OrganizationCard } from "@/components/organizations/OrganizationCard";
import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/misc";
import { organizationService } from "@/lib/organizations/organizationService";
import type { Organization, OrganizationCategory } from "@/lib/types";
import { Building2, RotateCcw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const CATEGORIES: ("All" | OrganizationCategory)[] = [
  "All",
  "Technical",
  "Cultural",
  "Sports",
  "Entrepreneurship",
  "Social Service",
  "Arts and Photography",
  "Others",
];

export default function OrganizationsDiscoverPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | OrganizationCategory>("All");

  const load = () => {
    setLoading(true);
    setError("");
    organizationService
      .getOrganizations()
      .then(setOrganizations)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load organizations"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    organizationService
      .getOrganizations()
      .then(setOrganizations)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load organizations"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return organizations.filter((organization) => {
      const matchesCategory = category === "All" || organization.category === category;
      const matchesQuery =
        !q ||
        `${organization.name} ${organization.shortDescription} ${organization.category}`
          .toLowerCase()
          .includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [organizations, query, category]);

  const clearFilters = () => {
    setQuery("");
    setCategory("All");
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Discover Organizations"
        description="Explore college-approved student organizations, their activities, and events."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Organizations" }]}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-md flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search organizations..."
            className="pl-9"
          />
        </div>
        <Select value={category} onValueChange={(value) => setCategory(value as "All" | OrganizationCategory)}>
          <SelectTrigger className="sm:w-52">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((item) => (
              <SelectItem key={item} value={item}>{item}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(query || category !== "All") ? (
          <Button type="button" variant="ghost" onClick={clearFilters}>
            <RotateCcw className="size-4" aria-hidden /> Clear filters
          </Button>
        ) : null}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-72 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState description={error} action={<Button variant="outline" onClick={load}>Try again</Button>} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No organizations found"
          description="Try a different search or clear the category filter."
          action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((organization) => (
            <OrganizationCard key={organization.id} organization={organization} />
          ))}
        </div>
      )}
    </div>
  );
}

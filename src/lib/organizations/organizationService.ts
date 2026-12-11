import type { Organization, OrganizationEvent } from "@/lib/types";
import { MOCK_EVENTS, MOCK_ORGANIZATIONS } from "./organizationMockData";

export const ORGANIZATION_API = {
  organizations: "/api/organizations",
  organization: (id: string) => `/api/organizations/${id}`,
  events: (id: string) => `/api/organizations/${id}/events`,
};

async function fetchCatalog(): Promise<{
  organizations: Organization[];
  events: OrganizationEvent[];
}> {
  try {
    const res = await fetch(ORGANIZATION_API.organizations, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as {
        organizations?: Organization[];
        events?: OrganizationEvent[];
      };
      if (Array.isArray(data.organizations) && data.organizations.length > 0) {
        return {
          organizations: data.organizations,
          events: Array.isArray(data.events) ? data.events : [],
        };
      }
    }
  } catch {
    // Fallback to static catalog if API request fails
  }
  return {
    organizations: MOCK_ORGANIZATIONS.filter((o) => o.status === "approved"),
    events: MOCK_EVENTS,
  };
}

export const organizationService = {
  async getOrganizations(): Promise<Organization[]> {
    const { organizations } = await fetchCatalog();
    return organizations.filter((organization) => organization.status === "approved");
  },
  async getOrganizationById(id: string): Promise<Organization | null> {
    const { organizations } = await fetchCatalog();
    return (
      organizations.find(
        (organization) =>
          (organization.id === id || organization.slug === id) &&
          organization.status === "approved",
      ) ?? null
    );
  },
  async getOrganizationEvents(organizationId: string): Promise<OrganizationEvent[]> {
    const { events } = await fetchCatalog();
    return events.filter((event) => event.organizationId === organizationId);
  },
};

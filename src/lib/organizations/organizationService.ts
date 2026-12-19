import type { Organization, OrganizationEvent } from "@/lib/types";

export const ORGANIZATION_API = {
  organizations: "/api/organizations",
  organization: (id: string) => `/api/organizations/${id}`,
  events: (id: string) => `/api/organizations/${id}/events`,
};

async function fetchCatalog(): Promise<{
  organizations: Organization[];
  events: OrganizationEvent[];
  organizationEventRegistrationAvailable: boolean;
}> {
  const res = await fetch(ORGANIZATION_API.organizations, { cache: "no-store" });
  const data = (await res.json().catch(() => null)) as {
    organizations?: Organization[];
    events?: OrganizationEvent[];
    organizationEventRegistrationAvailable?: boolean;
    error?: string;
  } | null;

  if (!res.ok) {
    throw new Error(data?.error || "Unable to load organizations from database.");
  }

  return {
    organizations: Array.isArray(data?.organizations) ? data.organizations : [],
    events: Array.isArray(data?.events) ? data.events : [],
    organizationEventRegistrationAvailable:
      data?.organizationEventRegistrationAvailable ?? true,
  };
}

export const organizationService = {
  async getEventCatalog(): Promise<{
    organizations: Organization[];
    events: OrganizationEvent[];
    organizationEventRegistrationAvailable: boolean;
  }> {
    const { organizations, events, organizationEventRegistrationAvailable } =
      await fetchCatalog();
    const approvedOrganizations = organizations.filter(
      (organization) => organization.status === "approved",
    );
    const approvedOrganizationIds = new Set(approvedOrganizations.map(({ id }) => id));
    return {
      organizations: approvedOrganizations,
      events: events.filter((event) => approvedOrganizationIds.has(event.organizationId)),
      organizationEventRegistrationAvailable,
    };
  },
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

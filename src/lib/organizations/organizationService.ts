import type { Organization, OrganizationEvent } from "@/lib/types";
import { MOCK_EVENTS, MOCK_ORGANIZATIONS } from "./organizationMockData";

export const ORGANIZATION_API = {
  organizations: "/api/organizations",
  organization: (id: string) => `/api/organizations/${id}`,
  events: (id: string) => `/api/organizations/${id}/events`,
};

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => window.setTimeout(() => resolve(value), 350));
}

export const organizationService = {
  async getOrganizations(): Promise<Organization[]> {
    return delay(MOCK_ORGANIZATIONS.filter((organization) => organization.status === "approved"));
  },
  async getOrganizationById(id: string): Promise<Organization | null> {
    return delay(
      MOCK_ORGANIZATIONS.find(
        (organization) => organization.id === id && organization.status === "approved",
      ) ?? null,
    );
  },
  async getOrganizationEvents(organizationId: string): Promise<OrganizationEvent[]> {
    return delay(MOCK_EVENTS.filter((event) => event.organizationId === organizationId));
  },
};

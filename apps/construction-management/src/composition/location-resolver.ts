import { prisma, type PrismaClient } from "@repo/construction-db";

import { createProjectStructureReader } from "@/src/projects/infrastructure/create-project-structure";
import { DomainError } from "@/src/shared-kernel/domain-error";
import type {
  LocationRef,
  LocationResolver,
} from "@/src/shared-kernel/location-ref";

/** What the resolver and the picker read, by Company and Project id with no visibility check. */
export type LocationSources = {
  locations(
    workspaceId: string,
    projectId: string,
  ): Promise<{ id: string; name: string }[]>;
};

type Named = { id: string; name: string };

/** What the location picker offers (CM-403). */
export type LocationOptions = {
  /** In the Team Member's order. */
  locations: Named[];
};

/**
 * The `LocationResolver` site-entry contexts call before they store a
 * LocationRef (ADR CM-0013 §7, CM-0061 §4), and the options the picker
 * offers, read from the projects context. Callers check the Project is
 * visible.
 */
export class ProjectLocations implements LocationResolver {
  constructor(private readonly sources: LocationSources) {}

  /**
   * The Location is live and the Project's; 400
   * `LOCATION_NOT_ON_PROJECT` otherwise, with `details.field` and the
   * offending `details.ids`.
   */
  async assertOnProject(
    workspaceId: string,
    projectId: string,
    ref: LocationRef,
  ): Promise<void> {
    const locations = await this.sources.locations(workspaceId, projectId);
    if (locations.some((row) => row.id === ref.locationId)) return;
    throw new DomainError(
      "LOCATION_NOT_ON_PROJECT",
      "This Location is not on the Project.",
      { details: { field: "locationId", ids: [ref.locationId] } },
    );
  }

  /** What the picker offers on this Project: its Locations. */
  async options(
    workspaceId: string,
    projectId: string,
  ): Promise<LocationOptions> {
    const locations = await this.sources.locations(workspaceId, projectId);
    return { locations: locations.map(({ id, name }) => ({ id, name })) };
  }
}

/** The Prisma-backed composition the routes and site-entry contexts use. */
export function createProjectLocations(deps?: {
  prisma?: PrismaClient;
}): ProjectLocations {
  const structure = createProjectStructureReader({
    prisma: deps?.prisma ?? prisma,
  });
  return new ProjectLocations({
    locations: (workspaceId, projectId) =>
      structure.locations(workspaceId, projectId),
  });
}

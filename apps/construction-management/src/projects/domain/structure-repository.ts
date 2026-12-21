import type { AuditEvent } from "@/src/shared-kernel/audit";

import type { Location } from "./location";

/** A Project's Locations (CM-405). */
export type LocationRepository = {
  /** Live Locations of the Project, in their order. */
  list(workspaceId: string, projectId: string): Promise<Location[]>;
  find(
    workspaceId: string,
    projectId: string,
    id: string,
  ): Promise<Location | null>;
  /** 409 `LOCATION_NAME_IN_USE` for a live duplicate name. */
  insert(location: Location, audit: AuditEvent): Promise<void>;
  /** 409 `LOCATION_CHANGED` on a stale `updatedAt`, `LOCATION_NAME_IN_USE`. */
  update(
    location: Location,
    expectedUpdatedAt: Date,
    audit: AuditEvent,
  ): Promise<void>;
  /**
   * Stores the new positions of two Locations that swapped places; 409
   * `LOCATION_CHANGED` when either changed since it was read.
   */
  swap(
    moved: { location: Location; expectedUpdatedAt: Date },
    other: { location: Location; expectedUpdatedAt: Date },
    audit: AuditEvent,
  ): Promise<void>;
  delete(location: Location, audit: AuditEvent): Promise<void>;
};

/**
 * Whether site records point at a Location, asked before it is removed
 * (ADR CM-0013 §4). `PrismaStructureUsage` (src/composition) reads site
 * work, procurement, Tasks, Issues and Inspections, so removing a
 * referenced Location is refused (409 `LOCATION_IN_USE`).
 */
export type StructureUsage = {
  isLocationUsed(workspaceId: string, locationId: string): Promise<boolean>;
};

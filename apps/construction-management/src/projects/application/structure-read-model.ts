import type { LocationPlace } from "../domain/location";

/** A live Location in the Team Member's order. */
export type LocationView = {
  id: string;
  name: string;
  description: string | null;
  /** Null until someone tags it (ADR CM-0074). */
  place: LocationPlace | null;
  position: number;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Reads of a Project's Locations by Company and Project id, with no
 * visibility check: the projects handlers check visibility first, and the
 * composition root's `LocationResolver` (CM-403) uses `locations` to check
 * a site entry's LocationRef against its Project. Tombstones are left out.
 */
export type ProjectStructureReader = {
  /** The Project's live Locations in their order. */
  locations(workspaceId: string, projectId: string): Promise<LocationView[]>;
};

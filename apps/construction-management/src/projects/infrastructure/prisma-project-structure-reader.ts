import type { PrismaClient } from "@repo/construction-db";

import type {
  LocationView,
  ProjectStructureReader,
} from "../application/structure-read-model";
import { placeOf } from "./location-place-row";

/**
 * Reads of a Project's Locations from `construction_projects` (CM-405):
 * live rows only, in screen order.
 */
export class PrismaProjectStructureReader implements ProjectStructureReader {
  constructor(private readonly db: PrismaClient) {}

  async locations(
    workspaceId: string,
    projectId: string,
  ): Promise<LocationView[]> {
    const rows = await this.db.constructionProjectsLocation.findMany({
      where: { workspaceId, projectId, deletedAt: null },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      place: placeOf(row),
      position: row.position,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }
}

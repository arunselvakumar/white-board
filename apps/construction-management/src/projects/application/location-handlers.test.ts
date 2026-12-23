import { describe, expect, it } from "vitest";

import { DomainError } from "@/src/shared-kernel/domain-error";
import { LOCATION_PLACE } from "@/test/location-place";

import type { Location } from "../domain/location";
import type { Project } from "../domain/project";
import type {
  LocationRepository,
  StructureUsage,
} from "../domain/structure-repository";
import { LocationHandlers } from "./location-handlers";
import type { ProjectViewer } from "./project-handlers";
import type { ProjectStructureReader } from "./structure-read-model";

const OWNER: ProjectViewer = {
  workspaceId: "ws",
  userId: "owner",
  role: "owner",
  projectIds: new Set(),
};

const PROJECT_ID = "project-1";

const projects = {
  findById: (workspaceId: string, id: string) =>
    Promise.resolve(
      workspaceId === "ws" && id === PROJECT_ID ? ({} as Project) : null,
    ),
};

class MemoryLocations implements LocationRepository {
  readonly rows: Location[] = [];
  list() {
    return Promise.resolve(
      this.rows
        .filter((row) => row.deletedAt == null)
        .sort((a, b) => a.position - b.position),
    );
  }
  find(_: string, __: string, id: string) {
    return Promise.resolve(this.rows.find((row) => row.id === id) ?? null);
  }
  insert(location: Location) {
    this.rows.push(location);
    return Promise.resolve();
  }
  update() {
    return Promise.resolve();
  }
  swap() {
    return Promise.resolve();
  }
  delete() {
    return Promise.resolve();
  }
}

/** Answers "used" for the Locations the test names. */
class FakeUsage implements StructureUsage {
  locations = new Set<string>();
  isLocationUsed(_: string, id: string) {
    return Promise.resolve(this.locations.has(id));
  }
}

const reader: ProjectStructureReader = {
  locations: () => Promise.resolve([]),
};

async function codeOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
  throw new Error("Expected a DomainError");
}

describe("LocationHandlers (CM-405)", () => {
  it("adds at the end, moves by swapping and refuses deleting a used Location", async () => {
    const store = new MemoryLocations();
    const usage = new FakeUsage();
    const handlers = new LocationHandlers(projects, store, reader, usage);
    const add = (name: string) =>
      handlers.create({
        viewer: OWNER,
        projectId: PROJECT_ID,
        details: { name, place: LOCATION_PLACE },
        by: "owner",
      });
    const a = await add("Chainage 0+000");
    const b = await add("Culvert C3");
    expect([a.position, b.position]).toEqual([0, 1]);
    await handlers.move({
      viewer: OWNER,
      projectId: PROJECT_ID,
      locationId: b.id,
      direction: "up",
      by: "owner",
    });
    expect((await store.list()).map((item) => item.name)).toEqual([
      "Culvert C3",
      "Chainage 0+000",
    ]);
    // At the top, up changes nothing.
    await handlers.move({
      viewer: OWNER,
      projectId: PROJECT_ID,
      locationId: b.id,
      direction: "up",
      by: "owner",
    });
    expect((await store.list())[0]?.id).toBe(b.id);

    usage.locations.add(a.id);
    expect(
      await codeOf(() =>
        handlers.delete({
          viewer: OWNER,
          projectId: PROJECT_ID,
          locationId: a.id,
          by: "owner",
        }),
      ),
    ).toBe("LOCATION_IN_USE");
    expect(
      await codeOf(() =>
        handlers.update({
          viewer: OWNER,
          projectId: PROJECT_ID,
          locationId: a.id,
          details: { name: "X", place: LOCATION_PLACE },
          expectedUpdatedAt: new Date(0),
          by: "owner",
        }),
      ),
    ).toBe("LOCATION_CHANGED");
  });
});

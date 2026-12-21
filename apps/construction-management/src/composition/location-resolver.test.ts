import { describe, expect, it } from "vitest";

import { DomainError } from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";
import type { LocationRef } from "@/src/shared-kernel/location-ref";

import { ProjectLocations, type LocationSources } from "./location-resolver";

const WORKSPACE = "ws_1";
const PROJECT = newId();
const OTHER_PROJECT = newId();

function sourcesOf(
  projects: Map<string, { id: string; name: string }[]>,
): LocationSources {
  return {
    locations: (_, projectId) => Promise.resolve(projects.get(projectId) ?? []),
  };
}

async function failure(
  resolver: ProjectLocations,
  ref: LocationRef,
): Promise<DomainError> {
  try {
    await resolver.assertOnProject(WORKSPACE, PROJECT, ref);
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError");
}

function setup() {
  const culvert = { id: newId(), name: "Culvert C3" };
  const plaza = { id: newId(), name: "Toll plaza" };
  const resolver = new ProjectLocations(
    sourcesOf(
      new Map([
        [PROJECT, [culvert]],
        [OTHER_PROJECT, [plaza]],
      ]),
    ),
  );
  return { resolver, culvert, plaza };
}

describe("ProjectLocations.assertOnProject", () => {
  it("accepts the Project's Locations and refuses another Project's", async () => {
    const { resolver, culvert, plaza } = setup();
    await expect(
      resolver.assertOnProject(WORKSPACE, PROJECT, {
        type: "location",
        locationId: culvert.id,
      }),
    ).resolves.toBeUndefined();
    await expect(
      failure(resolver, { type: "location", locationId: plaza.id }),
    ).resolves.toMatchObject({
      code: "LOCATION_NOT_ON_PROJECT",
      details: { field: "locationId", ids: [plaza.id] },
    });
  });
});

describe("ProjectLocations.options", () => {
  it("offers the Project's Locations in order", async () => {
    const { resolver, culvert } = setup();
    expect(await resolver.options(WORKSPACE, PROJECT)).toEqual({
      locations: [culvert],
    });
  });

  it("offers nothing on an empty Project", async () => {
    const empty = new ProjectLocations(sourcesOf(new Map()));
    expect(await empty.options(WORKSPACE, PROJECT)).toEqual({ locations: [] });
  });
});

import { prisma } from "@repo/construction-db";
import { StatusCodes } from "http-status-codes";
import { describe, expect, it } from "vitest";

import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { createProjectLocations } from "@/src/composition/location-resolver";
import { DomainError } from "@/src/shared-kernel/domain-error";
import type { LocationRef } from "@/src/shared-kernel/location-ref";
import {
  addProject,
  jsonRequest,
  memberWith,
  ownerWithCompany,
} from "@/test/companies";
import { LOCATION_PLACE } from "@/test/location-place";
import { TEST_ORIGIN } from "@/test/sessions";

import { POST as deleteLocation } from "../locations/[locationId]/delete/route";
import { POST as createLocation } from "../locations/route";
import { GET as getLocationOptions } from "./route";

type Named = { id: string; name: string };
type Options = { locations: Named[] };

const BASE = `${TEST_ORIGIN}/api/construction/projects/projects`;

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function fetchOptions(cookie: string, projectId: string) {
  return getLocationOptions(
    jsonRequest(`${BASE}/${projectId}/location-options`, cookie),
    params(projectId),
  );
}

async function options(cookie: string, projectId: string): Promise<Options> {
  const response = await fetchOptions(cookie, projectId);
  expect(response.status).toBe(StatusCodes.OK);
  return json<Options>(response);
}

async function addLocation(
  cookie: string,
  projectId: string,
  name: string,
): Promise<Named> {
  const response = await createLocation(
    jsonRequest(`${BASE}/${projectId}/locations`, cookie, {
      name,
      place: LOCATION_PLACE,
    }),
    params(projectId),
  );
  expect(response.status).toBe(StatusCodes.CREATED);
  return json<Named>(response);
}

async function putOn(memberId: string, projectIds: string[]): Promise<void> {
  await prisma.constructionOrganizationTeamMemberProject.createMany({
    data: projectIds.map((projectId) => ({ memberId, projectId })),
  });
}

describe("Location options HTTP (CM-403)", () => {
  it("is 401 without a Session", async () => {
    const response = await getLocationOptions(
      new Request(
        `${BASE}/0199c0de-0000-7000-8000-000000000001/location-options`,
      ),
      params("0199c0de-0000-7000-8000-000000000001"),
    );
    expect(response.status).toBe(StatusCodes.UNAUTHORIZED);
  });

  it("offers nothing on an empty Project, whatever its Project Type", async () => {
    const owner = await ownerWithCompany();
    const building = await addProject(owner.workspaceId, owner.userId);
    expect(await options(owner.cookie, building)).toEqual({ locations: [] });
    const road = await addProject(owner.workspaceId, owner.userId);
    await prisma.constructionProjectsProject.update({
      where: { id: road },
      data: { projectType: "infrastructure" },
    });
    expect(await options(owner.cookie, road)).toEqual({ locations: [] });
  });

  it("offers a Project's Locations in order", async () => {
    const owner = await ownerWithCompany();
    const projectId = await addProject(owner.workspaceId, owner.userId);
    const culvert = await addLocation(owner.cookie, projectId, "Culvert C3");
    const toll = await addLocation(owner.cookie, projectId, "Toll plaza");
    expect(await options(owner.cookie, projectId)).toEqual({
      locations: [
        { id: culvert.id, name: "Culvert C3" },
        { id: toll.id, name: "Toll plaza" },
      ],
    });
  });

  it("follows projects.project Read and Project visibility", async () => {
    const owner = await ownerWithCompany();
    const kumari = await addProject(owner.workspaceId, owner.userId);
    const zen = await addProject(owner.workspaceId, owner.userId);
    await addLocation(owner.cookie, kumari, "Culvert C3");

    const outsider = await memberWith(owner, {
      "projects.locations": ["read"],
    });
    await putOn(outsider.memberId, [kumari]);
    const denied = await fetchOptions(outsider.cookie, kumari);
    expect(denied.status).toBe(StatusCodes.FORBIDDEN);
    expect((await json<{ code: string }>(denied)).code).toBe(
      "PERMISSION_DENIED",
    );

    const reader = await memberWith(owner, { "projects.project": ["read"] });
    await putOn(reader.memberId, [kumari]);
    expect((await options(reader.cookie, kumari)).locations).toHaveLength(1);
    const notOn = await fetchOptions(reader.cookie, zen);
    expect(notOn.status).toBe(StatusCodes.NOT_FOUND);
    expect((await json<{ code: string }>(notOn)).code).toBe(
      "PROJECT_NOT_FOUND",
    );

    const stranger = await ownerWithCompany("Other Builders");
    const theirs = await fetchOptions(stranger.cookie, kumari);
    expect(theirs.status).toBe(StatusCodes.NOT_FOUND);
    expect((await json<{ code: string }>(theirs)).code).toBe(
      "PROJECT_NOT_FOUND",
    );

    const bad = await fetchOptions(owner.cookie, "not-a-uuid");
    expect(bad.status).toBe(StatusCodes.BAD_REQUEST);
  });

  it("is listed in OpenAPI", async () => {
    const document = await json<{
      paths: Record<string, Record<string, unknown>>;
      components: { schemas: Record<string, unknown> };
    }>(getOpenApi());
    expect(
      document.paths[
        "/api/construction/projects/projects/{id}/location-options"
      ]?.["get"],
    ).toBeDefined();
    expect(
      document.components.schemas[
        "ConstructionProjectsLocationOptionsResponse"
      ],
    ).toBeDefined();
  });
});

describe("LocationResolver on Postgres (CM-403)", () => {
  async function codeOf(
    run: () => Promise<void>,
  ): Promise<{ code: string; status: string } | "ok"> {
    try {
      await run();
      return "ok";
    } catch (error) {
      if (error instanceof DomainError)
        return { code: error.code, status: error.kind };
      throw error;
    }
  }

  it("checks the Location is live and the Project's", async () => {
    const owner = await ownerWithCompany();
    const kumari = await addProject(owner.workspaceId, owner.userId);
    const zen = await addProject(owner.workspaceId, owner.userId);
    const culvert = await addLocation(owner.cookie, kumari, "Culvert C3");
    const toll = await addLocation(owner.cookie, zen, "Toll plaza");
    const resolver = createProjectLocations();
    const check = (ref: LocationRef) => () =>
      resolver.assertOnProject(owner.workspaceId, kumari, ref);

    expect(
      await codeOf(check({ type: "location", locationId: culvert.id })),
    ).toBe("ok");
    expect(
      await codeOf(check({ type: "location", locationId: toll.id })),
    ).toEqual({ code: "LOCATION_NOT_ON_PROJECT", status: "invalid" });

    // Another Company never sees this Project's rows.
    const stranger = await ownerWithCompany("Other Builders");
    expect(
      await codeOf(() =>
        resolver.assertOnProject(stranger.workspaceId, kumari, {
          type: "location",
          locationId: culvert.id,
        }),
      ),
    ).toMatchObject({ code: "LOCATION_NOT_ON_PROJECT" });

    const removed = await deleteLocation(
      jsonRequest(
        `${BASE}/${kumari}/locations/${culvert.id}/delete`,
        owner.cookie,
        {},
      ),
      { params: Promise.resolve({ id: kumari, locationId: culvert.id }) },
    );
    expect(removed.status).toBe(StatusCodes.NO_CONTENT);
    expect(
      await codeOf(check({ type: "location", locationId: culvert.id })),
    ).toMatchObject({ code: "LOCATION_NOT_ON_PROJECT" });
  });
});

import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  ConstructionProjectsLocationResponseModel,
  CreateConstructionProjectsLocationRequestModel,
  ListConstructionProjectsLocationsResponseModel,
  UpdateConstructionProjectsLocationRequestModel,
} from "@/app/api/construction/projects/projects/[id]/locations/location-models";

import { apiJson } from "./http";
import { PROJECTS_API, PROJECTS_KEY } from "./projects";

export type ProjectLocation = ConstructionProjectsLocationResponseModel;
export type LocationList = ListConstructionProjectsLocationsResponseModel;
export type LocationInput = CreateConstructionProjectsLocationRequestModel;
export type LocationUpdateInput =
  UpdateConstructionProjectsLocationRequestModel;

function projectPath(projectId: string): string {
  return `${PROJECTS_API}/${encodeURIComponent(projectId)}`;
}

/** `/api/construction/projects/projects/{id}/locations` (CM-405). */
export function locationsPath(projectId: string): string {
  return `${projectPath(projectId)}/locations`;
}

/** Under the Project keys, so a Project invalidation refreshes them too. */
export function locationsKey(projectId: string) {
  return [...PROJECTS_KEY, "locations", projectId] as const;
}

/** The Project's Locations in order. */
export function locationsQuery(projectId: string) {
  return queryOptions({
    queryKey: locationsKey(projectId),
    queryFn: () => apiJson<LocationList>(locationsPath(projectId)),
  });
}

function postJson<T>(url: string, body?: unknown): Promise<T> {
  return apiJson<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
}

/** Location commands: add, edit, move up / down and delete. */
export type LocationCommand =
  | { kind: "create"; input: LocationInput }
  | { kind: "update"; id: string; input: LocationUpdateInput }
  | { kind: "move"; id: string; direction: "up" | "down" }
  | { kind: "delete"; id: string };

export function useLocationCommand(projectId: string) {
  const queryClient = useQueryClient();
  const base = locationsPath(projectId);
  return useMutation({
    mutationFn: (
      command: LocationCommand,
    ): Promise<ProjectLocation | LocationList | undefined> => {
      if (command.kind === "create")
        return postJson<ProjectLocation>(base, command.input);
      const item = `${base}/${encodeURIComponent(command.id)}`;
      if (command.kind === "update")
        return postJson<ProjectLocation>(`${item}/update`, command.input);
      if (command.kind === "move")
        return postJson<LocationList>(`${item}/move`, {
          direction: command.direction,
        });
      return postJson<undefined>(`${item}/delete`);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: locationsKey(projectId) }),
  });
}

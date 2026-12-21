import { viewerCan } from "@/app/app/_lib/viewer-can";

/** The signed-in Team Member's flags on the Locations menu for one Project. */
export async function locationsAccess(projectId: string) {
  const [read, create, update, remove] = await Promise.all(
    (["read", "create", "update", "delete"] as const).map((flag) =>
      viewerCan("projects.locations", flag, { projectId }),
    ),
  );
  return {
    read: read === true,
    create: create === true,
    update: update === true,
    delete: remove === true,
  };
}

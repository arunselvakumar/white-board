import { z } from "zod";

import { PermissionGrantsModel } from "../../team-members/team-member-models";

/** What the caller's Role opens, for the menus (ADR CM-0059). */
export const GetConstructionOrganizationMyMenuAccessResponseModel = z.object({
  owner: z.boolean().describe("The Owner opens everything; `grants` is empty"),
  grants: PermissionGrantsModel.describe(
    "The flags the caller's Role grants per menu. An HRMS Team Member has no Projects, so Project is left out for them.",
  ),
});

export type GetConstructionOrganizationMyMenuAccessResponseModel = z.infer<
  typeof GetConstructionOrganizationMyMenuAccessResponseModel
>;

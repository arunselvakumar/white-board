import { z } from "zod";

export const USAGE_DATA_PATH = "/api/construction/organization/me/usage-data";

/** My Profile → Privacy → Share usage data (ADR CM-0081 §7). */
export const SetConstructionOrganizationMyUsageDataRequestModel = z.object({
  share: z
    .boolean()
    .describe("False: no product analytics about this User, in any Company"),
});

export type SetConstructionOrganizationMyUsageDataRequestModel = z.infer<
  typeof SetConstructionOrganizationMyUsageDataRequestModel
>;

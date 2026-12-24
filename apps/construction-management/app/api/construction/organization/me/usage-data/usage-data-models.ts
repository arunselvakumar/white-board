import { z } from "zod";

export const USAGE_DATA_PATH = "/api/construction/organization/me/usage-data";

/** My Profile → Privacy → Share usage data (ADR CM-0081 §7). */
export const SetConstructionOrganizationMyUsageDataRequestModel = z.object({
  share: z
    .boolean()
    .describe("False: no product analytics about this User, in any Company"),
});

export const GetConstructionOrganizationMyUsageDataResponseModel = z.object({
  sendPageViews: z
    .boolean()
    .describe(
      "Whether this browser may send page views now: analytics is on, the User shares usage data, and it is not White Board staff signed in as them",
    ),
});

export type GetConstructionOrganizationMyUsageDataResponseModel = z.infer<
  typeof GetConstructionOrganizationMyUsageDataResponseModel
>;
export type SetConstructionOrganizationMyUsageDataRequestModel = z.infer<
  typeof SetConstructionOrganizationMyUsageDataRequestModel
>;

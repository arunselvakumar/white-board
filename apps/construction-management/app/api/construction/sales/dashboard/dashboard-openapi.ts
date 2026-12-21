import { StatusCodes } from "http-status-codes";

import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";

import {
  GetConstructionSalesInquiryDashboardRequestModel,
  GetConstructionSalesInquiryDashboardResponseModel,
  INQUIRY_DASHBOARD_PATH,
} from "./inquiry-dashboard-models";

/** Sales dashboard models. */
export const salesDashboardOpenApiComponents: OpenApiComponents = {
  GetConstructionSalesInquiryDashboardResponseModel,
};

/** Sales dashboard operations. */
export const salesDashboardOpenApiOperations: OpenApiOperation[] = [
  {
    method: "get",
    path: INQUIRY_DASHBOARD_PATH,
    summary:
      "The Project Dashboard's Inquiry section: totals, funnel, lead sources, sales team and Call Activity",
    tags: ["Construction · Sales"],
    query: GetConstructionSalesInquiryDashboardRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The Inquiry section",
    successSchema: GetConstructionSalesInquiryDashboardResponseModel,
    errors: [
      StatusCodes.BAD_REQUEST,
      StatusCodes.UNAUTHORIZED,
      StatusCodes.FORBIDDEN,
      StatusCodes.NOT_FOUND,
    ],
  },
];

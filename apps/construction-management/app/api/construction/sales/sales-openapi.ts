import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";

import {
  salesAccessOpenApiComponents,
  salesAccessOpenApiOperations,
} from "./access/access-openapi";
import {
  salesDashboardOpenApiComponents,
  salesDashboardOpenApiOperations,
} from "./dashboard/dashboard-openapi";
import {
  salesInquiryOpenApiComponents,
  salesInquiryOpenApiOperations,
} from "./inquiries/inquiries-openapi";
import {
  salesSettingsOpenApiComponents,
  salesSettingsOpenApiOperations,
} from "./settings/settings-openapi";

/** Every sales model; each area owns its own file. */
export const salesOpenApiComponents: OpenApiComponents = {
  ...salesAccessOpenApiComponents,
  ...salesSettingsOpenApiComponents,
  ...salesInquiryOpenApiComponents,
  ...salesDashboardOpenApiComponents,
};

/** Every sales operation. */
export const salesOpenApiOperations: OpenApiOperation[] = [
  ...salesAccessOpenApiOperations,
  ...salesSettingsOpenApiOperations,
  ...salesInquiryOpenApiOperations,
  ...salesDashboardOpenApiOperations,
];

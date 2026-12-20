import { queryOptions } from "@tanstack/react-query";

import type { GetConstructionOrganizationMyMenuAccessResponseModel } from "@/app/api/construction/organization/me/menu-access/get-my-menu-access-response-model";

import { apiJson } from "./http";

/** What the caller's Role opens in the menus (ADR CM-0059). */
export const menuAccessQuery = queryOptions({
  queryKey: ["organization", "me", "menu-access"],
  queryFn: () =>
    apiJson<GetConstructionOrganizationMyMenuAccessResponseModel>(
      "/api/construction/organization/me/menu-access",
    ),
});

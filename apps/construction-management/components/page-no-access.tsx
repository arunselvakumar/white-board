"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { NoAccess } from "@/components/no-access";
import { isPermissionDenied } from "@/src/queries/http";
import { menuAccessQuery } from "@/src/queries/menu-access";

/**
 * Shown with a page whose read the Role refused (ADR CM-0059). The menu
 * offered the page, so the Role may have changed since: the menus read it
 * again. The refusal is forgotten too, so opening the page later asks the
 * server rather than repeating it.
 */
export function ForgetDeniedReads() {
  const queryClient = useQueryClient();
  useEffect(() => {
    queryClient.removeQueries({
      predicate: (query) => isPermissionDenied(query.state.error),
    });
    void queryClient.invalidateQueries({ queryKey: menuAccessQuery.queryKey });
  }, [queryClient]);
  return null;
}

/** A page whose read the Role refused. */
export function PageNoAccess() {
  return (
    <>
      <ForgetDeniedReads />
      <NoAccess />
    </>
  );
}

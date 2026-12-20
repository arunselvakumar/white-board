import type { Metadata } from "next";

import { HomeMenu } from "@/app/app/_components/app-shell/home-menu";
import { read, opens } from "@/lib/menu-access";

import { viewerHomePath } from "./_lib/viewer-home";
import { viewerMenu } from "./_lib/viewer-menu";

export const metadata: Metadata = { title: "Main menu" };

/**
 * Home (ADR CM-0039): the main menu on one page. The sidebar layout opens
 * the Dashboard instead, or the viewer's home when their Role does not
 * open it or they are an HRMS Team Member.
 */
export default async function AppHome() {
  const { access, memberType } = await viewerMenu();
  const dashboard =
    memberType !== "hrms" && opens(access, read("reporting.project_dashboard"));
  return (
    <HomeMenu
      sidebarHome={dashboard ? "/app/dashboard" : await viewerHomePath()}
    />
  );
}

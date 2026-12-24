import type { Metadata } from "next";

import { HomeMenu } from "@/app/app/_components/app-shell/home-menu";

import { viewerHomePath } from "./_lib/viewer-home";

export const metadata: Metadata = { title: "Main menu" };

/**
 * Home (ADR CM-0039): the main menu on one page. The sidebar layout opens
 * the viewer's home instead.
 */
export default async function AppHome() {
  return <HomeMenu sidebarHome={await viewerHomePath()} />;
}

import {
  Briefcase,
  Building2,
  LayoutDashboard,
  Library,
  Network,
  Rss,
  Settings,
  type LucideIcon,
} from "lucide-react";

import type { AppNavHref } from "@/lib/app-nav";

export const APP_NAV_ICONS: Record<AppNavHref, LucideIcon> = {
  "/app/feed": Rss,
  // The Company Dashboard uses the Project Dashboard's icon; Workspace has
  // a briefcase so the two grids do not look alike.
  "/app/dashboard": LayoutDashboard,
  "/app/projects": Building2,
  // Departments (ADR CM-0046): Human Resources and Marketing.
  "/app/departments": Network,
  "/app/workspace": Briefcase,
  "/app/masters": Library,
  "/app/settings": Settings,
};

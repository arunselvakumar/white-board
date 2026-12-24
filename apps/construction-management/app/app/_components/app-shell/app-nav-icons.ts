import {
  Briefcase,
  Building2,
  Library,
  Network,
  Rss,
  Settings,
  type LucideIcon,
} from "lucide-react";

import type { AppNavHref } from "@/lib/app-nav";

export const APP_NAV_ICONS: Record<AppNavHref, LucideIcon> = {
  "/app/feed": Rss,
  "/app/projects": Building2,
  // Departments (ADR CM-0046): Human Resources and Marketing.
  "/app/departments": Network,
  "/app/workspace": Briefcase,
  "/app/masters": Library,
  "/app/settings": Settings,
};

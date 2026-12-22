import type { EmptyStateTone } from "@repo/ui/components/empty-state";
import type { Icon } from "@phosphor-icons/react";
import {
  HammerIcon,
  StorefrontIcon,
  TruckIcon,
} from "@phosphor-icons/react/ssr";

import type { ResourceSection } from "@/src/queries/project-resources";
import { type AppHref, pageHref } from "@/lib/page-href";

export type ResourceSectionInfo = {
  key: ResourceSection;
  title: string;
  singular: string;
  /** Under the tabs. */
  description: string;
  /** What the search matches: the name and the row's second line. */
  searchPlaceholder: string;
  /** The page where this kind of party is added. */
  addPath: AppHref;
  /** The main-menu area that page is in, for the empty states. */
  area: string;
  /** The page of one of them, which a row opens (ADR CM-0044 §1). */
  pagePath: (id: string) => AppHref;
  /** Phosphor, for the empty states. */
  icon: Icon;
  tone: EmptyStateTone;
};

/** The party tabs of a Project's Teams, in screen order (ADR CM-0062 §1, CM-0067). */
export const RESOURCE_SECTIONS: readonly ResourceSectionInfo[] = [
  {
    key: "contractors",
    title: "Contractors",
    singular: "Contractor",
    description: "Parties that execute work on this Project.",
    searchPlaceholder: "Search name or contact person",
    addPath: "/app/masters/contractors/new",
    pagePath: (id) => pageHref("/app/masters/contractors/[id]", { id }),
    area: "Masters",
    icon: HammerIcon,
    tone: "orange",
  },
  {
    key: "suppliers",
    title: "Suppliers",
    singular: "Supplier",
    description: "Parties that sell material for this Project.",
    searchPlaceholder: "Search name or contact person",
    addPath: "/app/masters/suppliers/new",
    pagePath: (id) => pageHref("/app/masters/suppliers/[id]", { id }),
    area: "Masters",
    icon: TruckIcon,
    tone: "orange",
  },
  {
    key: "vendors",
    title: "Vendors",
    singular: "Vendor",
    description:
      "Labour gangs on this Project; they appear on its attendance screen.",
    searchPlaceholder: "Search name or mobile",
    addPath: "/app/staff/vendors/new",
    pagePath: (id) => pageHref("/app/staff/vendors/[id]", { id }),
    area: "Human Resources",
    icon: StorefrontIcon,
    tone: "orange",
  },
];

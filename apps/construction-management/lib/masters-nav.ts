import {
  CircleAlert,
  Tag,
  Landmark,
  Tags,
  UserRoundPlus,
  FileText,
  Files,
  FolderTree,
  Package,
  Ruler,
  Fence,
  Hammer,
  HardHat,
  Layers,
  Tractor,
  Truck,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { read, type MenuNeed } from "@/lib/menu-access";
import type { AppHref } from "@/lib/page-href";

export type MastersSection = {
  href: AppHref;
  /** Sidebar label; short enough for the submenu. */
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** What its list needs (ADR CM-0059). */
  needs: MenuNeed;
};

export type MastersGroup = {
  label: string;
  sections: readonly MastersSection[];
};

/**
 * The Company's lists under Masters, grouped the way the sidebar
 * submenu and the Masters page show them. Each milestone adds its masters to
 * a group (or a new group) here; nothing else needs to change.
 */
export const MASTERS_GROUPS: readonly MastersGroup[] = [
  {
    label: "Parties",
    sections: [
      {
        href: "/app/masters/contractors",
        needs: read("masters.contractors"),
        label: "Contractors",
        title: "Contractors",
        description: "Parties that execute work, and their Projects.",
        icon: Hammer,
      },
      {
        href: "/app/masters/suppliers",
        needs: read("masters.suppliers"),
        label: "Suppliers",
        title: "Suppliers",
        description: "Parties you buy material from, and their Projects.",
        icon: Truck,
      },
      {
        href: "/app/masters/other-parties",
        needs: read("masters.other_parties"),
        label: "Other Parties",
        title: "Other Parties",
        description:
          "Anyone else you buy from or bill: landlords, consultants, buyers.",
        icon: UserRoundPlus,
      },
    ],
  },
  {
    label: "Accounts",
    sections: [
      {
        href: "/app/masters/bank-accounts",
        needs: read("masters.bank_accounts"),
        label: "Company's Bank A/C",
        title: "Company's Bank A/C",
        description:
          "Company cash and bank accounts, their opening balances and the primary one.",
        icon: Landmark,
      },
      {
        href: "/app/masters/payment-categories",
        needs: read("masters.payment_categories"),
        label: "Payment Categories",
        title: "Payment Categories",
        description:
          "What money is spent on: fuel, rent, conveyance, and your own.",
        icon: Tags,
      },
    ],
  },
  {
    label: "Materials",
    sections: [
      {
        href: "/app/masters/materials",
        needs: read("masters.materials"),
        label: "Materials",
        title: "Materials",
        description:
          "What you buy and stock: unit, category, rate, GST, HSN and minimum stock.",
        icon: Package,
      },
      {
        href: "/app/masters/material-categories",
        needs: read("masters.material_categories"),
        label: "Material Categories",
        title: "Material Categories",
        description:
          "Groups of Materials, one level deep: Civil Work Materials › Cement.",
        icon: FolderTree,
      },
      {
        href: "/app/masters/measurement-units",
        needs: read("masters.units"),
        label: "Measurement Units",
        title: "Measurement Units",
        description: "Units Materials are counted in: Bag, kg, cum, sqft…",
        icon: Ruler,
      },
      {
        href: "/app/masters/terms-conditions",
        needs: read("masters.terms_conditions"),
        label: "Terms & Conditions",
        title: "Terms & Conditions",
        description: "Reusable terms you pick on Purchase Orders.",
        icon: FileText,
      },
      {
        href: "/app/masters/quotations",
        needs: read("masters.quotations"),
        label: "View Quotations",
        title: "View Quotations",
        description:
          "Every quotation file your Contractors and Suppliers gave.",
        icon: Files,
      },
    ],
  },
  {
    label: "Work",
    sections: [
      {
        href: "/app/masters/work-types",
        needs: read("masters.work_types"),
        label: "Work Types",
        title: "Work Types",
        description: "What a crew does, and the materials it uses.",
        icon: Layers,
      },
      {
        href: "/app/masters/equipments",
        needs: read("masters.equipments"),
        label: "Equipments",
        title: "Equipments",
        description:
          "Owned and rented plant: where it is, maintenance and hire rates.",
        icon: Tractor,
      },
    ],
  },
  {
    // Labour Categories left Human Resources for Masters (ADR CM-0035).
    label: "Labour",
    sections: [
      {
        href: "/app/masters/labour-categories",
        needs: read("masters.labour_categories"),
        label: "Categories",
        title: "Labour Categories",
        description:
          "Trades Employees and a Vendor's headcount are booked under.",
        icon: HardHat,
      },
    ],
  },
  {
    label: "Tasks & Issues",
    sections: [
      {
        href: "/app/masters/issue-categories",
        needs: read("masters.issue_categories"),
        label: "Issue Categories",
        title: "Issue Categories",
        description:
          "What an issue or snag is about: Quality, Safety, Design, RFI…",
        icon: CircleAlert,
      },
      {
        href: "/app/masters/tags",
        needs: read("masters.tags"),
        label: "Tags",
        title: "Tags",
        description: "Labels you put on Tasks to find and filter them.",
        icon: Tag,
      },
    ],
  },
  {
    label: "Projects",
    sections: [
      {
        href: "/app/masters/amenities",
        needs: read("masters.amenities"),
        label: "Amenities",
        title: "Amenities",
        description:
          "Facilities a Project offers, like a pool or club house, and the Projects that have them.",
        icon: Waves,
      },
      {
        href: "/app/masters/common-developments",
        needs: read("masters.common_developments"),
        label: "Common Developments",
        title: "Common Developments",
        description:
          "Shared site works, like the compound wall or internal roads, and their Projects.",
        icon: Fence,
      },
    ],
  },
];

/** Every Masters section, in sidebar order. */
export const MASTERS_SECTIONS: readonly MastersSection[] =
  MASTERS_GROUPS.flatMap((group) => group.sections);

/** The section a Masters path belongs to (its page or anything under it). */
export function activeMastersSection(
  pathname: string,
): MastersSection | undefined {
  return MASTERS_SECTIONS.find(
    (section) =>
      pathname === section.href || pathname.startsWith(`${section.href}/`),
  );
}

import {
  Building2,
  CalendarClock,
  DatabaseBackup,
  ClipboardCheck,
  Hash,
  MapPinned,
  type LucideIcon,
} from "lucide-react";
import { read, type MenuNeed } from "@/lib/menu-access";
import type { AppHref } from "@/lib/page-href";

/** The Company rules under Settings → Advanced Settings (`modules/12`). */
export const SETTINGS_SECTIONS: readonly {
  href: AppHref;
  title: string;
  description: string;
  icon: LucideIcon;
  needs: MenuNeed;
}[] = [
  {
    href: "/app/settings/sequence-ids",
    needs: read("organization.settings"),
    title: "Sequence IDs",
    description:
      "How PR, PO, GRN and other document numbers look, e.g. PR/26-27/00001.",
    icon: Hash,
  },
  {
    href: "/app/settings/backdated-entry",
    needs: read("organization.settings"),
    title: "Back-dated Entry",
    description:
      "How far back your team may create or edit entries, and the Financial Closing Date.",
    icon: CalendarClock,
  },
  {
    href: "/app/settings/billing-addresses",
    needs: read("organization.settings"),
    title: "Billing addresses",
    description:
      "The addresses and GSTINs your Purchase Orders bill from, and the default.",
    icon: MapPinned,
  },
  {
    href: "/app/settings/grn-fields",
    needs: read("organization.settings"),
    title: "GRN fields",
    description:
      "Which optional invoice and delivery fields a Goods Receipt shows and prints.",
    icon: ClipboardCheck,
  },
  {
    href: "/app/settings/company",
    needs: "owner",
    title: "Company",
    description:
      "Transfer ownership to another Team Member, or delete the Company. Owner only.",
    icon: Building2,
  },
  {
    href: "/app/settings/backup",
    needs: "owner",
    title: "Backup & export",
    description:
      "A full backup of every Project, master record and setting, as a ZIP. Owner only.",
    icon: DatabaseBackup,
  },
];

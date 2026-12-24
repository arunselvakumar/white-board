import { maskFromLetters } from "./flags";

/** Permission Matrix categories, in the order the matrix shows them. */
export const MENU_CATEGORIES = [
  { key: "project_management", label: "Project Management" },
  // Company-level business development, in main-menu order (ADR CM-0040).
  { key: "marketing", label: "Marketing" },
  { key: "payment_accounting", label: "Payment & Accounting" },
  { key: "materials", label: "Materials" },
  { key: "master_records", label: "Master records" },
  { key: "central_store", label: "Central store" },
  // Staff, Roles, Employees and Vendors (ADR CM-0034, CM-0035, CM-0055).
  { key: "human_resources", label: "Human Resources" },
  // Attendance, leave and salary; the keys stay `hrms.*` (ADR CM-0072).
  { key: "hrms", label: "Attendance, leave and salary" },
  { key: "others", label: "Others" },
] as const;

export type MenuCategory = (typeof MENU_CATEGORIES)[number]["key"];

type MenuDefinition = {
  /** `<context>.<menu>`; stable, stored in grants. */
  key: string;
  label: string;
  category: MenuCategory;
  /** The flags this menu supports, as flag letters (`CRUDAPNO`). */
  letters: string;
  /** Project-level menus also need the Team Member on the Project. */
  projectScoped: boolean;
};

/**
 * Every menu of the Permission Matrix (`modules/01` "Full menu matrix"), keyed by
 * the context that will own it (ADR CM-0003). Only these cells can be
 * granted; the UI reads the same list.
 */
const DEFINITIONS = [
  // Company-level, but it lists the Activity of the member's Projects, so it
  // also needs Project View (ADR CM-0080 §2).
  ["reporting.feed", "Feed", "project_management", "R", false],
  // Project Management: project-level menus.
  ["projects.project", "Project", "project_management", "CRUDF", true],
  ["projects.locations", "Locations", "project_management", "CRUD", true],
  [
    "site_work.daily_worksheet",
    "Daily Worksheet",
    "project_management",
    "CRUDAJPNO",
    true,
  ],
  [
    "projects.drawings",
    "Project Drawings",
    "project_management",
    "CRUDN",
    true,
  ],
  [
    "projects.testing_reports",
    "Testing Reports",
    "project_management",
    "CRUD",
    true,
  ],
  ["tracking.tasks", "Task", "project_management", "CRUDAJPNVOF", true],
  [
    "tracking.issues",
    "Issues and snags",
    "project_management",
    "CRUDAJPNVO",
    true,
  ],
  [
    "tracking.inspection_requests",
    "Inspection Request",
    "project_management",
    "CRUDAJPNO",
    true,
  ],
  ["reporting.project_reports", "Reports", "project_management", "RP", true],
  ["labour.attendance", "Attendance", "project_management", "CRUDPO", true],
  // A Project's Employees; the key stays (ADR CM-0055 §5).
  ["labour.labour", "Employees", "project_management", "CRUDPTOF", true],
  ["labour.vendor", "Vendor", "project_management", "CRUDPOF", true],
  ["sales.inquiries", "Inquiry", "project_management", "CRUDPNVO", true],
  ["projects.gallery", "Gallery", "project_management", "R", true],
  ["reporting.project_dashboard", "Dashboard", "project_management", "R", true],
  [
    "site_work.progress_reports",
    "Progress Report",
    "project_management",
    "CRDNF",
    true,
  ],
  [
    "site_work.equipment_usage",
    "Equipment Usage",
    "project_management",
    "CRUDAJPNOF",
    true,
  ],
  // Site Diary and the Hindrance register (ADR CM-0016 §13, §14).
  ["site_work.site_diary", "Site Diary", "project_management", "CRUDP", true],
  [
    "site_work.hindrances",
    "Hindrance Register",
    "project_management",
    "CRUDPO",
    true,
  ],
  // Marketing: Company-level, no Project (ADR CM-0040 §2).
  ["marketing.dashboard", "Dashboard", "marketing", "RV", false],
  ["marketing.visits", "Visits", "marketing", "CRUDVEO", false],
  ["marketing.follow_ups", "Follow-ups", "marketing", "CRUDVN", false],
  ["marketing.companies", "Companies", "marketing", "CRUDVTEI", false],
  ["marketing.team", "Team", "marketing", "RU", false],
  // Payment & Accounting.
  [
    "finance.central_payment",
    "Central payment",
    "payment_accounting",
    "R",
    false,
  ],
  ["finance.payments", "Payments", "payment_accounting", "R", true],
  [
    "finance.transactions",
    "Transactions",
    "payment_accounting",
    "CRUDAJPNO",
    true,
  ],
  ["finance.parties", "Parties", "payment_accounting", "CRUDAJEPNO", true],
  [
    "finance.petty_cash",
    "Petty Cash",
    "payment_accounting",
    "CRUDAJPNVO",
    true,
  ],
  // A Project's spend with no party bill (ADR CM-0017 §10); legacy had no menu.
  [
    "finance.other_expenses",
    "Other Expenses",
    "payment_accounting",
    "CRUDAJPO",
    true,
  ],
  // Materials.
  ["procurement.manage_materials", "Manage Materials", "materials", "R", true],
  [
    "procurement.current_inventory",
    "Current Inventory",
    "materials",
    "CRUDPNO",
    true,
  ],
  [
    "procurement.purchase_requests",
    "Purchase Request",
    "materials",
    "CRUDAJPNO",
    true,
  ],
  [
    "procurement.purchase_orders",
    "Purchase Order",
    "materials",
    "CRUDAJPNO",
    true,
  ],
  [
    "procurement.material_received",
    "Material Received",
    "materials",
    "CRUDPNVOF",
    true,
  ],
  [
    "procurement.material_transfers",
    "Material Transfer",
    "materials",
    "CRUDAJPNO",
    true,
  ],
  [
    "procurement.central_inventory",
    "Central Inventory",
    "materials",
    "RP",
    false,
  ],
  // Master records. Role Management, Employees and Vendors sit in the
  // Human Resources category, like the sidebar (ADR CM-0034); Labour
  // Categories went back to Masters with the sidebar (ADR CM-0035).
  ["masters.contractors", "Contractors", "master_records", "CRUD", false],
  ["masters.suppliers", "Supplier", "master_records", "CRUD", false],
  ["masters.equipments", "Equipments", "master_records", "CRUDPNTOF", false],
  ["organization.settings", "Setting", "master_records", "CRUD", false],
  [
    "masters.material_categories",
    "Material Categories",
    "master_records",
    "CRUD",
    false,
  ],
  ["masters.materials", "Materials", "master_records", "CRUDF", false],
  [
    "masters.terms_conditions",
    "Terms & Conditions",
    "master_records",
    "CRUD",
    false,
  ],
  [
    "masters.bank_accounts",
    "Company's Bank A/C",
    "master_records",
    "CRUDPO",
    false,
  ],
  ["masters.units", "Add Measurement Unit", "master_records", "CRUD", false],
  ["masters.quotations", "View Quotations", "master_records", "R", false],
  ["masters.work_types", "Work Type", "master_records", "CRUD", false],
  [
    "masters.labour_categories",
    "Labour Categories",
    "master_records",
    "CRUD",
    false,
  ],
  [
    "masters.payment_categories",
    "Payment Categories",
    "master_records",
    "CRUD",
    false,
  ],
  [
    "masters.issue_categories",
    "Issue Categories",
    "master_records",
    "CRUD",
    false,
  ],
  // Tags on Tasks (ADR CM-0019 §1); legacy had no menu.
  ["masters.tags", "Tags", "master_records", "CRUD", false],
  ["masters.other_parties", "Other Party", "master_records", "CRUD", false],
  // Central store.
  [
    "procurement.central_store",
    "Central store",
    "central_store",
    "CRUD",
    false,
  ],
  [
    "procurement.material_requests",
    "Central Store (MR)",
    "central_store",
    "CRUDAPNO",
    false,
  ],
  [
    "procurement.delivery_notes",
    "Delivery Note",
    "central_store",
    "CRUDAPNO",
    false,
  ],
  // Human Resources, Staff: behind the department's switch (ADR CM-0072).
  // The Employees record; the key stays (ADR CM-0055 §5).
  [
    "masters.labours",
    "Employees and Grades",
    "human_resources",
    "CRUDF",
    false,
  ],
  ["masters.vendors", "Vendors", "human_resources", "CRUDF", false],
  // Role Management (ADR CM-0030): the Roles Team Members are given.
  ["organization.roles", "Role Management", "human_resources", "CRUD", false],
  // With Office Staff gone, this opens Role Management for reading (beside
  // `organization.roles`) and the Team Members backup; it keeps its key so no
  // Role changes (ADR CM-0062 §1).
  [
    "organization.team_members",
    "Team Members (sign-ins)",
    "human_resources",
    "CRUDF",
    false,
  ],
  // Human Resources, attendance, leave and salary.
  ["hrms.hrms", "Dashboard", "hrms", "R", false],
  ["hrms.attendance", "Attendance", "hrms", "CRUDAJENVO", false],
  ["hrms.leaves", "Leave", "hrms", "CRUDAJNVO", false],
  ["hrms.salaries", "Salary", "hrms", "CRUDAJENVOF", false],
  ["hrms.holidays", "Holidays", "hrms", "CRUDN", false],
  ["hrms.shifts", "Shifts", "hrms", "CRUDAEINV", false],
  ["hrms.leave_structures", "Leave Structure", "hrms", "CRUD", false],
  ["hrms.salary_structures", "Salary Structure", "hrms", "CRUD", false],
  ["hrms.employees", "Employee Salary Set-up", "hrms", "CRUF", false],
  ["hrms.settings", "Settings", "hrms", "CRUD", false],
  // Others.
  ["reporting.central_reports", "Central Reports", "others", "R", false],
  // Manage Departments (ADR CM-0049): the Company's list of departments.
  ["organization.departments", "Manage Departments", "others", "CRUD", false],
] as const satisfies readonly (readonly [
  string,
  string,
  MenuCategory,
  string,
  boolean,
])[];

export type MenuKey = (typeof DEFINITIONS)[number][0];

export type Menu = Omit<MenuDefinition, "key"> & {
  key: MenuKey;
  /** Mask of the flags this menu supports. */
  supported: number;
};

export const MENUS: readonly Menu[] = DEFINITIONS.map(
  ([key, label, category, letters, projectScoped]) => ({
    key,
    label,
    category,
    letters,
    projectScoped,
    supported: maskFromLetters(letters),
  }),
);

const BY_KEY = new Map<string, Menu>(MENUS.map((menu) => [menu.key, menu]));

export function menuByKey(key: string): Menu | null {
  return BY_KEY.get(key) ?? null;
}

export function isMenuKey(value: string): value is MenuKey {
  return BY_KEY.has(value);
}

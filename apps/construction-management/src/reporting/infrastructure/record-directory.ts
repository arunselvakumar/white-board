import { Prisma } from "@repo/construction-db";

/**
 * Where the feeds find each kind of record (ADR CM-0080 §3): its table, what
 * it is called and the Project it is on, as SQL over the row `r`. Reporting
 * is a read model: it reads other contexts' tables by Company and id and
 * never writes to them (ADR CM-0021 §4). Keyed as `RECORD_KINDS`; a kind
 * with no row to name (the Company's settings) is left out.
 */
type RecordTable = {
  table: string;
  name: string;
  /** Null for a record on no one Project. */
  project: string | null;
  /** False for a table whose rows are never tombstoned. */
  tombstones: boolean;
  /** The Team Member it is about, when it is about one. */
  member?: string;
};

const PROJECT = "r.project_id";
const AT_PROJECT =
  "CASE WHEN r.location_kind = 'project' THEN r.location_id END";
/** Another row's column, by its id on `r`. */
const other = (column: string, table: string, id: string) =>
  `(SELECT o.${column} FROM ${table} o WHERE o.id = r.${id})`;
const MEMBER_NAME = other(
  "name",
  "construction_organization.team_members",
  "member_id",
);
const MATERIAL_NAME = other(
  "name",
  "construction_masters.materials",
  "material_id",
);
const MARKETED_COMPANY = other(
  "name",
  "construction_marketing.prospect_companies",
  "prospect_company_id",
);
const day = (column: string) => `to_char(r.${column}, 'FMDD Mon YYYY')`;

const row = (
  table: string,
  name: string,
  project: string | null = null,
  tombstones = true,
): RecordTable => ({ table, name, project, tombstones });

const PROJECT_ROW = row("construction_projects.projects", "r.name", "r.id");
const MEMBER_ROW: RecordTable = {
  ...row("construction_organization.team_members", "r.name"),
  member: "r.id",
};
/** Kept under an id of its own, about one Team Member. */
const ofMember = (table: string, tombstones = true): RecordTable => ({
  ...row(table, MEMBER_NAME, null, tombstones),
  member: "r.member_id",
});

export const RECORD_TABLES: Readonly<Record<string, RecordTable>> = {
  project: PROJECT_ROW,
  // Kept per Project, under the Project's id.
  worksheet_settings: PROJECT_ROW,
  equipment_sheet_settings: PROJECT_ROW,
  location: row("construction_projects.locations", "r.name", PROJECT),
  drawing: row("construction_projects.drawings", "r.name", PROJECT),
  drawing_album: row("construction_projects.drawing_albums", "r.name", PROJECT),
  testing_item: row("construction_projects.testing_items", "r.name", PROJECT),
  testing_report: row(
    "construction_projects.testing_reports",
    "r.name",
    PROJECT,
  ),

  worksheet: row("construction_site_work.worksheets", "r.number", PROJECT),
  equipment: row("construction_site_work.equipment", "r.name"),
  equipment_sheet: row(
    "construction_site_work.equipment_usage_sheets",
    "r.number",
    PROJECT,
  ),
  hindrance: row("construction_site_work.hindrances", "r.number", PROJECT),
  site_diary: row(
    "construction_site_work.site_diaries",
    day("diary_date"),
    PROJECT,
  ),
  progress_report_number: row(
    "construction_site_work.progress_report_numbers",
    "r.number",
    PROJECT,
    false,
  ),

  task: row("construction_tracking.tasks", "r.name", PROJECT),
  issue: row("construction_tracking.issues", "r.number", PROJECT),
  inspection: row("construction_tracking.inspections", "r.number", PROJECT),

  purchase_request: row(
    "construction_procurement.purchase_requests",
    "r.number",
    PROJECT,
  ),
  purchase_order: row(
    "construction_procurement.purchase_orders",
    "r.number",
    AT_PROJECT,
  ),
  goods_receipt: row(
    "construction_procurement.goods_receipts",
    "r.number",
    AT_PROJECT,
  ),
  material_transfer: row(
    "construction_procurement.material_transfers",
    "r.number",
    // Between two Projects it is shown at the one that receives it.
    "CASE WHEN r.to_kind = 'project' THEN r.to_id WHEN r.from_kind = 'project' THEN r.from_id END",
  ),
  material_request: row(
    "construction_procurement.material_requests",
    "r.number",
    PROJECT,
  ),
  delivery_note: row(
    "construction_procurement.delivery_notes",
    "r.number",
    PROJECT,
  ),
  store: row("construction_procurement.stores", "r.name"),
  stock_movement: row(
    "construction_procurement.stock_movements",
    MATERIAL_NAME,
    AT_PROJECT,
  ),
  // Kept per place, under the Project's or the Store's id.
  stock_location: row(
    `(SELECT id, workspace_id, name, deleted_at, id AS project_id
        FROM construction_projects.projects
      UNION ALL
      SELECT id, workspace_id, name, deleted_at, NULL::uuid
        FROM construction_procurement.stores)`,
    "r.name",
    PROJECT,
  ),
  // Kept per Material at a place, under the Material's id.
  stock_setting: row("construction_masters.materials", "r.name"),

  account: row("construction_finance.accounts", "r.name"),
  account_transfer: row(
    "construction_finance.account_transfers",
    "r.number",
    PROJECT,
  ),
  transaction: row("construction_finance.transactions", "r.number", PROJECT),
  petty_cash_voucher: row(
    "construction_finance.petty_cash_vouchers",
    "r.number",
    PROJECT,
  ),
  other_expense: row(
    "construction_finance.other_expenses",
    "r.number",
    PROJECT,
  ),
  invoice: row("construction_finance.invoices", "r.invoice_number", PROJECT),
  settlement: row(
    "construction_finance.settlements",
    other("invoice_number", "construction_finance.invoices", "invoice_id"),
    other("project_id", "construction_finance.invoices", "invoice_id"),
  ),
  party_payment: row(
    "construction_finance.party_payments",
    "r.number",
    PROJECT,
  ),
  party_opening: row(
    "construction_finance.party_openings",
    `COALESCE(${other("name", "construction_masters.contractors", "party_id")}, ${other("name", "construction_masters.suppliers", "party_id")}, ${other("name", "construction_finance.other_parties", "party_id")})`,
    PROJECT,
  ),
  wage_payment: row(
    "construction_labour.wage_payments",
    `COALESCE(${other("name", "construction_labour.employees", "party_id")}, ${other("name", "construction_labour.vendors", "party_id")})`,
    PROJECT,
  ),

  inquiry: row("construction_sales.inquiries", "r.name", PROJECT),
  inquiry_task: row(
    "construction_sales.inquiry_tasks",
    "r.title",
    other("project_id", "construction_sales.inquiries", "inquiry_id"),
  ),
  sales_funnel_stage: row(
    "construction_sales.funnel_stages",
    "r.name",
    PROJECT,
  ),
  sales_lead_source: row("construction_sales.lead_sources", "r.name", PROJECT),
  sales_lost_reason: row("construction_sales.lost_reasons", "r.name", PROJECT),

  employee: {
    ...row("construction_labour.employees", "r.name"),
    member: "r.team_member_id",
  },
  vendor: row("construction_labour.vendors", "r.name"),
  grade: row("construction_labour.grades", "r.name"),
  role: row("construction_organization.roles", "r.name"),
  department: row("construction_organization.departments", "r.name"),
  team_member: MEMBER_ROW,
  labour_attendance: row(
    "construction_labour.employee_attendance",
    other("name", "construction_labour.employees", "employee_id"),
    PROJECT,
  ),
  vendor_attendance: row(
    "construction_labour.vendor_attendance",
    other("name", "construction_labour.vendors", "vendor_id"),
    PROJECT,
  ),
  hrms_attendance_entry: ofMember("construction_hrms.attendance_entries"),
  hrms_branch: row("construction_hrms.branches", "r.name", PROJECT),
  hrms_holiday: row("construction_hrms.holidays", "r.name"),
  hrms_shift_template: row("construction_hrms.shift_templates", "r.name"),
  hrms_rotation_template: row("construction_hrms.rotation_templates", "r.name"),
  hrms_shift_assignment: ofMember("construction_hrms.shift_assignments"),
  leave_request: ofMember("construction_hrms.leave_requests", false),
  // Kept per Team Member, under their id.
  leave_balance: MEMBER_ROW,
  leave_type: row("construction_hrms.leave_types", "r.name"),
  leave_structure: row("construction_hrms.leave_structures", "r.name"),
  leave_structure_assignment: ofMember(
    "construction_hrms.leave_structure_assignments",
  ),
  employee_salary_config: ofMember("construction_hrms.employee_salary_configs"),
  salary_structure: row("construction_hrms.salary_structures", "r.name"),
  salary_slip: ofMember("construction_hrms.salary_slips"),
  salary_advance: ofMember("construction_hrms.salary_advances"),

  prospect_company: row("construction_marketing.prospect_companies", "r.name"),
  marketing_visit: row(
    "construction_marketing.visits",
    `concat_ws(' · ', r.number, ${MARKETED_COMPANY})`,
  ),
  // Kept per Marketing Person, under their Team Member id.
  marketing_visit_target: MEMBER_ROW,
  marketing_follow_up: row(
    "construction_marketing.follow_ups",
    MARKETED_COMPANY,
  ),

  contractor: row("construction_masters.contractors", "r.name"),
  supplier: row("construction_masters.suppliers", "r.name"),
  other_party: row("construction_finance.other_parties", "r.name"),
  material: row("construction_masters.materials", "r.name"),
  material_category: row("construction_masters.material_categories", "r.name"),
  measurement_unit: row("construction_masters.measurement_units", "r.name"),
  work_type: row("construction_masters.work_types", "r.name"),
  labour_category: row("construction_masters.labour_categories", "r.name"),
  payment_category: row("construction_finance.payment_categories", "r.name"),
  issue_category: row("construction_masters.issue_categories", "r.name"),
  tag: row("construction_masters.tags", "r.name"),
  terms_condition: row("construction_masters.terms_conditions", "r.title"),
  sequence_rule: row(
    "construction_organization.sequence_rules",
    "initcap(replace(r.module, '_', ' '))",
    "r.project_id::uuid",
  ),
  billing_address: row("construction_organization.billing_addresses", "r.name"),
};

/** The named records among `ids` of one kind, or null for a kind not here. */
export function recordRowsSql(
  workspaceId: string,
  kind: string,
  ids: readonly string[],
): Prisma.Sql | null {
  const found = RECORD_TABLES[kind];
  if (found == null) return null;
  return Prisma.sql`
    SELECT ${kind}::text AS kind, r.id::text AS id,
      ${Prisma.raw(found.name)}::text AS name,
      ${Prisma.raw(found.project ?? "NULL")}::text AS project_id,
      ${Prisma.raw(found.tombstones ? "r.deleted_at IS NOT NULL" : "false")} AS deleted,
      ${Prisma.raw(
        found.member == null
          ? "NULL"
          : `(SELECT m.user_id FROM construction_organization.team_members m WHERE m.id = ${found.member})`,
      )}::text AS user_id
    FROM ${Prisma.raw(found.table)} r
    WHERE r.workspace_id = ${workspaceId} AND r.id = ANY(${[...ids]}::uuid[])`;
}

/** Ids of the records of one kind on these Projects, or null for a kind on none. */
export function recordsOnProjectsSql(
  workspaceId: string,
  kind: string,
  projectIds: readonly string[],
): Prisma.Sql | null {
  const found = RECORD_TABLES[kind];
  if (found?.project == null) return null;
  return Prisma.sql`
    SELECT r.id::text FROM ${Prisma.raw(found.table)} r
    WHERE r.workspace_id = ${workspaceId}
      AND ${Prisma.raw(found.project)} = ANY(${[...projectIds]}::uuid[])`;
}

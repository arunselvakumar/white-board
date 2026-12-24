import type { MenuKey } from "@/src/shared-kernel/access";

/**
 * The feeds' words for a recorded change (ADR CM-0080 §4, CM-0082 §1): what
 * each kind of record is called, the menu that shows it, and how each action
 * reads after the name of who did it. A sentence is `lead` + the record's
 * name + `tail`: "Priya approved Purchase Order PO-12", "Ravi recorded
 * progress on Task Slab casting", "Meera marked Vendor Selvam inactive". A
 * kind or an action that is not listed still reads as plain words, so a new
 * command shows in the Owner's Feed before it is worded here.
 */

/** What a change is about, for its icon and the Type that filters it. */
export const RECORD_AREAS = [
  "projects",
  "site_work",
  "tracking",
  "materials",
  "payments",
  "sales",
  "people",
  "marketing",
  "masters",
  "company",
  "access",
] as const;
export type RecordArea = (typeof RECORD_AREAS)[number];

type RecordKind = {
  area: RecordArea;
  one: string;
  many: string;
  /**
   * Whoever holds View on it sees the change, on their own Projects (ADR
   * CM-0082 §3). Null: the Owner only.
   */
  menu: MenuKey | null;
  /**
   * The name is not the record's own but whom or what it is about: "Leave
   * of Ravi". The record's word then stays before "2 Employees" too.
   */
  about?: "of" | "to" | "for" | "with";
  /** A person, named without the record's word: "updated Ravi". */
  person?: true;
  /** A second menu they must hold View on too. */
  and?: MenuKey;
};

const kind = (
  area: RecordArea,
  menu: MenuKey | null,
  one: string,
  many = `${one}s`,
): RecordKind => ({ area, menu, one, many });

const about = (
  area: RecordArea,
  menu: MenuKey | null,
  one: string,
  word: NonNullable<RecordKind["about"]>,
  many: string,
): RecordKind => ({ area, menu, one, many, about: word });

const person = (area: RecordArea, menu: MenuKey, one: string): RecordKind => ({
  ...kind(area, menu, one),
  person: true,
});

/** By the audit trail's `entity_type`. */
export const RECORD_KINDS: Readonly<Record<string, RecordKind>> = {
  project: kind("projects", "projects.project", "Project"),
  location: kind("projects", "projects.locations", "Location"),
  drawing: kind("projects", "projects.drawings", "Drawing"),
  drawing_album: kind("projects", "projects.drawings", "Album"),
  testing_item: kind("projects", "projects.testing_reports", "Testing Item"),
  testing_report: kind(
    "projects",
    "projects.testing_reports",
    "Testing Report",
  ),

  worksheet: kind("site_work", "site_work.daily_worksheet", "Worksheet"),
  worksheet_settings: about(
    "site_work",
    "site_work.daily_worksheet",
    "Worksheet settings",
    "of",
    "Projects",
  ),
  equipment: kind("site_work", "masters.equipments", "Equipment", "Equipments"),
  equipment_sheet: kind(
    "site_work",
    "site_work.equipment_usage",
    "Equipment Usage Sheet",
  ),
  equipment_sheet_settings: about(
    "site_work",
    "site_work.equipment_usage",
    "Equipment Usage Sheet settings",
    "of",
    "Projects",
  ),
  hindrance: kind("site_work", "site_work.hindrances", "Hindrance"),
  site_diary: about(
    "site_work",
    "site_work.site_diary",
    "Site Diary",
    "of",
    "days",
  ),
  progress_report_number: kind(
    "site_work",
    "site_work.progress_reports",
    "Progress Report",
  ),

  task: kind("tracking", "tracking.tasks", "Task"),
  issue: kind("tracking", "tracking.issues", "Issue"),
  inspection: kind("tracking", "tracking.inspection_requests", "Inspection"),

  purchase_request: kind(
    "materials",
    "procurement.purchase_requests",
    "Purchase Request",
  ),
  purchase_order: kind(
    "materials",
    "procurement.purchase_orders",
    "Purchase Order",
  ),
  goods_receipt: kind(
    "materials",
    "procurement.material_received",
    "Goods Received",
    "Goods Received",
  ),
  material_transfer: kind(
    "materials",
    "procurement.material_transfers",
    "Material Transfer",
  ),
  material_request: kind(
    "materials",
    "procurement.material_requests",
    "Material Request",
  ),
  delivery_note: kind(
    "materials",
    "procurement.delivery_notes",
    "Delivery Note",
  ),
  store: kind("materials", "procurement.central_store", "Store"),
  stock_movement: about(
    "materials",
    "procurement.current_inventory",
    "Stock entry",
    "for",
    "Materials",
  ),
  stock_setting: about(
    "materials",
    "procurement.current_inventory",
    "Minimum stock",
    "of",
    "Materials",
  ),
  stock_location: about(
    "materials",
    "procurement.current_inventory",
    "Inventory",
    "of",
    "places",
  ),

  account: kind("payments", "masters.bank_accounts", "Account"),
  account_transfer: kind(
    "payments",
    "finance.transactions",
    "Account Transfer",
  ),
  transaction: kind("payments", "finance.transactions", "Transaction"),
  petty_cash_voucher: kind(
    "payments",
    "finance.petty_cash",
    "Petty Cash Voucher",
  ),
  other_expense: kind("payments", "finance.other_expenses", "Other Expense"),
  invoice: kind("payments", "finance.parties", "Invoice"),
  settlement: about(
    "payments",
    "finance.parties",
    "Settlement",
    "of",
    "Invoices",
  ),
  party_payment: kind("payments", "finance.parties", "Payment"),
  party_opening: about(
    "payments",
    "finance.parties",
    "Opening Balance",
    "of",
    "parties",
  ),
  // An Employee's payments are under one menu, a Vendor's under the other.
  wage_payment: {
    ...about("payments", "labour.labour", "Wage Payment", "to", "people"),
    and: "labour.vendor",
  },

  inquiry: kind("sales", "sales.inquiries", "Inquiry", "Inquiries"),
  inquiry_task: kind("sales", "sales.inquiries", "Inquiry task"),
  sales_funnel_stage: kind("sales", "sales.inquiries", "Funnel Stage"),
  sales_lead_source: kind("sales", "sales.inquiries", "Lead Source"),
  sales_lost_reason: kind("sales", "sales.inquiries", "Lost Reason"),

  employee: person("people", "masters.labours", "Employee"),
  vendor: kind("people", "masters.vendors", "Vendor"),
  grade: kind("people", "masters.labours", "Grade"),
  role: kind("people", "organization.roles", "Role"),
  department: kind("people", "organization.departments", "Department"),
  team_member: person("people", "organization.team_members", "Team Member"),
  labour_attendance: about(
    "people",
    "labour.attendance",
    "Attendance",
    "of",
    "Employees",
  ),
  vendor_attendance: about(
    "people",
    "labour.attendance",
    "Attendance",
    "of",
    "Vendors",
  ),
  hrms_attendance_entry: about(
    "people",
    "hrms.attendance",
    "HR attendance",
    "of",
    "Employees",
  ),
  hrms_branch: kind("people", "hrms.settings", "Branch", "Branches"),
  hrms_holiday: kind("people", "hrms.holidays", "Holiday"),
  hrms_settings: kind(
    "people",
    "hrms.settings",
    "Attendance and leave settings",
    "Attendance and leave settings",
  ),
  hrms_shift_template: kind("people", "hrms.shifts", "Shift"),
  hrms_rotation_template: kind("people", "hrms.shifts", "Rotation"),
  hrms_shift_assignment: about(
    "people",
    "hrms.shifts",
    "Shift",
    "of",
    "Employees",
  ),
  leave_request: about("people", "hrms.leaves", "Leave", "of", "Employees"),
  leave_balance: about(
    "people",
    "hrms.leaves",
    "Leave balance",
    "of",
    "Employees",
  ),
  leave_type: kind("people", "hrms.leave_structures", "Leave type"),
  leave_structure: kind("people", "hrms.leave_structures", "Leave structure"),
  leave_structure_assignment: about(
    "people",
    "hrms.leave_structures",
    "Leave structure",
    "of",
    "Employees",
  ),
  employee_salary_config: about(
    "people",
    "hrms.employees",
    "Salary set-up",
    "of",
    "Employees",
  ),
  salary_structure: kind(
    "people",
    "hrms.salary_structures",
    "Salary structure",
  ),
  salary_slip: about(
    "people",
    "hrms.salaries",
    "Salary slip",
    "of",
    "Employees",
  ),
  salary_advance: about(
    "people",
    "hrms.salaries",
    "Salary advance",
    "to",
    "Employees",
  ),

  prospect_company: kind(
    "marketing",
    "marketing.companies",
    "Prospect Company",
    "Prospect Companies",
  ),
  marketing_visit: kind("marketing", "marketing.visits", "Visit"),
  marketing_visit_target: about(
    "marketing",
    "marketing.team",
    "Visit target",
    "of",
    "people",
  ),
  marketing_follow_up: about(
    "marketing",
    "marketing.follow_ups",
    "Follow-up",
    "with",
    "Prospect Companies",
  ),

  contractor: kind("masters", "masters.contractors", "Contractor"),
  supplier: kind("masters", "masters.suppliers", "Supplier"),
  other_party: kind(
    "masters",
    "masters.other_parties",
    "Other Party",
    "Other Parties",
  ),
  material: kind("masters", "masters.materials", "Material"),
  material_category: kind(
    "masters",
    "masters.material_categories",
    "Material Category",
    "Material Categories",
  ),
  measurement_unit: kind("masters", "masters.units", "Measurement Unit"),
  work_type: kind("masters", "masters.work_types", "Work Type"),
  labour_category: kind(
    "masters",
    "masters.labour_categories",
    "Labour Category",
    "Labour Categories",
  ),
  payment_category: kind(
    "masters",
    "masters.payment_categories",
    "Payment Category",
    "Payment Categories",
  ),
  issue_category: kind(
    "masters",
    "masters.issue_categories",
    "Issue Category",
    "Issue Categories",
  ),
  tag: kind("masters", "masters.tags", "Tag"),
  terms_condition: kind(
    "masters",
    "masters.terms_conditions",
    "Terms & Conditions",
    "Terms & Conditions",
  ),

  company: kind("company", null, "Company", "Companies"),
  company_profile: kind("company", "organization.settings", "Company profile"),
  billing_address: kind(
    "company",
    "organization.settings",
    "Billing address",
    "Billing addresses",
  ),
  sequence_rule: about(
    "company",
    "organization.settings",
    "Sequence ID",
    "for",
    "documents",
  ),
  grn_field_setting: kind(
    "company",
    "organization.settings",
    "Goods Received fields",
    "Goods Received fields",
  ),
  backdated_entry_policy: kind(
    "company",
    "organization.settings",
    "Back-dated Entry settings",
    "Back-dated Entry settings",
  ),
  subscription: kind("company", null, "Plan"),
  report_job: kind("company", null, "Report"),
  backup_job: kind("company", null, "Backup"),
  feed_comment: kind("company", null, "Comment"),
};

/**
 * Actions the Feed leaves out: what it already shows as a Project move or a
 * check-in entry, one member's own view settings, and housekeeping that goes
 * with a change that is shown.
 */
export const HIDDEN_ACTIONS: readonly string[] = [
  // Shown as an Employee added, removed or transferred.
  "employee.projects_changed",
  "employee.transferred",
  "team_member.projects_changed",
  // Shown as check-in entries, a voided one struck through.
  "check_in.recorded",
  "check_in.voided",
  // Only the member's own screens change.
  "member.dashboard_layout_changed",
  "member.tile_order_changed",
  "project.pinned",
  "project.unpinned",
  // Go with the salary slip, the order that was paid, or a new Employee.
  "month_lock.created",
  "salary_slip.payslip_stored",
  "subscription.order_created",
  "leave_balance.initialised",
  "leave_balance.accrued",
  // Shown under the entry they are about.
  "feed_comment.created",
  "feed_comment.deleted",
  // Files removed when their time is up.
  "report_job.expired",
  "backup_job.expired",
];

/**
 * How an action reads: `verb` before the record and `tail` after its name.
 * `alone` leaves the record out ("signed in"), because it is about whoever
 * did it; `noun` keeps a person's word ("added Employee Ravi").
 */
type Phrase = { verb: string; tail?: string; alone?: true; noun?: true };

const say = (verb: string, tail?: string): Phrase =>
  tail == null ? { verb } : { verb, tail };

/** By the action's last part, when the whole action is not in `ACTIONS`. */
const VERBS: Readonly<Record<string, Phrase>> = {
  created: { verb: "added", noun: true },
  created_approved: say("added and approved"),
  posted: say("added"),
  changed: say("updated"),
  configured: say("added"),
  deleted: { verb: "deleted", noun: true },
  marked_ordered: say("marked", "ordered"),
  made_default: say("made", "the default"),
  primary_set: say("made", "the primary account"),
  activated: say("marked", "active"),
  deactivated: say("marked", "inactive"),
  enabled: say("turned on"),
  disabled: say("turned off"),
  done: say("marked", "done"),
  lost: say("marked", "lost"),
  delivered: say("marked", "delivered"),
  applied: say("applied for"),
  applied_and_approved: say("applied for and approved"),
  marked_unavailable: say("marked", "unavailable"),
  made_available: say("marked", "available"),
  returned_to_service: say("returned", "to service"),
  rebaselined: say("set a new baseline for"),
  checked_in: say("recorded the check-in of"),
  checked_out: say("recorded the check-out of"),
  manual_added: say("added", "by hand"),
  missed_checkout_added: say("added the missed check-out to"),
  file_added: say("added a file to"),
  file_removed: say("removed a file from"),
  file_captioned: say("changed a file's caption on"),
  document_added: say("added a document to"),
  document_deleted: say("deleted a document from"),
  photo_set: say("changed the photo of"),
  photo_changed: say("changed the photo of"),
  photo_removed: say("removed the photo of"),
  logo_changed: say("changed the logo of"),
  logo_removed: say("removed the logo of"),
  receipt_changed: say("changed the receipt of"),
  receipt_removed: say("removed the receipt of"),
  projects_changed: say("changed the Projects of"),
  members_changed: say("changed the Employees at"),
  role_changed: say("changed the Role of"),
  stage_changed: say("changed the stage of"),
  progress_recorded: say("recorded progress on"),
  progress_updated: say("updated progress on"),
  progress_deleted: say("deleted progress from"),
  revision_added: say("added a revision to"),
  maintenance_opened: say("started maintenance on"),
  maintenance_updated: say("updated maintenance on"),
  maintenance_deleted: say("deleted maintenance from"),
  quotation_added: say("added a quotation to"),
  quotation_deleted: say("deleted a quotation from"),
  contact_added: say("added a contact to"),
  contact_updated: say("updated a contact of"),
  contact_removed: say("removed a contact from"),
  note_added: say("added a note to"),
  remark_added: say("added a remark to"),
  observation_added: say("added an observation to"),
  observation_deleted: say("deleted an observation from"),
  update_posted: say("posted an update on"),
  update_deleted: say("deleted an update from"),
  follow_up_added: say("added a follow-up to"),
  follow_up_deleted: say("deleted a follow-up from"),
  advance_applied: say("used the advance from"),
  paid_leave_changed: say("changed Paid Leave on"),
  cancellation_requested: say("asked to cancel"),
  cancellation_refused: say("refused to cancel"),
  created_from_goods_receipt: say("added", "from Goods Received"),
  updated_from_goods_receipt: say("updated", "from Goods Received"),
  deleted_with_goods_receipt: say("deleted", "with its Goods Received"),
};

/** Where the action's last part alone would mislead. */
const ACTIONS: Readonly<Record<string, Phrase>> = {
  "project.modules_hidden": say("changed the hidden modules of"),
  "task.imported": say("imported Tasks into"),
  "inquiry.imported": say("imported Inquiries into"),
  "employee.imported": { verb: "imported", noun: true },
  "progress_report.number_taken": say("generated"),
  "party_opening.set": say("added"),
  "visit_target.set": say("set"),
  "leave_structure.unassigned": say("removed"),
  "team_member.invited": say("invited"),
  "team_member.invite_resent": say("sent another invitation to"),
  "team_member.joined": say("accepted", "into the Company"),
  "team_member.join_rejected": say("refused the request to join of"),
  "team_member.removed": say("removed the sign-in of"),
  "team_member.account_created": say("created a sign-in for"),
  "team_member.account_reused": say("gave a sign-in to"),
  "team_member.account_deleted": { verb: "deleted their account", alone: true },
  "team_member.password_set": say("set a new password for"),
  "team_member.identifiers_revealed": say("viewed the ID numbers of"),
  "team_member.profile_updated": say("updated the profile of"),
  "team_member.signed_in": { verb: "signed in", alone: true },
  "team_member.signed_out": { verb: "signed out", alone: true },
  "team_member.device_signed_out": {
    verb: "signed out another of their devices",
    alone: true,
  },
  "team_member.other_devices_signed_out": {
    verb: "signed out all their other devices",
    alone: true,
  },
  "team_member.password_changed": {
    verb: "changed their password",
    alone: true,
  },
  "team_member.password_reset": {
    verb: "reset their forgotten password",
    alone: true,
  },
  "team_member.sign_in_failed": say(
    "tried to sign in as",
    "with a wrong password",
  ),
  "company.created": say("set up"),
  "company.ownership_transferred": say("transferred the ownership of"),
  "company.deletion_scheduled": say("scheduled", "for deletion"),
  "company.deletion_cancelled": say("cancelled the deletion of"),
  "company.profile_updated": say("updated"),
  "subscription.activated": say("started"),
  "subscription.add_ons_bought": say("bought add-ons for"),
};

/** What someone did to their own record: "updated their profile". */
const OWN: Readonly<Record<string, string>> = {
  "team_member.profile_updated": "updated their profile",
  "team_member.identifiers_revealed": "viewed their ID numbers",
  "team_member.photo_changed": "changed their photo",
  "team_member.photo_removed": "removed their photo",
  "team_member.joined": "joined the Company",
  "employee.updated": "updated their own details",
  "hrms_attendance.checked_in": "checked in to HR attendance",
  "hrms_attendance.checked_out": "checked out of HR attendance",
  "leave_request.applied": "applied for Leave",
  "leave_request.applied_and_approved": "applied for and approved their Leave",
  "leave_request.withdrawn": "withdrew their Leave",
  "leave_request.cancelled": "cancelled their Leave",
  "leave_request.cancellation_requested": "asked to cancel their Leave",
};

/** A document's files and remarks are entries about the document itself. */
const ATTACHED: Readonly<Record<string, Phrase>> = {
  "file.added": say("added a file to"),
  "file.removed": say("removed a file from"),
  "remark.created": say("added a remark to"),
};

/**
 * Signing in and out, and passwords (ADR CM-0082 §4): an area of their own,
 * though their record is the Team Member.
 */
export const ACCESS_ACTIONS: readonly string[] = [
  "team_member.signed_in",
  "team_member.signed_out",
  "team_member.device_signed_out",
  "team_member.other_devices_signed_out",
  "team_member.sign_in_failed",
  "team_member.password_changed",
  "team_member.password_reset",
  "team_member.password_set",
];

const ACCESS_KIND = "team_member";

/** Recorded under a User who may not be the one who did it. */
const BY_SOMEONE: ReadonlySet<string> = new Set(["team_member.sign_in_failed"]);

/** Whether who did it is known: anyone can type a wrong password. */
export function doneByActor(action: string): boolean {
  return !BY_SOMEONE.has(action);
}

/** The document kinds a file or remark names that the audit trail calls otherwise. */
const DOCUMENT_KINDS: Readonly<Record<string, string>> = {
  equipment_usage: "equipment_sheet",
};

/** The kind of record a file or remark's `documentType` is. */
export function recordKindOfDocument(documentType: string): string {
  return DOCUMENT_KINDS[documentType] ?? documentType;
}

/** The feeds' Types for recorded changes, and the areas each one shows. */
const RECORD_GROUPS = {
  site_work: ["projects", "site_work", "tracking"],
  materials: ["materials"],
  payments: ["payments"],
  people: ["people"],
  sign_ins: ["access"],
  sales: ["sales", "marketing"],
  settings: ["masters", "company"],
} as const satisfies Record<string, readonly RecordArea[]>;
export type RecordGroup = keyof typeof RECORD_GROUPS;

/** The kinds of record a Type shows. */
export function recordKindsIn(group: RecordGroup): string[] {
  if (group === "sign_ins") return [ACCESS_KIND];
  const areas: readonly RecordArea[] = RECORD_GROUPS[group];
  return Object.keys(RECORD_KINDS).filter((key) =>
    areas.some((area) => RECORD_KINDS[key]?.area === area),
  );
}

/** Work that happens on a Project; the rest is the Company's own. */
const PROJECT_AREAS: readonly RecordArea[] = [
  "projects",
  "site_work",
  "tracking",
  "materials",
  "payments",
  "sales",
];
const PROJECT_PEOPLE = ["labour_attendance", "vendor_attendance"];
/** The Company's own, though they are listed with a Project's work. */
const COMPANY_RECORDS = ["equipment", "store", "account"];

/** Whether a Project's own Activity shows changes to this kind of record. */
export function isProjectKind(key: string): boolean {
  const known = RECORD_KINDS[key];
  return (
    known != null &&
    !COMPANY_RECORDS.includes(key) &&
    (PROJECT_AREAS.includes(known.area) || PROJECT_PEOPLE.includes(key))
  );
}

function words(key: string): string {
  return key.replaceAll("_", " ");
}

function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function recordKind(key: string): RecordKind {
  const known = RECORD_KINDS[key];
  if (known != null) return known;
  return kind("company", null, sentenceCase(words(key)));
}

function verbOf(action: string): string {
  return action.slice(action.lastIndexOf(".") + 1);
}

function knownPhrase(action: string): Phrase | undefined {
  const attached = /_(file|remark)\.([a-z]+)$/.exec(action);
  return (
    ACTIONS[action] ??
    (attached == null
      ? undefined
      : ATTACHED[`${attached[1] ?? ""}.${attached[2] ?? ""}`]) ??
    VERBS[verbOf(action)]
  );
}

function phraseOf(action: string): Phrase {
  return knownPhrase(action) ?? { verb: words(verbOf(action)) };
}

/** Verbs that read well as they are: "approved Purchase Order PO-12". */
const PLAIN_VERBS: ReadonlySet<string> = new Set([
  "adjusted",
  "approved",
  "assigned",
  "calculated",
  "cancelled",
  "cleared",
  "closed",
  "completed",
  "copied",
  "downloaded",
  "extended",
  "imported",
  "marked",
  "moved",
  "opened",
  "paid",
  "raised",
  "reassigned",
  "recalculated",
  "recorded",
  "rejected",
  "removed",
  "renamed",
  "reopened",
  "rescheduled",
  "updated",
  "upgraded",
  "withdrawn",
]);

/** Whether someone chose how an action reads, so a new one is not forgotten. */
export function isWorded(action: string): boolean {
  return knownPhrase(action) != null || PLAIN_VERBS.has(verbOf(action));
}

/** What a change is about: its kind of record's area, or Sign-ins. */
export function changeArea(change: {
  action: string;
  recordKind: string;
}): RecordArea {
  return ACCESS_ACTIONS.includes(change.action)
    ? "access"
    : recordKind(change.recordKind).area;
}

export type RecordSentence = {
  /** Before the name: "approved Purchase Order", "recorded progress on Task". */
  lead: string;
  /** In place of the name when one command changed several: "3 Tasks". */
  many: string | null;
  /** After the name: "inactive"; empty when `lead` says it all. */
  tail: string;
  /** The record's name goes between the two; false when `lead` says it all. */
  named: boolean;
};

/** One change in words, after who did it and around the record's name. */
export function recordSentence(change: {
  action: string;
  recordKind: string;
  /** How many records one command changed. */
  count: number;
  /** Whether the record has a name to show. */
  named: boolean;
  /** The one record is whoever did it. */
  own: boolean;
}): RecordSentence {
  const phrase = phraseOf(change.action);
  const several = change.count > 1;
  const own = change.own && !several ? OWN[change.action] : undefined;
  if (own != null || phrase.alone === true)
    return { lead: own ?? phrase.verb, many: null, tail: "", named: false };
  const found = recordKind(change.recordKind);
  const { one, many, about: word } = found;
  const bare =
    several || (found.person === true && phrase.noun !== true && change.named);
  const noun =
    word == null
      ? bare
        ? []
        : [one]
      : several || change.named
        ? [one, word]
        : [one];
  return {
    lead: [phrase.verb, ...noun].join(" "),
    many: several ? `${String(change.count)} ${many}` : null,
    tail: phrase.tail ?? "",
    named: change.named,
  };
}

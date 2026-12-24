/**
 * The Feed's words for a recorded change (ADR CM-0080 §4): what each kind of
 * record is called, the area it is filtered by, and how each action reads.
 * A sentence is `lead` + the record's name + `tail`: "Purchase Order PO-12
 * approved", "Progress recorded on Task Slab casting", "Attendance of Ravi
 * marked". A kind or an action that is not listed still reads as plain
 * words, so a new command shows in the Feed before it is worded here.
 */

/** The Owner's Type filter after All, Team changes and Check-In. */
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
] as const;
export type RecordArea = (typeof RECORD_AREAS)[number];

type RecordKind = {
  area: RecordArea;
  one: string;
  many: string;
  /**
   * The name is not the record's own but whom or what it is about: "Leave
   * of Ravi". The record's word then stays before "2 Employees" too.
   */
  about?: "of" | "to" | "for" | "with";
};

const kind = (area: RecordArea, one: string, many = `${one}s`): RecordKind => ({
  area,
  one,
  many,
});

const about = (
  area: RecordArea,
  one: string,
  word: NonNullable<RecordKind["about"]>,
  many: string,
): RecordKind => ({ area, one, many, about: word });

/** By the audit trail's `entity_type`. */
export const RECORD_KINDS: Readonly<Record<string, RecordKind>> = {
  project: kind("projects", "Project"),
  location: kind("projects", "Location"),
  drawing: kind("projects", "Drawing"),
  drawing_album: kind("projects", "Album"),
  testing_item: kind("projects", "Testing Item"),
  testing_report: kind("projects", "Testing Report"),

  worksheet: kind("site_work", "Worksheet"),
  worksheet_settings: about(
    "site_work",
    "Worksheet settings",
    "of",
    "Projects",
  ),
  equipment: kind("site_work", "Equipment", "Equipments"),
  equipment_sheet: kind("site_work", "Equipment Usage Sheet"),
  equipment_sheet_settings: about(
    "site_work",
    "Equipment Usage Sheet settings",
    "of",
    "Projects",
  ),
  hindrance: kind("site_work", "Hindrance"),
  site_diary: about("site_work", "Site Diary", "of", "days"),
  progress_report_number: kind("site_work", "Progress Report"),

  task: kind("tracking", "Task"),
  issue: kind("tracking", "Issue"),
  inspection: kind("tracking", "Inspection"),

  purchase_request: kind("materials", "Purchase Request"),
  purchase_order: kind("materials", "Purchase Order"),
  goods_receipt: kind("materials", "Goods Received", "Goods Received"),
  material_transfer: kind("materials", "Material Transfer"),
  material_request: kind("materials", "Material Request"),
  delivery_note: kind("materials", "Delivery Note"),
  store: kind("materials", "Store"),
  stock_movement: about("materials", "Stock entry", "for", "Materials"),
  stock_setting: about("materials", "Minimum stock", "of", "Materials"),
  stock_location: about("materials", "Inventory", "of", "places"),

  account: kind("payments", "Account"),
  account_transfer: kind("payments", "Account Transfer"),
  transaction: kind("payments", "Transaction"),
  petty_cash_voucher: kind("payments", "Petty Cash Voucher"),
  other_expense: kind("payments", "Other Expense"),
  invoice: kind("payments", "Invoice"),
  settlement: about("payments", "Settlement", "of", "Invoices"),
  party_payment: kind("payments", "Payment"),
  party_opening: about("payments", "Opening Balance", "of", "parties"),
  wage_payment: about("payments", "Wage Payment", "to", "people"),

  inquiry: kind("sales", "Inquiry", "Inquiries"),
  inquiry_task: kind("sales", "Inquiry task"),
  sales_funnel_stage: kind("sales", "Funnel Stage"),
  sales_lead_source: kind("sales", "Lead Source"),
  sales_lost_reason: kind("sales", "Lost Reason"),

  employee: kind("people", "Employee"),
  vendor: kind("people", "Vendor"),
  grade: kind("people", "Grade"),
  role: kind("people", "Role"),
  department: kind("people", "Department"),
  team_member: kind("people", "Team Member"),
  labour_attendance: about("people", "Attendance", "of", "Employees"),
  vendor_attendance: about("people", "Attendance", "of", "Vendors"),
  hrms_attendance_entry: about("people", "HR attendance", "of", "Employees"),
  hrms_branch: kind("people", "Branch", "Branches"),
  hrms_holiday: kind("people", "Holiday"),
  hrms_settings: kind(
    "people",
    "Attendance and leave settings",
    "Attendance and leave settings",
  ),
  hrms_shift_template: kind("people", "Shift"),
  hrms_rotation_template: kind("people", "Rotation"),
  hrms_shift_assignment: about("people", "Shift", "of", "Employees"),
  leave_request: about("people", "Leave", "of", "Employees"),
  leave_balance: about("people", "Leave balance", "of", "Employees"),
  leave_type: kind("people", "Leave type"),
  leave_structure: kind("people", "Leave structure"),
  leave_structure_assignment: about(
    "people",
    "Leave structure",
    "of",
    "Employees",
  ),
  employee_salary_config: about("people", "Salary set-up", "of", "Employees"),
  salary_structure: kind("people", "Salary structure"),
  salary_slip: about("people", "Salary slip", "of", "Employees"),
  salary_advance: about("people", "Salary advance", "to", "Employees"),

  prospect_company: kind("marketing", "Prospect Company", "Prospect Companies"),
  marketing_visit: kind("marketing", "Visit"),
  marketing_visit_target: about("marketing", "Visit target", "of", "people"),
  marketing_follow_up: about(
    "marketing",
    "Follow-up",
    "with",
    "Prospect Companies",
  ),

  contractor: kind("masters", "Contractor"),
  supplier: kind("masters", "Supplier"),
  other_party: kind("masters", "Other Party", "Other Parties"),
  material: kind("masters", "Material"),
  material_category: kind(
    "masters",
    "Material Category",
    "Material Categories",
  ),
  measurement_unit: kind("masters", "Measurement Unit"),
  work_type: kind("masters", "Work Type"),
  labour_category: kind("masters", "Labour Category", "Labour Categories"),
  payment_category: kind("masters", "Payment Category", "Payment Categories"),
  issue_category: kind("masters", "Issue Category", "Issue Categories"),
  tag: kind("masters", "Tag"),
  terms_condition: kind("masters", "Terms & Conditions", "Terms & Conditions"),

  company: kind("company", "Company", "Companies"),
  company_profile: kind("company", "Company profile"),
  billing_address: kind("company", "Billing address", "Billing addresses"),
  sequence_rule: about("company", "Sequence ID", "for", "documents"),
  grn_field_setting: kind(
    "company",
    "Goods Received fields",
    "Goods Received fields",
  ),
  backdated_entry_policy: kind(
    "company",
    "Back-dated Entry settings",
    "Back-dated Entry settings",
  ),
  subscription: kind("company", "Plan"),
  report_job: kind("company", "Report"),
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
  // Files removed when their time is up.
  "report_job.expired",
  "backup_job.expired",
];

/** How an action reads: after the record's name, or before the record. */
type Phrase = { after: string } | { before: string };

/** By the action's last part, when the whole action is not in `ACTIONS`. */
const VERBS: Readonly<Record<string, Phrase>> = {
  created: { after: "added" },
  created_approved: { after: "added and approved" },
  posted: { after: "added" },
  changed: { after: "updated" },
  configured: { after: "added" },
  marked_ordered: { after: "marked ordered" },
  made_default: { after: "made the default" },
  primary_set: { after: "made the primary account" },
  activated: { after: "marked active" },
  deactivated: { after: "marked inactive" },
  done: { after: "marked done" },
  lost: { after: "marked lost" },
  applied: { after: "applied for" },
  applied_and_approved: { after: "applied for and approved" },
  marked_unavailable: { after: "marked unavailable" },
  made_available: { after: "marked available" },
  returned_to_service: { after: "returned to service" },
  rebaselined: { after: "given a new baseline" },
  checked_in: { before: "Check-in recorded on" },
  checked_out: { before: "Check-out recorded on" },
  manual_added: { after: "added by hand" },
  missed_checkout_added: { before: "Missed check-out added to" },
  file_added: { before: "File added to" },
  file_removed: { before: "File removed from" },
  file_captioned: { before: "File caption changed on" },
  document_added: { before: "Document added to" },
  document_deleted: { before: "Document deleted from" },
  photo_set: { before: "Photo changed for" },
  photo_changed: { before: "Photo changed for" },
  photo_removed: { before: "Photo removed from" },
  logo_changed: { before: "Logo changed for" },
  logo_removed: { before: "Logo removed from" },
  receipt_changed: { before: "Receipt changed on" },
  receipt_removed: { before: "Receipt removed from" },
  projects_changed: { before: "Projects changed for" },
  members_changed: { before: "Employees changed at" },
  role_changed: { before: "Role changed for" },
  stage_changed: { before: "Stage changed for" },
  progress_recorded: { before: "Progress recorded on" },
  progress_updated: { before: "Progress updated on" },
  progress_deleted: { before: "Progress deleted from" },
  revision_added: { before: "Revision added to" },
  maintenance_opened: { before: "Maintenance started on" },
  maintenance_updated: { before: "Maintenance updated on" },
  maintenance_deleted: { before: "Maintenance deleted from" },
  quotation_added: { before: "Quotation added to" },
  quotation_deleted: { before: "Quotation deleted from" },
  contact_added: { before: "Contact added to" },
  contact_updated: { before: "Contact updated on" },
  contact_removed: { before: "Contact removed from" },
  note_added: { before: "Note added to" },
  remark_added: { before: "Remark added to" },
  observation_added: { before: "Observation added to" },
  observation_deleted: { before: "Observation deleted from" },
  update_posted: { before: "Update posted on" },
  update_deleted: { before: "Update deleted from" },
  follow_up_added: { before: "Follow-up added to" },
  follow_up_deleted: { before: "Follow-up deleted from" },
  advance_applied: { before: "Advance used from" },
  paid_leave_changed: { before: "Paid Leave changed on" },
  cancellation_requested: { before: "Cancellation requested for" },
  cancellation_refused: { before: "Cancellation refused for" },
  created_from_goods_receipt: { after: "added from Goods Received" },
  updated_from_goods_receipt: { after: "updated from Goods Received" },
  deleted_with_goods_receipt: { after: "deleted with its Goods Received" },
};

/** Where the action's last part alone would mislead. */
const ACTIONS: Readonly<Record<string, Phrase>> = {
  "project.modules_hidden": { before: "Hidden modules changed on" },
  "task.imported": { before: "Tasks imported into" },
  "inquiry.imported": { before: "Inquiries imported into" },
  "inventory.imported": { after: "imported" },
  "employee.imported": { after: "imported" },
  "progress_report.number_taken": { after: "generated" },
  "party_opening.set": { after: "added" },
  "visit_target.set": { after: "set" },
  "leave_structure.unassigned": { after: "removed" },
  "team_member.invited": { before: "Invitation sent to" },
  "team_member.invite_resent": { before: "Invitation sent again to" },
  "team_member.join_rejected": { before: "Request to join refused for" },
  "team_member.account_created": { before: "Sign-in created for" },
  "team_member.account_reused": { before: "Sign-in given to" },
  "team_member.account_deleted": { after: "deleted their account" },
  "team_member.password_set": { before: "Password set for" },
  "team_member.identifiers_revealed": { before: "ID numbers viewed for" },
  "team_member.profile_updated": { before: "Profile updated for" },
  "company.created": { after: "set up" },
  "company.ownership_transferred": { before: "Ownership transferred to" },
  "company.deletion_scheduled": { after: "scheduled for deletion" },
  "company.deletion_cancelled": { before: "Deletion cancelled for" },
  "company.profile_updated": { after: "updated" },
  "subscription.activated": { after: "started" },
  "subscription.add_ons_bought": { before: "Add-ons bought for" },
};

/** A document's files and remarks are entries about the document itself. */
const ATTACHED: Readonly<Record<string, Phrase>> = {
  "file.added": { before: "File added to" },
  "file.removed": { before: "File removed from" },
  "remark.created": { before: "Remark added to" },
};

/** The document kinds a file or remark names that the audit trail calls otherwise. */
const DOCUMENT_KINDS: Readonly<Record<string, string>> = {
  equipment_usage: "equipment_sheet",
};

/** The kind of record a file or remark's `documentType` is. */
export function recordKindOfDocument(documentType: string): string {
  return DOCUMENT_KINDS[documentType] ?? documentType;
}

/** The kinds of record in one area, for the Type filter. */
export function recordKindsIn(area: RecordArea): string[] {
  return Object.keys(RECORD_KINDS).filter(
    (key) => RECORD_KINDS[key]?.area === area,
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
  const one = sentenceCase(words(key));
  return kind("company", one);
}

function phraseOf(action: string): Phrase {
  const known = ACTIONS[action];
  if (known != null) return known;
  const attached = /_(file|remark)\.([a-z]+)$/.exec(action);
  const phrase =
    attached == null
      ? undefined
      : ATTACHED[`${attached[1] ?? ""}.${attached[2] ?? ""}`];
  if (phrase != null) return phrase;
  const verb = action.slice(action.lastIndexOf(".") + 1);
  return VERBS[verb] ?? { after: words(verb) };
}

/** The area a kind of record is filtered by. */
export function recordArea(kindKey: string): RecordArea {
  return recordKind(kindKey).area;
}

export type RecordSentence = {
  /** Before the name: "Purchase Order", "Progress recorded on Task". */
  lead: string;
  /** In place of the name when one command changed several: "3 Tasks". */
  many: string | null;
  /** After the name: "approved"; empty when `lead` says it all. */
  tail: string;
};

/** One change in words, around the name of the record it is about. */
export function recordSentence(change: {
  action: string;
  recordKind: string;
  /** How many records one command changed. */
  count: number;
  /** Whether the record has a name to show. */
  named: boolean;
}): RecordSentence {
  const { one, many, about: word } = recordKind(change.recordKind);
  const phrase = phraseOf(change.action);
  const several = change.count > 1;
  const noun = [
    several && word == null ? null : one,
    word != null && (several || change.named) ? word : null,
  ].filter((part) => part != null);
  const before = "before" in phrase ? [phrase.before] : [];
  return {
    lead: [...before, ...noun].join(" "),
    many: several ? `${String(change.count)} ${many}` : null,
    tail: "after" in phrase ? phrase.after : "",
  };
}

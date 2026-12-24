/**
 * What an entry says changed in a record (ADR CM-0082 §2): only the fields
 * listed here, by the name the command records them under. Pay, bank
 * details and ID numbers are never listed, so an entry never hints at them.
 */

/**
 * How much of a field an entry gives away: `value` shows it before and
 * after, `role` looks the Role's name up, `named` says only that it changed.
 */
type Shown = "value" | "date" | "choice" | "role" | "named";

type Field = { label: string; shown: Shown };

const field = (label: string, shown: Shown): Field => ({ label, shown });

/** In the order an entry lists them. */
const FIELDS: Readonly<Record<string, Field>> = {
  name: field("Name", "value"),
  title: field("Title", "value"),
  employeeCode: field("Employee Id", "value"),
  roleId: field("Role", "role"),
  additionalRoleIds: field("Additional Roles", "named"),
  status: field("Status", "choice"),
  priority: field("Priority", "choice"),
  startDate: field("Start date", "date"),
  dueDate: field("Due date", "date"),
  endDate: field("End date", "date"),
  issueDate: field("Issue date", "date"),
  inspectionDate: field("Inspection date", "date"),
  expectedDeliveryDate: field("Expected delivery", "date"),
  joiningDate: field("Joining date", "date"),
  leavingDate: field("Leaving date", "date"),
  mobile: field("Mobile", "named"),
  phone: field("Mobile", "named"),
  phoneNumber: field("Mobile", "named"),
  email: field("Email", "named"),
  address: field("Address", "named"),
  emergencyContact: field("Emergency contact", "named"),
  gradeId: field("Grade", "named"),
  labourCategoryId: field("Labour Category", "named"),
  reportsToId: field("Reports to", "named"),
  contractorId: field("Contractor", "named"),
  assigneeIds: field("Assigned to", "named"),
  assigneeMemberId: field("Assigned to", "named"),
  inspectorMemberId: field("Inspector", "named"),
  description: field("Description", "named"),
  workDescription: field("Description", "named"),
  details: field("Details", "named"),
  siteLocation: field("Location", "named"),
  tagIds: field("Tags", "named"),
};

/** Every field an entry may name. */
export const CHANGED_FIELDS: readonly string[] = Object.keys(FIELDS);

/** Those whose values leave the audit trail; of the rest, only that they changed. */
export const SHOWN_VALUES: readonly string[] = CHANGED_FIELDS.filter(
  (key) => FIELDS[key]?.shown !== "named",
);

/** Before and after, or `true` when the value is not shown. */
export type ChangedValues = Readonly<
  Record<string, readonly [unknown, unknown] | true>
>;

export type ChangedField = {
  /** Its key, so repeated changes to one field can be shown as one. */
  key: string;
  label: string;
  /** Null when it was empty, or when the value is not shown. */
  from: string | null;
  to: string | null;
  /** False: say only that it changed. */
  shown: boolean;
};

const DAY = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Longest value an entry shows. */
const MAX_VALUE = 80;

function clipped(text: string): string {
  return text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE - 1)}…` : text;
}

function valueText(
  value: unknown,
  shown: Shown,
  roleName: (id: string) => string | null,
): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  switch (shown) {
    case "role":
      return roleName(value);
    case "date":
      return /^\d{4}-\d{2}-\d{2}/.test(value)
        ? DAY.format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
        : null;
    case "choice": {
      const words = value.replaceAll("_", " ");
      return clipped(words.charAt(0).toUpperCase() + words.slice(1));
    }
    default:
      return clipped(value.trim());
  }
}

/** The Roles a change names, to look up. */
export function roleIdsIn(changed: ChangedValues | null): string[] {
  const roles = changed?.["roleId"];
  return roles == null || roles === true
    ? []
    : roles.filter((id): id is string => typeof id === "string");
}

/** The fields one change touched, in words, in the order they are listed. */
export function changedFields(
  changed: ChangedValues | null,
  roleName: (id: string) => string | null,
): ChangedField[] {
  if (changed == null) return [];
  return Object.entries(FIELDS).flatMap(([key, { label, shown }]) => {
    const values = changed[key];
    if (values == null) return [];
    const [from, to] = values === true ? [null, null] : values;
    const before = valueText(from, shown, roleName);
    const after = valueText(to, shown, roleName);
    // A value that cannot be read, or an empty text cleared to null.
    const readable = values !== true && before !== after;
    if (values !== true && from == null && to === "") return [];
    return [
      {
        key,
        label,
        from: readable ? before : null,
        to: readable ? after : null,
        shown: readable,
      },
    ];
  });
}

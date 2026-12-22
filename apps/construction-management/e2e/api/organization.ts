import type { ApiClient } from "./ApiClient";
import { todayInIndia } from "./dates";
import { PASSWORD, TEMPORARY_PASSWORD, newEmail, unique } from "./session";

const ORGANIZATION = "/api/construction/organization";

/** Flags of the Permission Matrix (`src/shared-kernel/access/flags.ts`). */
export type Flag =
  | "create"
  | "read"
  | "update"
  | "delete"
  | "approve"
  | "reject"
  | "print"
  | "report"
  | "view_all"
  | "notification"
  | "transfer"
  | "financial"
  | "export"
  | "import";

/** Menu key → flags, as a Role stores them (ADR CM-0030). */
export type Grants = Record<string, Flag[]>;

/** Creates a Company with the caller as Owner; it becomes their Active Company. */
export async function createCompany(
  api: ApiClient,
  name: string,
): Promise<{ id: string; name: string }> {
  return api.post(`${ORGANIZATION}/companies`, { name, country: "IN" });
}

/** Makes another of the caller's Companies the Active Company. */
export async function switchCompany(
  api: ApiClient,
  companyId: string,
): Promise<void> {
  await api.post(`${ORGANIZATION}/companies/${companyId}/switch`);
}

export async function roleId(api: ApiClient, name: string): Promise<string> {
  const { items } = await api.get<{ items: { id: string; name: string }[] }>(
    `${ORGANIZATION}/roles`,
  );
  const found = items.find((item) => item.name === name);
  if (found == null) throw new Error(`No Role ${name}`);
  return found.id;
}

/** A Role with exactly these grants, named uniquely, under no Department unless one is named. */
export async function createRole(
  api: ApiClient,
  permissions: Grants,
  name = unique("Access"),
  department?: string,
): Promise<{ id: string; name: string }> {
  if (department == null)
    return api.post(`${ORGANIZATION}/roles`, { name, permissions });
  const { items } = await api.get<{ items: { id: string; name: string }[] }>(
    `${ORGANIZATION}/departments`,
  );
  const found = items.find((item) => item.name === department);
  if (found == null) throw new Error(`No Department ${department}`);
  return api.post(`${ORGANIZATION}/roles`, {
    name,
    permissions,
    departmentId: found.id,
  });
}

export type Member = {
  /** Their sign-in (Team Member) id: what HRMS, Tasks and the like take. */
  id: string;
  /** The Employee they are (ADR CM-0062 §1). */
  employeeId: string;
  name: string;
  email: string | null;
  mobile: string | null;
  /** What the Owner set; the first sign-in must replace it. */
  temporaryPassword: string;
  /** What they choose on first sign-in (`signInFirstTime`). */
  password: string;
  roleId: string;
};

const EMPLOYEES = "/api/construction/labour/employees";

type CreatedEmployee = { id: string; signIn: { memberId: string } | null };

/**
 * The Employee fields Add Employee requires, on a monthly wage from a year
 * ago (ADR CM-0055 §1), so attendance and leave dates are after joining.
 */
function employeeBody(input: {
  name: string;
  roleId: string;
  email: string | null;
  mobile: string | null;
  projectIds?: string[];
}) {
  return {
    name: input.name,
    roleId: input.roleId,
    email: input.email,
    mobile: input.mobile,
    joiningDate: todayInIndia(-365),
    wageType: "monthly",
    wagePerMonth: 20_000 * 100,
    overtimeWagePerHour: 0,
    projectIds: input.projectIds ?? [],
  };
}

function memberIdOf(created: CreatedEmployee): string {
  if (created.signIn == null)
    throw new Error(`Employee ${created.id} has no sign-in`);
  return created.signIn.memberId;
}

/**
 * Adds an Employee who can sign in with a password (ADR CM-0062 §2), so
 * they can sign in at once as an active member on `roleId`, on the given
 * Projects.
 */
export async function addMember(
  api: ApiClient,
  input: {
    roleId: string;
    name?: string;
    /** null: a member who signs in by mobile only. */
    email?: string | null;
    mobile?: string;
    projectIds?: string[];
    memberType?: "normal" | "hrms";
  },
): Promise<Member> {
  const name = input.name ?? unique("Member");
  const email = input.email === undefined ? newEmail("member") : input.email;
  const mobile = input.mobile ?? null;
  const created = await api.post<CreatedEmployee>(EMPLOYEES, {
    ...employeeBody({
      name,
      roleId: input.roleId,
      email,
      mobile,
      projectIds: input.projectIds,
    }),
    signIn: {
      canSignIn: true,
      method: "password",
      password: TEMPORARY_PASSWORD,
      memberType: input.memberType ?? "normal",
    },
  });
  return {
    id: memberIdOf(created),
    employeeId: created.id,
    name,
    email,
    mobile,
    temporaryPassword: TEMPORARY_PASSWORD,
    password: PASSWORD,
    roleId: input.roleId,
  };
}

/**
 * Adds an Employee invited by email without a password: they join through
 * the emailed link (ADR CM-0062 §2).
 */
export async function inviteMember(
  api: ApiClient,
  input: { roleId: string; name?: string; email?: string },
): Promise<{ id: string; employeeId: string; name: string; email: string }> {
  const name = input.name ?? unique("Invitee");
  const email = input.email ?? newEmail("invitee");
  const created = await api.post<CreatedEmployee>(EMPLOYEES, {
    ...employeeBody({ name, roleId: input.roleId, email, mobile: null }),
    signIn: { canSignIn: true, method: "invite", memberType: "normal" },
  });
  return { id: memberIdOf(created), employeeId: created.id, name, email };
}

/** A Tamil Nadu billing address; the first one becomes the default. */
export async function createBillingAddress(
  api: ApiClient,
  input: { name?: string; gstin?: string | null } = {},
): Promise<{ id: string }> {
  return api.post(`${ORGANIZATION}/settings/billing-addresses`, {
    name: input.name ?? "Head office",
    address: "12 Anna Salai, Chennai 600002",
    stateCode: "33",
    gstin: input.gstin ?? null,
  });
}

/** The Company-wide rule for how Purchase Requests are numbered. */
export async function createSequenceRule(api: ApiClient): Promise<void> {
  await api.post(`${ORGANIZATION}/settings/sequence-rules`, {
    module: "purchase_request",
    projectId: null,
    prefix: "PR",
    projectToken: "",
    startNumber: 1,
    padding: 4,
    separator: "/",
    fiscalYearToken: true,
  });
}

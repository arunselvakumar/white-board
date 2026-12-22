/*
 * Role Management lists Roles under their Department (ADR CM-0069): each of
 * the Company's Departments by name, with or without Roles, then the Roles
 * under none.
 */

type GroupedRole = {
  name: string;
  description: string | null;
  department: { id: string; name: string } | null;
};

export type RoleGroup<R extends GroupedRole> = {
  /** Null for the Roles under no Department. */
  department: { id: string; name: string } | null;
  /** By name. */
  roles: R[];
};

const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/**
 * The groups `query` leaves. A Role stays when its name, description or
 * Department matches; a group stays when it has a Role left or its
 * Department matches. "No department" shows only when it holds a Role.
 * Departments the Roles name but `departments` lacks are added, so a list
 * that did not load hides no Role.
 */
export function groupRoles<R extends GroupedRole>(
  roles: readonly R[],
  departments: readonly { id: string; name: string }[],
  query = "",
): RoleGroup<R>[] {
  const needle = query.trim().toLowerCase();
  const matches = (text: string | null) =>
    (text ?? "").toLowerCase().includes(needle);

  const named = new Map(departments.map(({ id, name }) => [id, { id, name }]));
  for (const { department } of roles)
    if (department != null && !named.has(department.id))
      named.set(department.id, department);

  const groupOf = (department: RoleGroup<R>["department"]): RoleGroup<R> => ({
    department,
    roles: roles
      .filter(
        (role) =>
          (role.department?.id ?? null) === (department?.id ?? null) &&
          (matches(role.name) ||
            matches(role.description) ||
            matches(department?.name ?? null)),
      )
      .sort((a, b) => byName.compare(a.name, b.name)),
  });

  const none = groupOf(null);
  return [
    ...[...named.values()]
      .sort((a, b) => byName.compare(a.name, b.name))
      .map(groupOf)
      .filter(
        (group) =>
          group.roles.length > 0 || matches(group.department?.name ?? null),
      ),
    ...(none.roles.length > 0 ? [none] : []),
  ];
}

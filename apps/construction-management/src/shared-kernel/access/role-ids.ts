/**
 * Every Role a person holds, the main one first, each once (ADR CM-0070).
 * Empty without a main Role: the Owner's membership has none.
 */
export function heldRoleIds(person: {
  roleId: string | null;
  additionalRoleIds: readonly string[];
}): string[] {
  if (person.roleId == null) return [];
  return [...new Set([person.roleId, ...person.additionalRoleIds])];
}

/** `ids` without the main Role, each once, in the order given. */
export function additionalOf(roleId: string, ids: readonly string[]): string[] {
  return heldRoleIds({ roleId, additionalRoleIds: ids }).slice(1);
}

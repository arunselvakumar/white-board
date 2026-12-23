/**
 * What the viewer may do on Role Management (`organization.roles`). Pages
 * read it on the server and hide the rest; the routes check again.
 */
export type RoleActions = {
  /** Read on `organization.roles` or on the "Role Management" key (`organization.team_members`), as `GET /roles` allows (ADR CM-0062 §1). */
  read: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  /** Read on Employees: a Role's count opens who is on it (ADR CM-0073). */
  employees: boolean;
};

/** The Owner's, and every story's unless it says otherwise. */
export const ALL_ROLE_ACTIONS: RoleActions = {
  read: true,
  create: true,
  update: true,
  delete: true,
  employees: true,
};

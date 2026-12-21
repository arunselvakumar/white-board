import { PermissionSet } from "@/src/shared-kernel/access";
import { DomainError } from "@/src/shared-kernel/domain-error";

export const ROLE_NAME_MAX = 100;
export const ROLE_DESCRIPTION_MAX = 300;

function cleanName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length === 0)
    throw new DomainError("ROLE_NAME_REQUIRED", "Enter the Role name.");
  if (name.length > ROLE_NAME_MAX)
    throw new DomainError(
      "ROLE_NAME_TOO_LONG",
      `Role name must be at most ${String(ROLE_NAME_MAX)} characters.`,
    );
  return name;
}

function cleanDescription(raw: string | null | undefined): string | null {
  const description = raw?.trim() ?? "";
  if (description.length === 0) return null;
  if (description.length > ROLE_DESCRIPTION_MAX)
    throw new DomainError(
      "ROLE_DESCRIPTION_TOO_LONG",
      `Description must be at most ${String(ROLE_DESCRIPTION_MAX)} characters.`,
    );
  return description;
}

/**
 * The name Duplicate gives a copy: "<name> (copy)", then "(copy 2)", … —
 * the first not in `taken` (lower-cased live names). The base is cut so the
 * copy still fits the name limit.
 */
export function copyName(name: string, taken: ReadonlySet<string>): string {
  for (let index = 1; ; index += 1) {
    const suffix = index === 1 ? " (copy)" : ` (copy ${String(index)})`;
    const candidate = `${name.slice(0, ROLE_NAME_MAX - suffix.length).trimEnd()}${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

export type RoleProps = {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  /** Copied from `seeds/roles.json` when the Company was created. */
  isSeed: boolean;
  /**
   * The Owner Role (ADR CM-0061 §3): one per Company, under Management,
   * held only by the Owner's Employee. Its name, Department and (empty)
   * matrix never change and it is never deleted; the Owner's access comes
   * from being the Owner, not from it.
   */
  isOwner: boolean;
  /** The Department the Role is under, or none (ADR CM-0050). */
  departmentId: string | null;
  permissions: PermissionSet;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  deletedAt: Date | null;
};

/**
 * A named Permission Matrix given to Team Members (ADR CM-0030). Every
 * Team Member but the Owner has one Role, and their access is read through
 * it on every request, so editing a Role changes access for everyone on
 * it. A default (seeded) Role keeps its name and cannot be deleted: the
 * app finds Site Engineer and HRMS Staff by name. Its description and
 * matrix are edited like any other (ADR CM-0037). A Role may be under one
 * of the Company's Departments, or none (ADR CM-0050).
 */
export class Role {
  private constructor(private props: RoleProps) {}

  static create(input: {
    id: string;
    workspaceId: string;
    name: string;
    description?: string | null;
    departmentId?: string | null;
    permissions: PermissionSet;
    isSeed?: boolean;
    isOwner?: boolean;
    by: string;
    now: Date;
  }): Role {
    return new Role({
      id: input.id,
      workspaceId: input.workspaceId,
      name: cleanName(input.name),
      description: cleanDescription(input.description),
      isSeed: input.isSeed ?? input.isOwner ?? false,
      isOwner: input.isOwner ?? false,
      departmentId: input.departmentId ?? null,
      permissions: input.permissions,
      createdAt: input.now,
      updatedAt: input.now,
      createdBy: input.by,
      updatedBy: input.by,
      deletedAt: null,
    });
  }

  static reconstitute(props: RoleProps): Role {
    return new Role(props);
  }

  get id(): string {
    return this.props.id;
  }
  get workspaceId(): string {
    return this.props.workspaceId;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string | null {
    return this.props.description;
  }
  get isSeed(): boolean {
    return this.props.isSeed;
  }
  get isOwner(): boolean {
    return this.props.isOwner;
  }
  get departmentId(): string | null {
    return this.props.departmentId;
  }
  get permissions(): PermissionSet {
    return this.props.permissions;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get updatedBy(): string {
    return this.props.updatedBy;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }

  /**
   * Replaces the name, description, Department (kept when `departmentId`
   * is left out; `null` takes the Role out of it) and the whole matrix. 400
   * `ROLE_DEFAULT_NAME_LOCKED` when the name of a default Role changes; 409
   * `ROLE_OWNER_LOCKED` when the Owner Role's name, Department or matrix
   * would change (only its description may, ADR CM-0061 §3).
   */
  update(input: {
    name: string;
    description?: string | null;
    departmentId?: string | null;
    permissions: PermissionSet;
    by: string;
    now: Date;
  }): void {
    const name = cleanName(input.name);
    if (
      this.props.isOwner &&
      (name !== this.props.name ||
        (input.departmentId !== undefined &&
          input.departmentId !== this.props.departmentId) ||
        !input.permissions.equals(this.props.permissions))
    )
      throw new DomainError(
        "ROLE_OWNER_LOCKED",
        "The Owner Role keeps its name and Department and has no cells: the Owner can do everything.",
        { kind: "conflict" },
      );
    if (this.props.isSeed && name !== this.props.name)
      throw new DomainError(
        "ROLE_DEFAULT_NAME_LOCKED",
        "A default Role keeps its name. Duplicate it to make one with another name.",
      );
    this.props = {
      ...this.props,
      name,
      description: cleanDescription(input.description),
      departmentId:
        input.departmentId === undefined
          ? this.props.departmentId
          : input.departmentId,
      permissions: input.permissions,
      updatedAt: input.now,
      updatedBy: input.by,
    };
  }

  /** A Company-made copy with the same Department and matrix (`Role/Duplicate`). */
  duplicate(input: { id: string; name: string; by: string; now: Date }): Role {
    return Role.create({
      id: input.id,
      workspaceId: this.props.workspaceId,
      name: input.name,
      description: this.props.description,
      departmentId: this.props.departmentId,
      permissions: this.props.permissions,
      by: input.by,
      now: input.now,
    });
  }

  /** 409 `ROLE_IS_DEFAULT` for a default Role, which is never deleted. */
  assertDeletable(): void {
    if (this.props.isSeed)
      throw new DomainError(
        "ROLE_IS_DEFAULT",
        "Default Roles cannot be deleted.",
        { kind: "conflict" },
      );
  }

  /** Soft delete; the caller has checked no Team Member is on it. */
  delete(by: string, now: Date): void {
    if (this.props.deletedAt != null)
      throw new DomainError("ROLE_NOT_FOUND", "This Role was deleted.", {
        kind: "not_found",
      });
    this.assertDeletable();
    this.props = {
      ...this.props,
      deletedAt: now,
      updatedAt: now,
      updatedBy: by,
    };
  }
}

/** The cells two matrices differ in: added or removed (ADR CM-0030). */
export function changedCells(
  before: PermissionSet,
  after: PermissionSet,
): PermissionSet {
  const mine = before.toMasks();
  const theirs = after.toMasks();
  const masks: Record<string, number> = {};
  for (const menu of new Set([...Object.keys(mine), ...Object.keys(theirs)]))
    masks[menu] = (mine[menu] ?? 0) ^ (theirs[menu] ?? 0);
  return PermissionSet.fromMasks(masks);
}

import { DomainError } from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";

export const GRADE_NAME_MAX = 20;
export const GRADE_DESCRIPTION_MAX = 100;
export const LEVEL_NAME_MAX = 20;
export const LEVEL_EXPERIENCE_MAX = 60;
export const MAX_LEVELS = 20;

/** A step within a Grade, like L1 (ADR CM-0056). */
export type GradeLevel = {
  id: string;
  name: string;
  /** The experience it usually needs, as typed; a guide, never checked. */
  experience: string | null;
};

/** A Level as a command sends it; without an `id` it is a new one. */
export type GradeLevelInput = {
  id?: string | null;
  name: string;
  experience?: string | null;
};

export type GradeProps = {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  levels: readonly GradeLevel[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  deletedAt: Date | null;
  deletedBy: string | null;
};

/** "G2" before "G10". */
const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

export function sortByName<T extends { name: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => byName.compare(a.name, b.name));
}

/** `G7-L1`, or `G7` for a Grade alone: how the Company writes it. */
export function gradeLabel(
  grade: { name: string },
  level?: { name: string } | null,
): string {
  return level == null ? grade.name : `${grade.name}-${level.name}`;
}

function tidy(raw: string | null | undefined): string {
  return raw?.trim().replace(/\s+/g, " ") ?? "";
}

function required(
  raw: string,
  max: number,
  code: string,
  label: string,
  details?: Record<string, unknown>,
): string {
  const value = tidy(raw);
  if (value.length === 0)
    throw new DomainError(`${code}_REQUIRED`, `Enter the ${label}.`, {
      details,
    });
  if (value.length > max)
    throw new DomainError(
      `${code}_TOO_LONG`,
      `The ${label} must be at most ${String(max)} characters.`,
      { details },
    );
  return value;
}

function optional(
  raw: string | null | undefined,
  max: number,
  code: string,
  label: string,
  details?: Record<string, unknown>,
): string | null {
  const value = tidy(raw);
  if (value.length > max)
    throw new DomainError(
      code,
      `The ${label} must be at most ${String(max)} characters.`,
      { details },
    );
  return value.length === 0 ? null : value;
}

/**
 * The Levels of a save, checked. One with an `id` must be among `current`
 * and keeps it; errors name the Level by its place in the request
 * (`details.level`).
 */
function cleanLevels(
  input: readonly GradeLevelInput[],
  current: readonly GradeLevel[],
  now: Date,
): GradeLevel[] {
  if (input.length > MAX_LEVELS)
    throw new DomainError(
      "GRADE_TOO_MANY_LEVELS",
      `A Grade has at most ${String(MAX_LEVELS)} Levels.`,
    );
  const known = new Set(current.map((level) => level.id));
  const ids = new Set<string>();
  const names = new Set<string>();
  return input.map((raw, index) => {
    const details = { level: index };
    const name = required(
      raw.name,
      LEVEL_NAME_MAX,
      "GRADE_LEVEL_NAME",
      "Level name",
      details,
    );
    if (names.has(name.toLowerCase()))
      throw new DomainError(
        "GRADE_LEVEL_DUPLICATE",
        "This Grade already has a Level with this name.",
        { details },
      );
    names.add(name.toLowerCase());
    if (raw.id != null && (!known.has(raw.id) || ids.has(raw.id)))
      throw new DomainError(
        "GRADE_LEVEL_NOT_FOUND",
        "This Level is not in the Grade any more. Reload and try again.",
        { details },
      );
    const id = raw.id ?? newId(now.getTime());
    ids.add(id);
    return {
      id,
      name,
      experience: optional(
        raw.experience,
        LEVEL_EXPERIENCE_MAX,
        "GRADE_LEVEL_EXPERIENCE_TOO_LONG",
        "experience",
        details,
      ),
    };
  });
}

/**
 * A Grade of the Company's own pay structure with its Levels (ADR CM-0056).
 * A label on an Employee: it sets neither wage nor access.
 */
export class Grade {
  private constructor(private props: GradeProps) {}

  static create(input: {
    id: string;
    workspaceId: string;
    name: string;
    description?: string | null;
    levels: readonly GradeLevelInput[];
    by: string;
    now: Date;
  }): Grade {
    return new Grade({
      id: input.id,
      workspaceId: input.workspaceId,
      name: Grade.cleanName(input.name),
      description: Grade.cleanDescription(input.description),
      levels: cleanLevels(input.levels, [], input.now),
      createdAt: input.now,
      updatedAt: input.now,
      createdBy: input.by,
      updatedBy: input.by,
      deletedAt: null,
      deletedBy: null,
    });
  }

  static reconstitute(props: GradeProps): Grade {
    return new Grade(props);
  }

  private static cleanName(raw: string): string {
    return required(raw, GRADE_NAME_MAX, "GRADE_NAME", "Grade name");
  }

  private static cleanDescription(
    raw: string | null | undefined,
  ): string | null {
    return optional(
      raw,
      GRADE_DESCRIPTION_MAX,
      "GRADE_DESCRIPTION_TOO_LONG",
      "description",
    );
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
  /** By name, numbers in order. */
  get levels(): readonly GradeLevel[] {
    return sortByName(this.props.levels);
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
  get deletedBy(): string | null {
    return this.props.deletedBy;
  }

  /** Replaces the name, description and Levels; a Level left out is removed. */
  update(input: {
    name: string;
    description?: string | null;
    levels: readonly GradeLevelInput[];
    by: string;
    now: Date;
  }): void {
    this.props = {
      ...this.props,
      name: Grade.cleanName(input.name),
      description: Grade.cleanDescription(input.description),
      levels: cleanLevels(input.levels, this.props.levels, input.now),
      updatedAt: input.now,
      updatedBy: input.by,
    };
  }

  /** Soft delete, its Levels with it. */
  delete(by: string, now: Date): void {
    this.props = {
      ...this.props,
      levels: [],
      deletedAt: now,
      deletedBy: by,
      updatedAt: now,
      updatedBy: by,
    };
  }
}

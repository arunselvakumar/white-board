import type { Prisma, PrismaClient } from "@repo/construction-db";

import {
  calendarDateFromDb,
  calendarDateToDb,
  type CalendarDate,
} from "@/src/shared-kernel/calendar-date";
import { heldRoleIds } from "@/src/shared-kernel/access";
import type { ListCursor, NameCursor } from "@/src/shared-kernel/list-cursor";

import {
  PROJECT_TEAM_DEPARTMENT,
  type EmployeeListFilter,
  type EmployeeListPage,
  type EmployeeLookups,
  type EmployeeOption,
  type EmployeeQueries,
  type EmployeeReadModel,
  type ProjectEmployeeChoice,
  type ProjectEmployeePage,
  type ProjectTeam,
  type ProjectTeamCount,
  type ProjectTeamFilter,
} from "../application/employee-ports";
import type { BloodGroup } from "../domain/employee";
import { totalExperience } from "../domain/experience";
import { sortByName } from "../domain/grade";
import { workingHours, type Weekday } from "../domain/wages";
import { EXPERIENCE, experienceFromRows } from "./prisma-employee-repository";
import { prismaLedger } from "./prisma-ledger";
import { companyToday } from "./prisma-labour-queries";

/** Projects, oldest first (ADR CM-0033), Grade, Level and experience. */
const WITH_RELATIONS = {
  projects: {
    select: { projectId: true },
    orderBy: [{ since: "asc" }, { projectId: "asc" }],
  },
  grade: { select: { id: true, name: true, description: true } },
  gradeLevel: { select: { id: true, name: true } },
  experience: EXPERIENCE,
} as const satisfies Prisma.ConstructionLabourEmployeeInclude;

type Row = Prisma.ConstructionLabourEmployeeGetPayload<{
  include: typeof WITH_RELATIONS;
}>;

type Where = Prisma.ConstructionLabourEmployeeWhereInput;

/** The Role's name and its live Department, by Role id (ADR CM-0055 §2). */
type RoleLine = {
  id: string;
  name: string;
  department: { id: string; name: string } | null;
  /** The Owner Role (ADR CM-0062 §3). */
  isOwner: boolean;
};

/** Shown for a Role whose row is gone. */
const DELETED_ROLE = "Deleted Role";

/** Holds any of these Roles, as the main one or besides it (ADR CM-0070). */
function holdingAny(roleIds: string[]): Where {
  return {
    OR: [
      { roleId: { in: roleIds } },
      { additionalRoleIds: { hasSome: roleIds } },
    ],
  };
}

/** The Employee record's reads, with names of other contexts' records by id. */
export class PrismaEmployeeQueries implements EmployeeQueries {
  constructor(
    private readonly db: PrismaClient,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** The Roles of the Company among `ids`, deleted ones included. */
  private async roleLines(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<Map<string, RoleLine>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.constructionOrganizationRole.findMany({
      where: { workspaceId, id: { in: [...new Set(ids)] } },
      select: {
        id: true,
        name: true,
        isOwner: true,
        department: { select: { id: true, name: true, deletedAt: true } },
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          name: row.name,
          isOwner: row.isOwner,
          department:
            row.department != null && row.department.deletedAt == null
              ? { id: row.department.id, name: row.department.name }
              : null,
        },
      ]),
    );
  }

  private roleOf(roles: Map<string, RoleLine>, roleId: string): RoleLine {
    return (
      roles.get(roleId) ?? {
        id: roleId,
        name: DELETED_ROLE,
        department: null,
        isOwner: false,
      }
    );
  }

  private roleRef(
    roles: Map<string, RoleLine>,
    roleId: string,
  ): { id: string; name: string } {
    const { id, name } = this.roleOf(roles, roleId);
    return { id, name };
  }

  /** The live Roles under Project and Execution, by name (ADR CM-0067). */
  private async projectTeamRoles(
    workspaceId: string,
  ): Promise<{ id: string; name: string }[]> {
    const roles = await this.db.constructionOrganizationRole.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        // A Company's own Department kept its spelling (ADR CM-0065).
        department: {
          isSystem: true,
          deletedAt: null,
          name: { equals: PROJECT_TEAM_DEPARTMENT, mode: "insensitive" },
        },
      },
      select: { id: true, name: true },
    });
    return sortByName(roles);
  }

  /** The list filters as Prisma conditions; a Department means its Roles. */
  private async whereOf(filter: EmployeeListFilter): Promise<Where[]> {
    const filters: Where[] = [
      { workspaceId: filter.workspaceId, deletedAt: null },
    ];
    if (filter.projectId != null)
      filters.push({ projects: { some: { projectId: filter.projectId } } });
    if (filter.active != null) filters.push({ isActive: filter.active });
    if (filter.labourCategoryId != null)
      filters.push({ labourCategoryId: filter.labourCategoryId });
    if (filter.roleId != null) filters.push(holdingAny([filter.roleId]));
    if (filter.gradeId != null) filters.push({ gradeId: filter.gradeId });
    if (filter.otherRoles === true) {
      const roles = await this.projectTeamRoles(filter.workspaceId);
      filters.push({ NOT: holdingAny(roles.map((role) => role.id)) });
    }
    if (filter.departmentId != null) {
      const roles = await this.db.constructionOrganizationRole.findMany({
        where: {
          workspaceId: filter.workspaceId,
          departmentId: filter.departmentId,
        },
        select: { id: true },
      });
      filters.push(holdingAny(roles.map((role) => role.id)));
    }
    const search = filter.search?.trim() ?? "";
    if (search.length > 0)
      filters.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { employeeCode: { contains: search, mode: "insensitive" } },
          { fatherName: { contains: search, mode: "insensitive" } },
          { mobile: { contains: search.replace(/\s/g, "") } },
        ],
      });
    return filters;
  }

  /** Read models for rows: names (including deleted records), opening, balance. */
  private async readModels(
    workspaceId: string,
    rows: readonly Row[],
  ): Promise<EmployeeReadModel[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const unique = (values: (string | null)[]) => [
      ...new Set(values.filter((value): value is string => value != null)),
    ];
    const today = await companyToday(this.db, workspaceId, this.clock());
    const projectIds = unique(
      rows.flatMap((row) => row.projects.map((project) => project.projectId)),
    );
    const [projects, categories, roles, managers, openings, balances] =
      await Promise.all([
        this.db.constructionProjectsProject.findMany({
          where: { workspaceId, id: { in: projectIds } },
          select: { id: true, name: true },
        }),
        this.db.constructionMastersLabourCategory.findMany({
          where: {
            workspaceId,
            id: { in: unique(rows.map((row) => row.labourCategoryId)) },
          },
          select: { id: true, name: true },
        }),
        this.roleLines(workspaceId, rows.flatMap(heldRoleIds)),
        this.db.constructionLabourEmployee.findMany({
          where: {
            workspaceId,
            deletedAt: null,
            id: { in: unique(rows.map((row) => row.reportsToId)) },
          },
          select: { id: true, name: true },
        }),
        prismaLedger.openingBalances(this.db, workspaceId, "employee", ids),
        prismaLedger.balances(this.db, workspaceId, "employee", ids, today),
      ]);
    const byId = <T extends { id: string }>(items: T[]) =>
      new Map(items.map((item) => [item.id, item]));
    const projectNames = byId(projects);
    const categoryNames = byId(categories);
    const managerNames = byId(managers);
    const masked = (last4: string | null, length: number) =>
      last4 == null ? null : `${"X".repeat(length - 4)}${last4}`;
    return rows.map((row) => {
      const role = this.roleOf(roles, row.roleId);
      const joiningDate = calendarDateFromDb(row.joiningDate);
      const leavingDate =
        row.leavingDate == null ? null : calendarDateFromDb(row.leavingDate);
      const previousExperience = experienceFromRows(row.experience);
      return {
        id: row.id,
        details: {
          name: row.name,
          employeeCode: row.employeeCode,
          roleId: row.roleId,
          additionalRoleIds: row.additionalRoleIds,
          gradeId: row.gradeId,
          gradeLevelId: row.gradeLevelId,
          fatherName: row.fatherName,
          dateOfBirth:
            row.dateOfBirth == null
              ? null
              : calendarDateFromDb(row.dateOfBirth),
          gender: row.gender,
          bloodGroup: row.bloodGroup as BloodGroup | null,
          joiningDate,
          mobile: row.mobile,
          email: row.email,
          address: row.address,
          emergencyContact: row.emergencyContact,
          qualification: row.qualification,
          experienceYears: row.experienceYears,
          previousExperience,
          specialisation: row.specialisation,
          wageType: row.wageType,
          wagePerDay: row.wagePerDay,
          wagePerMonth: row.wagePerMonth,
          overtimeWagePerHour: row.overtimeWagePerHour,
          workingHoursPerDay: workingHours(row.workingHoursPerDay.toString()),
          weeklyHolidays: row.weeklyHolidays as Weekday[],
          uanNumber: row.uanNumber,
          esicNumber: row.esicNumber,
          bankAccountHolder: row.bankAccountHolder,
          bankIfsc: row.bankIfsc,
          bankName: row.bankName,
          labourCategoryId: row.labourCategoryId,
          reportsToId: row.reportsToId,
        },
        aadhaarMasked: masked(row.aadhaarLast4, 12),
        panMasked: masked(row.panLast4, 10),
        bankAccountLast4: row.bankAccountLast4,
        role: { id: role.id, name: role.name },
        additionalRoles: row.additionalRoleIds.map((roleId) => {
          const { id, name, department } = this.roleOf(roles, roleId);
          return { id, name, department };
        }),
        isOwner: role.isOwner,
        department: role.department,
        grade: row.grade,
        gradeLevel: row.gradeLevel,
        projects: row.projects.map(
          ({ projectId }) =>
            projectNames.get(projectId) ?? {
              id: projectId,
              name: "Deleted Project",
            },
        ),
        labourCategory:
          row.labourCategoryId == null
            ? null
            : (categoryNames.get(row.labourCategoryId) ?? null),
        reportsTo:
          row.reportsToId == null
            ? null
            : (managerNames.get(row.reportsToId) ?? null),
        teamMemberId: row.teamMemberId,
        isActive: row.isActive,
        leavingDate,
        experience: totalExperience(
          { previousExperience, experienceYears: row.experienceYears },
          { joiningDate, isActive: row.isActive, leavingDate },
          today,
        ),
        photoKey: row.photoKey,
        openingBalance: openings.get(row.id) ?? 0,
        balance: balances.get(row.id) ?? 0,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });
  }

  async get(
    workspaceId: string,
    id: string,
  ): Promise<EmployeeReadModel | null> {
    const row = await this.db.constructionLabourEmployee.findFirst({
      where: { id, workspaceId, deletedAt: null },
      include: WITH_RELATIONS,
    });
    if (row == null) return null;
    const [model] = await this.readModels(workspaceId, [row]);
    return model ?? null;
  }

  async list(
    filter: EmployeeListFilter & {
      limit: number;
      after?: ListCursor;
      before?: ListCursor;
    },
  ): Promise<EmployeeListPage> {
    const filters = await this.whereOf(filter);
    // Newest first; `after` pages forward (older), `before` pages back.
    const backwards = filter.before != null;
    const cursor = filter.after ?? filter.before;
    const page = await this.db.constructionLabourEmployee.findMany({
      where: {
        AND:
          cursor == null
            ? filters
            : [
                ...filters,
                {
                  OR: backwards
                    ? [
                        { createdAt: { gt: cursor.createdAt } },
                        { createdAt: cursor.createdAt, id: { gt: cursor.id } },
                      ]
                    : [
                        { createdAt: { lt: cursor.createdAt } },
                        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
                      ],
                },
              ],
      },
      orderBy: backwards
        ? [{ createdAt: "asc" }, { id: "asc" }]
        : [{ createdAt: "desc" }, { id: "desc" }],
      take: filter.limit + 1,
      include: WITH_RELATIONS,
    });
    const hasMore = page.length > filter.limit;
    const rows = page.slice(0, filter.limit);
    if (backwards) rows.reverse();
    const total = await this.db.constructionLabourEmployee.count({
      where: { AND: filters },
    });
    return {
      items: await this.readModels(filter.workspaceId, rows),
      total,
      hasMore,
    };
  }

  async all(filter: EmployeeListFilter): Promise<EmployeeReadModel[]> {
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: { AND: await this.whereOf(filter) },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 10_000,
      include: WITH_RELATIONS,
    });
    return this.readModels(filter.workspaceId, rows);
  }

  private async categoryNames(
    workspaceId: string,
    ids: readonly (string | null)[],
  ): Promise<Map<string, { id: string; name: string }>> {
    const wanted = [...new Set(ids.filter((id): id is string => id != null))];
    if (wanted.length === 0) return new Map();
    const rows = await this.db.constructionMastersLabourCategory.findMany({
      where: { workspaceId, id: { in: wanted } },
      select: { id: true, name: true },
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  async onProject(
    filter: ProjectTeamFilter & {
      workspaceId: string;
      projectId: string;
      limit: number;
      after?: NameCursor;
      before?: NameCursor;
    },
  ): Promise<ProjectEmployeePage> {
    const { limit: _limit, after: _after, before: _before, ...wanted } = filter;
    const filters = await this.whereOf(wanted);
    // By name; `after` pages forward, `before` pages back.
    const backwards = filter.before != null;
    const cursor = filter.after ?? filter.before;
    const page = await this.db.constructionLabourEmployee.findMany({
      where: {
        AND:
          cursor == null
            ? filters
            : [
                ...filters,
                {
                  OR: backwards
                    ? [
                        { name: { lt: cursor.name } },
                        { name: cursor.name, id: { lt: cursor.id } },
                      ]
                    : [
                        { name: { gt: cursor.name } },
                        { name: cursor.name, id: { gt: cursor.id } },
                      ],
                },
              ],
      },
      orderBy: backwards
        ? [{ name: "desc" }, { id: "desc" }]
        : [{ name: "asc" }, { id: "asc" }],
      take: filter.limit + 1,
      select: {
        id: true,
        name: true,
        employeeCode: true,
        roleId: true,
        additionalRoleIds: true,
        labourCategoryId: true,
        isActive: true,
        projects: {
          where: { projectId: filter.projectId },
          select: { since: true },
        },
      },
    });
    const hasMore = page.length > filter.limit;
    const rows = page.slice(0, filter.limit);
    if (backwards) rows.reverse();
    const [total, categories, roles] = await Promise.all([
      this.db.constructionLabourEmployee.count({ where: { AND: filters } }),
      this.categoryNames(
        filter.workspaceId,
        rows.map((row) => row.labourCategoryId),
      ),
      this.roleLines(filter.workspaceId, rows.flatMap(heldRoleIds)),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        employeeCode: row.employeeCode,
        role: this.roleRef(roles, row.roleId),
        additionalRoles: row.additionalRoleIds.map((id) =>
          this.roleRef(roles, id),
        ),
        labourCategory:
          row.labourCategoryId == null
            ? null
            : (categories.get(row.labourCategoryId) ?? null),
        since: calendarDateFromDb(row.projects[0]?.since ?? new Date(0)),
        isActive: row.isActive,
      })),
      total,
      hasMore,
    };
  }

  async teamOf(workspaceId: string, projectId: string): Promise<ProjectTeam> {
    const [roles, groups] = await Promise.all([
      this.projectTeamRoles(workspaceId),
      this.db.constructionLabourEmployee.groupBy({
        by: ["roleId", "additionalRoleIds", "labourCategoryId"],
        where: { AND: await this.whereOf({ workspaceId, projectId }) },
        _count: { _all: true },
      }),
    ]);
    const categories = await this.categoryNames(
      workspaceId,
      groups.map((group) => group.labourCategoryId),
    );
    const countOf = (rows: typeof groups): ProjectTeamCount => {
      const totals = new Map<string, number>();
      for (const row of rows)
        if (row.labourCategoryId != null)
          totals.set(
            row.labourCategoryId,
            (totals.get(row.labourCategoryId) ?? 0) + row._count._all,
          );
      return {
        total: rows.reduce((sum, row) => sum + row._count._all, 0),
        labourCategories: sortByName(
          [...totals].flatMap(([id, total]) => {
            const category = categories.get(id);
            return category == null ? [] : [{ ...category, total }];
          }),
        ),
      };
    };
    const tabs = new Set(roles.map((role) => role.id));
    return {
      everyone: countOf(groups),
      roles: roles.map((role) => ({
        ...role,
        ...countOf(
          groups.filter((group) => heldRoleIds(group).includes(role.id)),
        ),
      })),
      other: countOf(
        groups.filter(
          (group) => !heldRoleIds(group).some((id) => tabs.has(id)),
        ),
      ),
    };
  }

  async addableToProject(
    input: ProjectTeamFilter & {
      workspaceId: string;
      projectId: string;
      limit: number;
    },
  ): Promise<{ items: ProjectEmployeeChoice[]; hasMore: boolean }> {
    const { projectId, limit: _limit, ...wanted } = input;
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: {
        AND: [
          ...(await this.whereOf({ ...wanted, active: true })),
          { projects: { none: { projectId } } },
        ],
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: input.limit + 1,
      select: {
        id: true,
        name: true,
        employeeCode: true,
        roleId: true,
        additionalRoleIds: true,
        labourCategoryId: true,
        joiningDate: true,
      },
    });
    const kept = rows.slice(0, input.limit);
    const [categories, roles] = await Promise.all([
      this.categoryNames(
        input.workspaceId,
        kept.map((row) => row.labourCategoryId),
      ),
      this.roleLines(input.workspaceId, kept.flatMap(heldRoleIds)),
    ]);
    return {
      items: kept.map((row) => ({
        id: row.id,
        name: row.name,
        employeeCode: row.employeeCode,
        role: this.roleRef(roles, row.roleId),
        additionalRoles: row.additionalRoleIds.map((id) =>
          this.roleRef(roles, id),
        ),
        labourCategory:
          row.labourCategoryId == null
            ? null
            : (categories.get(row.labourCategoryId) ?? null),
        joiningDate: calendarDateFromDb(row.joiningDate),
      })),
      hasMore: rows.length > input.limit,
    };
  }

  async options(
    workspaceId: string,
    projectId: string,
    date: CalendarDate,
  ): Promise<EmployeeOption[]> {
    const day = calendarDateToDb(date);
    // Active Employees whose history puts them on the Project that day: the
    // latest row on or before it that names the Project moves them onto it
    // (ADR CM-0033). Their other Projects do not matter.
    const ids = await this.db.$queryRaw<{ id: string }[]>`
      SELECT l.id::text AS id
      FROM construction_labour.employees l
      WHERE l.workspace_id = ${workspaceId}
        AND l.deleted_at IS NULL
        AND l.is_active
        AND l.joining_date <= ${day}
        AND (
          SELECT t.to_project_id IS NOT DISTINCT FROM ${projectId}::uuid
          FROM construction_labour.employee_transfers t
          WHERE t.employee_id = l.id
            AND t.transfer_date <= ${day}
            AND (t.to_project_id = ${projectId}::uuid
              OR t.from_project_id = ${projectId}::uuid)
          ORDER BY t.transfer_date DESC, t.created_at DESC, t.id DESC
          LIMIT 1
        )
    `;
    if (ids.length === 0) return [];
    const rows = await this.db.constructionLabourEmployee.findMany({
      where: { id: { in: ids.map((row) => row.id) } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      employeeCode: row.employeeCode,
      labourCategoryId: row.labourCategoryId,
      wageType: row.wageType,
      weeklyHolidays: row.weeklyHolidays,
      workingHoursPerDay: workingHours(row.workingHoursPerDay.toString()),
      wagePerDay: row.wagePerDay,
      wagePerMonth: row.wagePerMonth,
      overtimeWagePerHour: row.overtimeWagePerHour,
    }));
  }

  /** Every live Project, Labour Category, Role, Department and Grade (import, template). */
  async lookups(workspaceId: string) {
    const [projects, labourCategories, roles, departments, grades] =
      await Promise.all([
        this.db.constructionProjectsProject.findMany({
          where: { workspaceId, deletedAt: null },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
        this.db.constructionMastersLabourCategory.findMany({
          where: { workspaceId, deletedAt: null },
          select: { id: true, name: true, disabledAt: true },
          orderBy: { name: "asc" },
        }),
        this.db.constructionOrganizationRole.findMany({
          where: { workspaceId, deletedAt: null },
          select: {
            id: true,
            name: true,
            isSeed: true,
            isOwner: true,
            department: { select: { id: true, name: true, deletedAt: true } },
          },
          orderBy: { name: "asc" },
        }),
        this.db.constructionOrganizationDepartment.findMany({
          where: { workspaceId, deletedAt: null },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
        this.db.constructionLabourGrade.findMany({
          where: { workspaceId, deletedAt: null },
          select: {
            id: true,
            name: true,
            levels: {
              where: { deletedAt: null },
              select: { id: true, name: true },
            },
          },
        }),
      ]);
    return {
      projects,
      roles: roles.map((row) => ({
        id: row.id,
        name: row.name,
        isSeed: row.isSeed,
        isOwner: row.isOwner,
        department:
          row.department != null && row.department.deletedAt == null
            ? { id: row.department.id, name: row.department.name }
            : null,
      })),
      departments,
      grades: sortByName(grades).map((grade) => ({
        ...grade,
        levels: sortByName(grade.levels),
      })),
      labourCategories: labourCategories.map((row) => ({
        id: row.id,
        name: row.name,
        disabled: row.disabledAt != null,
      })),
    };
  }
}

/** `EmployeeLookups` over the same reads. */
export function prismaEmployeeLookups(
  queries: PrismaEmployeeQueries,
): EmployeeLookups {
  return { all: (workspaceId) => queries.lookups(workspaceId) };
}

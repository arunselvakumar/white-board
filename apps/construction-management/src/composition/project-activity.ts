import { prisma, type PrismaClient } from "@repo/construction-db";

import type {
  CheckInActivityRow,
  ProjectActivityWindow,
  ProjectLabourMoveRow,
} from "@/src/labour/application/labour-activity-ports";
import {
  loadVisibleProject,
  type ProjectViewer,
} from "@/src/projects/application/project-handlers";
import { PrismaProjectRepository } from "@/src/projects/infrastructure/prisma-project-repository";
import type { RecordChangeRow } from "@/src/reporting/application/feed-ports";
import {
  canSeeKind,
  projectKinds,
  recordScopes,
} from "@/src/reporting/application/record-scopes";
import {
  PROJECT_ACTIVITY_TYPES,
  type ProjectActivityType,
} from "@/src/reporting/domain/feed-types";
import { recordKindsIn } from "@/src/reporting/domain/record-changes";
import { can, type MemberAccess } from "@/src/shared-kernel/access";
import {
  ACTIVITY_PAGE_SIZE,
  decodeActivityCursor,
  encodeActivityCursor,
  mergeActivity,
} from "@/src/shared-kernel/activity-key";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";
import { companyTimezone } from "@/src/shared-kernel/company-today";

import {
  resolvePage,
  type EntryBase,
  type EntrySources,
  type RecordEntry,
  type ResolvedPage,
} from "./activity-entries";
import type {
  ActivityCheckInPerson,
  ActivityEmployeePerson,
} from "./activity-people";
import { entrySources, recordsOfType } from "./feed";
import {
  activityCheckIn,
  CHECK_IN_MENU,
  visibleProjectIds,
  type ActivityCheckIn,
  type ActivityPage,
  type ActivityProject,
} from "./labour-activity";

export type ProjectActivityEntry = EntryBase &
  (
    | {
        kind: "employee_added" | "employee_removed";
        employees: ActivityEmployeePerson[];
        remark: string | null;
      }
    | {
        kind: "transferred_in";
        employees: ActivityEmployeePerson[];
        fromProject: ActivityProject | null;
        remark: string | null;
      }
    | {
        kind: "transferred_out";
        employees: ActivityEmployeePerson[];
        toProject: ActivityProject | null;
        remark: string | null;
      }
    | ({ kind: "check_in"; person: ActivityCheckInPerson } & ActivityCheckIn)
    | RecordEntry
  );

export const PROJECT_ACTIVITY_WHO = ["all", "employees", "vendors"] as const;
export type ProjectActivityWho = (typeof PROJECT_ACTIVITY_WHO)[number];

/** Whose check-in entries each Who reads. */
const CHECK_IN_KINDS: Record<
  ProjectActivityWho,
  CheckInActivityRow["person"]["kind"][]
> = {
  all: ["employee", "vendor"],
  employees: ["employee"],
  vendors: ["vendor"],
};

export type ProjectActivityFilter = {
  type: ProjectActivityType;
  who: ProjectActivityWho;
  from: CalendarDate | null;
  to: CalendarDate | null;
  cursor: string | null;
};

type Row = ProjectLabourMoveRow | CheckInActivityRow | RecordChangeRow;

/** The Types that can show the viewer anything on a Project they are on. */
export function projectActivityTypesFor(
  access: MemberAccess,
): ProjectActivityType[] {
  return PROJECT_ACTIVITY_TYPES.filter((type) => {
    if (type === "all" || type === "people") return true;
    if (type === "check_ins") return can(access, CHECK_IN_MENU, "read");
    return projectKinds(recordKindsIn(type)).some((kind) =>
      canSeeKind(access, kind),
    );
  });
}

/**
 * A Project's Activity (ADR CM-0038 §1, §4, CM-0082 §2): what the Feed has
 * about this Project, by the same rules. Employees added, removed and
 * transferred in or out, everyone's check-in entries with Attendance Read,
 * and every recorded change to the Project's records on a menu the viewer
 * holds View on. Changes to the Company's own records, sign-ins and people's
 * accounts are the Feed's alone. The viewer must be on the Project.
 */
export class ProjectActivityService {
  constructor(
    readonly assertVisible: (
      viewer: ProjectViewer,
      projectId: string,
    ) => Promise<void>,
    private readonly sources: EntrySources,
    private readonly timeZoneOf: (workspaceId: string) => Promise<string>,
  ) {}

  /** 404 `PROJECT_NOT_FOUND` for another Company's Project or one the Member is not on. */
  async feed(
    access: MemberAccess,
    projectId: string,
    filter: ProjectActivityFilter,
  ): Promise<ActivityPage<ProjectActivityEntry>> {
    await this.assertVisible(access, projectId);
    const { workspaceId } = access;
    const timeZone = await this.timeZoneOf(workspaceId);
    const window: ProjectActivityWindow = {
      workspaceId,
      projectId,
      before:
        filter.cursor == null ? null : decodeActivityCursor(filter.cursor),
      limit: ACTIVITY_PAGE_SIZE + 1,
      from: filter.from,
      to: filter.to,
    };
    const { type, who } = filter;
    // A recorded change is nobody's in particular: Who leaves them out.
    const records = who === "all" ? recordsOfType(type) : null;
    const none = Promise.resolve([]);
    const page = mergeActivity<Row>(
      await Promise.all([
        (type === "all" || type === "people") && who !== "vendors"
          ? this.sources.labour.projectMoves(window)
          : none,
        (type === "all" || type === "check_ins") &&
        can(access, CHECK_IN_MENU, "read", { projectId })
          ? this.sources.labour.projectCheckIns({
              ...window,
              kinds: CHECK_IN_KINDS[who],
            })
          : none,
        records == null
          ? none
          : this.sources.changes.changes({
              workspaceId,
              timeZone,
              before: window.before,
              limit: window.limit,
              from: window.from,
              to: window.to,
              access: "without",
              scopes: recordScopes(access, {
                recordKinds: projectKinds(records.recordKinds),
                visibleProjectIds: visibleProjectIds(access),
                projectId,
              }),
            }),
      ]),
    );
    const resolved = await resolvePage(this.sources, access, page.items);
    return {
      items: page.items.map((row) => toEntry(row, resolved)),
      nextCursor: page.next == null ? null : encodeActivityCursor(page.next),
      timeZone,
    };
  }
}

function toEntry(row: Row, page: ResolvedPage): ProjectActivityEntry {
  const base = page.base(row);
  if (row.kind === "record") return { ...base, ...page.record(row) };
  if (row.kind === "check_in")
    return {
      ...base,
      kind: row.kind,
      person: page.people.checkInPerson(row.person),
      ...activityCheckIn(row),
    };
  const moved = {
    employees: page.people.employees(row.employeeIds),
    remark: row.remark,
  };
  const other =
    row.otherProjectId == null ? null : page.project(row.otherProjectId);
  switch (row.kind) {
    case "transferred_in":
      return { ...base, kind: row.kind, ...moved, fromProject: other };
    case "transferred_out":
      return { ...base, kind: row.kind, ...moved, toProject: other };
    default:
      return { ...base, kind: row.kind, ...moved };
  }
}

/** The Prisma-backed composition the route uses. */
export function createProjectActivity(deps?: {
  prisma?: PrismaClient;
}): ProjectActivityService {
  const db = deps?.prisma ?? prisma;
  const projects = new PrismaProjectRepository(db);
  return new ProjectActivityService(
    async (viewer, projectId) => {
      await loadVisibleProject(projects, viewer, projectId);
    },
    entrySources(db),
    (workspaceId) => companyTimezone(db, workspaceId),
  );
}

import { prisma, type PrismaClient } from "@repo/construction-db";

import type {
  CheckInActivityRow,
  CompanyLabourMoveRow,
} from "@/src/labour/application/labour-activity-ports";
import { PrismaLabourActivity } from "@/src/labour/infrastructure/prisma-labour-activity";
import { projectNames } from "@/src/projects/infrastructure/prisma-project-names";
import type {
  RecordChangeFilter,
  RecordChangeRow,
} from "@/src/reporting/application/feed-ports";
import {
  canSeeKind,
  recordScopes,
} from "@/src/reporting/application/record-scopes";
import type { CommentedEntry } from "@/src/reporting/domain/feed-comment";
import {
  decodeEntryId,
  type FeedEntryRef,
} from "@/src/reporting/domain/feed-entry-id";
import { FEED_TYPES, type FeedType } from "@/src/reporting/domain/feed-types";
import {
  isProjectKind,
  recordKindsIn,
} from "@/src/reporting/domain/record-changes";
import { PrismaFeedCommentStore } from "@/src/reporting/infrastructure/prisma-feed-comment-store";
import { PrismaRecordChanges } from "@/src/reporting/infrastructure/prisma-record-changes";
import { can, type MemberAccess } from "@/src/shared-kernel/access";
import {
  ACTIVITY_PAGE_SIZE,
  decodeActivityCursor,
  encodeActivityCursor,
  mergeActivity,
  type ActivityKey,
} from "@/src/shared-kernel/activity-key";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";
import { companyTimezone } from "@/src/shared-kernel/company-today";
import { notFound } from "@/src/shared-kernel/domain-error";

import {
  entryRef,
  projectIdsOf,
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
import {
  activityCheckIn,
  CHECK_IN_MENU,
  checkInProjectIds,
  companyActorNames,
  visibleProjectIds,
  type ActivityCheckIn,
  type ActivityPage,
  type ActivityProject,
} from "./labour-activity";

export type FeedEntry = EntryBase &
  (
    | {
        kind: "employee_added" | "employee_removed";
        employees: ActivityEmployeePerson[];
        project: ActivityProject;
        remark: string | null;
      }
    | {
        kind: "employee_transferred";
        employees: ActivityEmployeePerson[];
        fromProject: ActivityProject;
        toProject: ActivityProject;
        remark: string | null;
      }
    | ({
        kind: "check_in";
        person: ActivityCheckInPerson;
        /** Null: checked in under no Project (ADR CM-0058). */
        project: ActivityProject | null;
      } & ActivityCheckIn)
    | RecordEntry
  );

export type FeedFilter = {
  type: FeedType;
  projectId: string | null;
  from: CalendarDate | null;
  to: CalendarDate | null;
  cursor: string | null;
};

type Row = CompanyLabourMoveRow | CheckInActivityRow | RecordChangeRow;

/** The recorded changes a Type asks for; null for none. */
export function recordsOfType(type: FeedType): {
  recordKinds: string[] | null;
  access: RecordChangeFilter["access"];
} | null {
  switch (type) {
    case "all":
      return { recordKinds: null, access: "with" };
    case "check_ins":
      return null;
    case "sign_ins":
      return { recordKinds: recordKindsIn(type), access: "only" };
    default:
      return { recordKinds: recordKindsIn(type), access: "without" };
  }
}

/** The Types that can show the viewer anything (ADR CM-0082 §3). */
export function feedTypesFor(access: MemberAccess): FeedType[] {
  return FEED_TYPES.filter((type) => {
    // Everyone sees Employees join and leave their Projects.
    if (type === "all" || type === "people") return true;
    if (type === "check_ins") return can(access, CHECK_IN_MENU, "read");
    return recordKindsIn(type).some((kind) => canSeeKind(access, kind));
  });
}

/** Above every entry recorded at that instant. */
const TOP_RANK = 2 ** 31 - 1;
const TOP_ID = "ffffffff-ffff-ffff-ffff-ffffffffffff";
/** More entries than one instant ever has. */
const ENTRIES_AT_ONCE = 100;

/**
 * The Feed (ADR CM-0080, CM-0082): what happened in the Company, as one
 * list. The Owner sees all of it. A Member sees what their Role lets them
 * view: Employees added, removed and transferred and check-in entries on
 * their Projects, as each Project's own Activity shows them, and the
 * recorded changes `recordScopes` allows.
 */
export class FeedService {
  constructor(
    private readonly sources: EntrySources,
    private readonly timeZoneOf: (workspaceId: string) => Promise<string>,
  ) {}

  /** The caller has checked Feed Read and Project Read. */
  async feed(
    access: MemberAccess,
    filter: FeedFilter,
  ): Promise<ActivityPage<FeedEntry>> {
    const [timeZone, scope] = await Promise.all([
      this.timeZoneOf(access.workspaceId),
      this.scope(access, filter.projectId),
    ]);
    const page = mergeActivity<Row>(
      await this.read(scope, {
        type: filter.type,
        projectId: filter.projectId,
        timeZone,
        before:
          filter.cursor == null ? null : decodeActivityCursor(filter.cursor),
        limit: ACTIVITY_PAGE_SIZE + 1,
        from: filter.from,
        to: filter.to,
      }),
    );
    const resolved = await resolvePage(this.sources, access, page.items);
    return {
      items: page.items.map((row) => toEntry(row, resolved)),
      nextCursor: page.next == null ? null : encodeActivityCursor(page.next),
      timeZone,
    };
  }

  /**
   * The entry behind an id, read again as the viewer sees it, so nobody
   * comments on what they may not see. 404 `ENTRY_NOT_FOUND`. Without Feed
   * Read only an entry of one of their Projects' Activity counts.
   */
  async entry(access: MemberAccess, entryId: string): Promise<CommentedEntry> {
    const ref = decodeEntryId(entryId);
    const row = can(access, "projects.project", "read")
      ? await this.find(access, ref)
      : null;
    const missing = () =>
      notFound("ENTRY_NOT_FOUND", "This activity was not found.");
    if (row == null) throw missing();
    const projectIds = await projectIdsOf(
      this.sources.changes,
      access.workspaceId,
      row,
    );
    const recordKind = row.kind === "record" ? row.recordKind : null;
    const onProject =
      projectIds.length > 0 &&
      (recordKind == null || isProjectKind(recordKind));
    if (!onProject && !can(access, "reporting.feed", "read")) throw missing();
    return {
      kind: ref.kind,
      id: ref.id,
      recordKind,
      projectIds,
      by: row.by,
    };
  }

  private async find(
    access: MemberAccess,
    ref: FeedEntryRef,
  ): Promise<Row | null> {
    const [timeZone, scope] = await Promise.all([
      this.timeZoneOf(access.workspaceId),
      this.scope(access, null),
    ]);
    const rows = await this.read(scope, {
      type: ref.kind === "check_in" ? "check_ins" : "all",
      projectId: null,
      timeZone,
      before: {
        date: ref.date,
        recordedAt: ref.recordedAt,
        rank: TOP_RANK,
        id: TOP_ID,
      },
      limit: ENTRIES_AT_ONCE,
      from: ref.date,
      to: ref.date,
    });
    return (
      rows.flat().find((row) => {
        const found = entryRef(row);
        return found.kind === ref.kind && found.id === ref.id;
      }) ?? null
    );
  }

  /** Each source's rows; `scope` is the viewer's access from `scope()`. */
  private read(
    scope: MemberAccess,
    window: {
      type: FeedType;
      projectId: string | null;
      timeZone: string;
      before: ActivityKey | null;
      limit: number;
      from: CalendarDate | null;
      to: CalendarDate | null;
    },
  ): Promise<Row[][]> {
    const { type, timeZone, ...rest } = window;
    const { workspaceId } = scope;
    const visible = visibleProjectIds(scope);
    const places = { ...rest, workspaceId, visibleProjectIds: visible };
    const records = recordsOfType(type);
    const none = Promise.resolve([]);
    return Promise.all([
      type === "all" || type === "people"
        ? this.sources.labour.companyMoves(places)
        : none,
      type === "all" || type === "check_ins"
        ? this.sources.labour.companyCheckIns({
            ...places,
            visibleProjectIds: checkInProjectIds(scope),
            noProject: scope.role === "owner",
          })
        : none,
      records == null
        ? none
        : this.sources.changes.changes({
            workspaceId,
            timeZone,
            before: rest.before,
            limit: rest.limit,
            from: rest.from,
            to: rest.to,
            access: records.access,
            scopes: recordScopes(scope, {
              recordKinds: records.recordKinds,
              visibleProjectIds: visible,
              projectId: rest.projectId,
            }),
          }),
    ]);
  }

  /**
   * The viewer's access, cut to the Projects this read may show. A Member
   * stays assigned to a deleted Project, whose own Activity is 404. With a
   * Project filter only that one counts, so a transfer to it does not show
   * because they are on the Project at its other end.
   */
  private scope(
    access: MemberAccess,
    projectId: string | null,
  ): Promise<MemberAccess> {
    return onLiveProjects(this.sources.projectNames, access, projectId);
  }
}

/** The viewer's access on the Projects that were not deleted. */
export async function onLiveProjects(
  projectNames: EntrySources["projectNames"],
  access: MemberAccess,
  projectId: string | null,
): Promise<MemberAccess> {
  const visible = visibleProjectIds(access);
  if (visible == null) return access;
  const wanted =
    projectId == null ? visible : visible.filter((id) => id === projectId);
  const projects = await projectNames(access.workspaceId, wanted);
  return {
    ...access,
    projectIds: new Set(
      wanted.filter((id) => projects.get(id)?.deleted === false),
    ),
  };
}

function toEntry(row: Row, page: ResolvedPage): FeedEntry {
  const { people, project } = page;
  const base = page.base(row);
  switch (row.kind) {
    case "employee_added":
    case "employee_removed":
      return {
        ...base,
        kind: row.kind,
        employees: people.employees(row.employeeIds),
        project: project(row.toProjectId ?? row.fromProjectId ?? ""),
        remark: row.remark,
      };
    case "employee_transferred":
      return {
        ...base,
        kind: row.kind,
        employees: people.employees(row.employeeIds),
        fromProject: project(row.fromProjectId ?? ""),
        toProject: project(row.toProjectId ?? ""),
        remark: row.remark,
      };
    case "check_in":
      return {
        ...base,
        kind: row.kind,
        person: people.checkInPerson(row.person),
        project: row.projectId == null ? null : project(row.projectId),
        ...activityCheckIn(row),
      };
    case "record":
      return { ...base, ...page.record(row) };
  }
}

/** The Prisma-backed reads both feeds share. */
export function entrySources(db: PrismaClient): EntrySources {
  return {
    labour: new PrismaLabourActivity(db),
    changes: new PrismaRecordChanges(db),
    comments: new PrismaFeedCommentStore(db),
    projectNames: (workspaceId, ids) => projectNames(workspaceId, ids, db),
    actorNames: companyActorNames(db),
  };
}

/** The Prisma-backed composition the route uses. */
export function createFeed(deps?: { prisma?: PrismaClient }): FeedService {
  const db = deps?.prisma ?? prisma;
  return new FeedService(entrySources(db), (workspaceId) =>
    companyTimezone(db, workspaceId),
  );
}

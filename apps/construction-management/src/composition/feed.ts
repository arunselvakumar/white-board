import { prisma, type PrismaClient } from "@repo/construction-db";

import type {
  CheckInActivityRow,
  CompanyLabourMoveRow,
  LabourActivitySource,
} from "@/src/labour/application/labour-activity-ports";
import { PrismaLabourActivity } from "@/src/labour/infrastructure/prisma-labour-activity";
import { projectNames } from "@/src/projects/infrastructure/prisma-project-names";
import {
  recordKey,
  type FeedRecord,
  type RecordChangeRow,
  type RecordChangeSource,
  type RecordRef,
} from "@/src/reporting/application/feed-ports";
import { batchNote } from "@/src/reporting/domain/feed-batches";
import {
  RECORD_AREAS,
  recordArea,
  recordKindsIn,
  recordSentence,
  type RecordArea,
  type RecordSentence,
} from "@/src/reporting/domain/record-changes";
import { PrismaRecordChanges } from "@/src/reporting/infrastructure/prisma-record-changes";
import type { MemberAccess } from "@/src/shared-kernel/access";
import {
  ACTIVITY_PAGE_SIZE,
  decodeActivityCursor,
  encodeActivityCursor,
  mergeActivity,
} from "@/src/shared-kernel/activity-key";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";
import { companyTimezone } from "@/src/shared-kernel/company-today";

import {
  activityCheckIn,
  checkInProjectIds,
  companyActorNames,
  resolveProjects,
  visibleProjectIds,
  type ActivityCheckIn,
  type ActivityPage,
  type ActivityProject,
  type ActorNames,
  type ProjectNames,
} from "./labour-activity";
import {
  resolvePeople,
  type ActivityCheckInPerson,
  type ActivityEmployeePerson,
  type ActivityPeople,
} from "./project-activity";

type EntryBase = {
  id: string;
  date: CalendarDate;
  recordedAt: Date;
  by: string | null;
};

/** A record one entry names. */
export type FeedRecordName = {
  /** Its kind, as the audit trail calls it. */
  kind: string;
  id: string;
  name: string;
  /**
   * The Project it is on, whose pages show it; null for a Company record
   * and for one on a deleted Project, whose pages no longer open.
   */
  projectId: string | null;
  /** It still exists. */
  canOpen: boolean;
};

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
    | {
        kind: "record";
        area: RecordArea;
        sentence: RecordSentence;
        /** By name, the first `MAX_NAMES`; empty for a record without one. */
        records: FeedRecordName[];
        /** How many more names there are. */
        moreRecords: number;
        /** The one Project they are on; null for several or none. */
        project: ActivityProject | null;
        note: string | null;
      }
  );

export const FEED_TYPES = [
  "all",
  "team",
  "check_ins",
  ...RECORD_AREAS,
] as const;
export type FeedType = (typeof FEED_TYPES)[number];

export type FeedFilter = {
  type: FeedType;
  projectId: string | null;
  from: CalendarDate | null;
  to: CalendarDate | null;
  cursor: string | null;
};

/** Names listed in one entry; an Excel import can add thousands. */
const MAX_NAMES = 100;

type Row = CompanyLabourMoveRow | CheckInActivityRow | RecordChangeRow;

/** The kinds of record a Type asks for: null for every kind, or none at all. */
function recordKindsFor(type: FeedType): string[] | null | undefined {
  if (type === "all") return null;
  if (type === "team" || type === "check_ins") return undefined;
  return recordKindsIn(type);
}

/**
 * The Feed (ADR CM-0080): the Activity of every Project the viewer is on,
 * as one list. A Member sees what each Project's own Activity shows them:
 * Employees added, removed and transferred, and check-in entries with
 * Attendance Read. The Owner sees every Project's, check-in entries under
 * no Project, and every audited change in the Company.
 */
export class FeedService {
  constructor(
    private readonly labour: LabourActivitySource,
    private readonly changes: RecordChangeSource,
    private readonly projectNames: ProjectNames,
    private readonly actorNames: ActorNames,
    private readonly timeZoneOf: (workspaceId: string) => Promise<string>,
  ) {}

  /** The caller has checked Feed Read and Project Read. */
  async feed(
    access: MemberAccess,
    filter: FeedFilter,
  ): Promise<ActivityPage<FeedEntry>> {
    const { workspaceId } = access;
    const owner = access.role === "owner";
    const [timeZone, scope] = await Promise.all([
      this.timeZoneOf(workspaceId),
      this.scope(access, filter.projectId),
    ]);
    const window = {
      workspaceId,
      before:
        filter.cursor == null ? null : decodeActivityCursor(filter.cursor),
      limit: ACTIVITY_PAGE_SIZE + 1,
      projectId: filter.projectId,
      visibleProjectIds: visibleProjectIds(scope),
      from: filter.from,
      to: filter.to,
    };
    const recordKinds = recordKindsFor(filter.type);
    const none = Promise.resolve([]);
    const page = mergeActivity<Row>(
      await Promise.all([
        filter.type === "all" || filter.type === "team"
          ? this.labour.companyMoves(window)
          : none,
        filter.type === "all" || filter.type === "check_ins"
          ? this.labour.companyCheckIns({
              ...window,
              visibleProjectIds: checkInProjectIds(scope),
              noProject: owner,
            })
          : none,
        owner && recordKinds !== undefined
          ? this.changes.changes({ ...window, timeZone, recordKinds })
          : none,
      ]),
    );

    const records = await this.changes.records(
      workspaceId,
      page.items.flatMap((row) => (row.kind === "record" ? row.records : [])),
    );
    const [people, project, names] = await Promise.all([
      resolvePeople(
        this.labour,
        access,
        page.items.flatMap((row) =>
          "employeeIds" in row ? row.employeeIds : [],
        ),
        page.items.flatMap((row) =>
          row.kind === "check_in" ? [row.person] : [],
        ),
      ),
      resolveProjects(
        this.projectNames,
        access,
        page.items.flatMap((row) => {
          if (row.kind === "record")
            return [
              recordProjectId(row, records),
              ...row.records.map(
                (ref) => records.get(recordKey(ref))?.projectId ?? null,
              ),
            ];
          if (row.kind === "check_in") return [row.projectId];
          return [row.fromProjectId, row.toProjectId];
        }),
      ),
      this.actorNames(
        workspaceId,
        page.items.map((row) => row.by),
      ),
    ]);
    return {
      items: page.items.map((row) =>
        toEntry(row, {
          people,
          project,
          records,
          by: names.get(row.by) ?? null,
        }),
      ),
      nextCursor: page.next == null ? null : encodeActivityCursor(page.next),
      timeZone,
    };
  }

  /**
   * The viewer's access, cut to the Projects this read may show. A Member
   * stays assigned to a deleted Project, whose own Activity is 404. With a
   * Project filter only that one counts, so a transfer to it does not show
   * because they are on the Project at its other end.
   */
  private async scope(
    access: MemberAccess,
    projectId: string | null,
  ): Promise<MemberAccess> {
    const visible = visibleProjectIds(access);
    if (visible == null) return access;
    const wanted =
      projectId == null ? visible : visible.filter((id) => id === projectId);
    const projects = await this.projectNames(access.workspaceId, wanted);
    return {
      ...access,
      projectIds: new Set(
        wanted.filter((id) => projects.get(id)?.deleted === false),
      ),
    };
  }
}

/** The first of an entry's changes to one of its records. */
function changeTo(row: RecordChangeRow, ref: RecordRef) {
  return row.changes.find(
    (change) => (change.documentId ?? change.entityId) === ref.id,
  );
}

/** The one Project an entry's records are on, unless they are that Project. */
function recordProjectId(
  row: RecordChangeRow,
  records: ReadonlyMap<string, FeedRecord>,
): string | null {
  const ids = new Set(
    row.records.map(
      (ref) =>
        records.get(recordKey(ref))?.projectId ??
        changeTo(row, ref)?.projectId ??
        null,
    ),
  );
  const [only] = ids;
  if (ids.size !== 1 || only == null) return null;
  return row.records.some((ref) => ref.id === only) ? null : only;
}

function recordNames(
  row: RecordChangeRow,
  records: ReadonlyMap<string, FeedRecord>,
  project: (id: string) => ActivityProject,
): FeedRecordName[] {
  return row.records
    .flatMap((ref): FeedRecordName[] => {
      const found = records.get(recordKey(ref));
      const name = found?.name ?? changeTo(row, ref)?.label;
      if (name == null || name === "") return [];
      const on = found?.projectId == null ? null : project(found.projectId);
      return [
        {
          kind: ref.kind,
          id: ref.id,
          name,
          projectId: on?.canOpen === true ? on.id : null,
          canOpen: found != null && !found.deleted,
        },
      ];
    })
    .sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
}

function toEntry(
  row: Row,
  page: {
    people: ActivityPeople;
    project: (id: string) => ActivityProject;
    records: ReadonlyMap<string, FeedRecord>;
    by: string | null;
  },
): FeedEntry {
  const { people, project, records } = page;
  const base = {
    id: `${row.kind}:${row.key.id}`,
    date: row.key.date,
    recordedAt: row.key.recordedAt,
    by: page.by,
  };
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
    case "record": {
      const named = recordNames(row, records, project);
      const projectId = recordProjectId(row, records);
      return {
        ...base,
        kind: row.kind,
        area: recordArea(row.recordKind),
        sentence: recordSentence({
          action: row.action,
          recordKind: row.recordKind,
          count: row.records.length,
          named: named.length > 0,
        }),
        records: named.slice(0, MAX_NAMES),
        moreRecords: Math.max(0, named.length - MAX_NAMES),
        project: projectId == null ? null : project(projectId),
        note: batchNote(row.changes),
      };
    }
  }
}

/** The Prisma-backed composition the route uses. */
export function createFeed(deps?: { prisma?: PrismaClient }): FeedService {
  const db = deps?.prisma ?? prisma;
  return new FeedService(
    new PrismaLabourActivity(db),
    new PrismaRecordChanges(db),
    (workspaceId, ids) => projectNames(workspaceId, ids, db),
    companyActorNames(db),
    (workspaceId) => companyTimezone(db, workspaceId),
  );
}

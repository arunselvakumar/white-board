import type {
  CheckInActivityRow,
  CompanyLabourMoveRow,
  LabourActivitySource,
  ProjectLabourMoveRow,
} from "@/src/labour/application/labour-activity-ports";
import type {
  CommentPreview,
  FeedCommentStore,
} from "@/src/reporting/application/feed-comment-handlers";
import {
  recordKey,
  type FeedRecord,
  type RecordChangeRow,
  type RecordChangeSource,
  type RecordRef,
} from "@/src/reporting/application/feed-ports";
import {
  changedFields,
  roleIdsIn,
  type ChangedField,
} from "@/src/reporting/domain/changed-fields";
import { batchNote } from "@/src/reporting/domain/feed-batches";
import type { FeedComment } from "@/src/reporting/domain/feed-comment";
import {
  encodeEntryId,
  subjectKey,
  type FeedEntryRef,
} from "@/src/reporting/domain/feed-entry-id";
import {
  changeArea,
  doneByActor,
  recordSentence,
  type RecordArea,
  type RecordSentence,
} from "@/src/reporting/domain/record-changes";
import type { MemberAccess } from "@/src/shared-kernel/access";
import type { CalendarDate } from "@/src/shared-kernel/calendar-date";

import {
  resolveProjects,
  type ActivityProject,
  type ActorNames,
  type ProjectNames,
} from "./labour-activity";
import { resolvePeople, type ActivityPeople } from "./activity-people";

/**
 * What the Feed and a Project's Activity have in common (ADR CM-0082): the
 * names, comments and recorded changes of one page of entries, resolved
 * together so a page costs the same few reads however many entries it has.
 */

/** Any row either feed shows. */
export type ActivityRow =
  | CompanyLabourMoveRow
  | ProjectLabourMoveRow
  | CheckInActivityRow
  | RecordChangeRow;

/** The newest comments an entry carries; the thread's route has them all. */
export const COMMENTS_IN_ENTRY = 3;

export type EntryComment = {
  id: string;
  body: string;
  /** Null when the name is unknown. */
  by: string | null;
  createdAt: Date;
  /** The viewer wrote it, or is the Owner. */
  canDelete: boolean;
};

export type EntryComments = {
  count: number;
  /** Oldest first, `COMMENTS_IN_ENTRY` at most. */
  latest: EntryComment[];
};

export type EntryBase = {
  /** The same in every feed; what a comment is posted to. */
  id: string;
  date: CalendarDate;
  recordedAt: Date;
  /** Who did it; null when unknown, e.g. a wrong password. */
  by: string | null;
  /** Tells two people of one name apart; null with `by`. */
  byId: string | null;
  comments: EntryComments;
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

/** A recorded change, on either feed (ADR CM-0080 §4). */
export type RecordEntry = {
  kind: "record";
  /** What was done, as the audit trail calls it. */
  action: string;
  area: RecordArea;
  sentence: RecordSentence;
  /** By name, the first `MAX_NAMES`; empty for a record without one. */
  records: FeedRecordName[];
  /** How many more names there are. */
  moreRecords: number;
  /**
   * The one person or record it is about, whichever of a person's records
   * changed; null for several.
   */
  about: string | null;
  /** The one Project they are on; null for several or none. */
  project: ActivityProject | null;
  /** The day or month it is about, a reason, or the device signed in with. */
  note: string | null;
  /** What changed in the one record it is about. */
  changed: ChangedField[];
};

/** Names listed in one entry; an Excel import can add thousands. */
const MAX_NAMES = 100;

export type EntrySources = {
  labour: LabourActivitySource;
  changes: RecordChangeSource;
  comments: FeedCommentStore;
  projectNames: ProjectNames;
  actorNames: ActorNames;
};

/** One page's rows in words. */
export type ResolvedPage = {
  people: ActivityPeople;
  project: (id: string) => ActivityProject;
  base: (row: ActivityRow) => EntryBase;
  record: (row: RecordChangeRow) => RecordEntry;
};

/** What the row shows, and where the Feed has it. */
export function entryRef(row: ActivityRow): FeedEntryRef {
  const { date, recordedAt, id } = row.key;
  if (row.kind === "record")
    return { kind: "record", id: row.subjectId, date, recordedAt };
  return {
    kind: row.kind === "check_in" ? "check_in" : "move",
    id,
    date,
    recordedAt,
  };
}

/** A comment as the viewer sees it. */
export function toEntryComment(
  access: MemberAccess,
  comment: FeedComment,
  names: ReadonlyMap<string, string>,
): EntryComment {
  const { id, body, createdBy, createdAt } = comment.snapshot;
  return {
    id,
    body,
    by: names.get(createdBy) ?? null,
    createdAt,
    canDelete: access.role === "owner" || access.userId === createdBy,
  };
}

/** The Projects a row names; null where it could have one and has none. */
function projectsOf(
  row: ActivityRow,
  records: ReadonlyMap<string, FeedRecord>,
): (string | null)[] {
  if (row.kind === "record")
    return row.records.map((ref) => projectOfRecord(row, ref, records));
  if (row.kind === "check_in") return [row.projectId];
  if ("otherProjectId" in row) return [row.otherProjectId];
  return [row.fromProjectId, row.toProjectId];
}

/** The Projects an entry is on, as its comments remember them. */
export async function projectIdsOf(
  changes: RecordChangeSource,
  workspaceId: string,
  row: ActivityRow,
): Promise<string[]> {
  const records =
    row.kind === "record"
      ? await changes.records(workspaceId, row.records)
      : new Map<string, FeedRecord>();
  return [
    ...new Set(
      projectsOf(row, records).filter((id): id is string => id != null),
    ),
  ];
}

export async function resolvePage(
  sources: EntrySources,
  access: MemberAccess,
  rows: readonly ActivityRow[],
): Promise<ResolvedPage> {
  const { workspaceId } = access;
  const changes = rows.flatMap((row) => (row.kind === "record" ? [row] : []));
  const [records, comments] = await Promise.all([
    sources.changes.records(
      workspaceId,
      changes.flatMap((row) => row.records),
    ),
    sources.comments.previews(
      workspaceId,
      rows.map(entryRef),
      COMMENTS_IN_ENTRY,
    ),
  ]);
  const [people, project, names, roles] = await Promise.all([
    resolvePeople(
      sources.labour,
      access,
      rows.flatMap((row) => ("employeeIds" in row ? row.employeeIds : [])),
      rows.flatMap((row) => (row.kind === "check_in" ? [row.person] : [])),
    ),
    resolveProjects(
      sources.projectNames,
      access,
      rows.flatMap((row) => projectsOf(row, records)),
    ),
    sources.actorNames(workspaceId, [
      ...rows.map((row) => row.by),
      ...[...comments.values()].flatMap((preview) =>
        preview.latest.map((comment) => comment.snapshot.createdBy),
      ),
    ]),
    sources.changes.roleNames(
      workspaceId,
      changes.flatMap((row) =>
        row.changes.flatMap((change) => [
          ...roleIdsIn(change.changed),
          ...(change.roleId == null ? [] : [change.roleId]),
        ]),
      ),
    ),
  ]);
  const commentsOf = (preview: CommentPreview | undefined): EntryComments => ({
    count: preview?.count ?? 0,
    latest: (preview?.latest ?? []).map((comment) =>
      toEntryComment(access, comment, names),
    ),
  });
  return {
    people,
    project,
    base: (row) => {
      const ref = entryRef(row);
      const known = row.kind !== "record" || doneByActor(row.action);
      return {
        id: encodeEntryId(ref),
        date: ref.date,
        recordedAt: ref.recordedAt,
        by: known ? (names.get(row.by) ?? null) : null,
        byId: known ? row.by : null,
        comments: commentsOf(comments.get(subjectKey(ref))),
      };
    },
    record: (row) => toRecordEntry(row, records, project, roles),
  };
}

/** The first of an entry's changes to one of its records. */
function changeTo(row: RecordChangeRow, ref: RecordRef) {
  return row.changes.find(
    (change) => (change.documentId ?? change.entityId) === ref.id,
  );
}

function projectOfRecord(
  row: RecordChangeRow,
  ref: RecordRef,
  records: ReadonlyMap<string, FeedRecord>,
): string | null {
  return (
    records.get(recordKey(ref))?.projectId ??
    changeTo(row, ref)?.projectId ??
    null
  );
}

/** The one Project an entry's records are on, unless they are that Project. */
function sharedProjectId(
  row: RecordChangeRow,
  records: ReadonlyMap<string, FeedRecord>,
): string | null {
  const ids = new Set(projectsOf(row, records));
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

/** What changed in the one record, or the Role a new sign-in was given. */
function recordFields(
  row: RecordChangeRow,
  roles: ReadonlyMap<string, string>,
): ChangedField[] {
  const [only, ...rest] = row.changes;
  if (only == null || rest.length > 0) return [];
  const roleName = (id: string) => roles.get(id) ?? null;
  const given = only.roleId == null ? null : roleName(only.roleId);
  if (given != null)
    return [
      { key: "roleId", label: "Role", from: null, to: given, shown: true },
    ];
  return changedFields(only.changed, roleName);
}

function toRecordEntry(
  row: RecordChangeRow,
  records: ReadonlyMap<string, FeedRecord>,
  project: (id: string) => ActivityProject,
  roles: ReadonlyMap<string, string>,
): RecordEntry {
  const named = recordNames(row, records, project);
  const projectId = sharedProjectId(row, records);
  const [only, ...others] = row.records;
  const single = only != null && others.length === 0 ? only : null;
  const userId =
    single == null ? null : (records.get(recordKey(single))?.userId ?? null);
  const area = changeArea(row);
  return {
    kind: "record",
    action: row.action,
    area,
    sentence: recordSentence({
      action: row.action,
      recordKind: row.recordKind,
      count: row.records.length,
      named: named.length > 0,
      own: userId != null && userId === row.by && doneByActor(row.action),
    }),
    records: named.slice(0, MAX_NAMES),
    moreRecords: Math.max(0, named.length - MAX_NAMES),
    about: userId ?? single?.id ?? null,
    project: projectId == null ? null : project(projectId),
    note:
      area === "access"
        ? (row.changes[0]?.device ?? null)
        : batchNote(row.changes),
    changed: recordFields(row, roles),
  };
}

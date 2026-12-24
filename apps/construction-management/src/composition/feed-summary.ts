import { prisma, type PrismaClient } from "@repo/construction-db";

import type { CommentScope } from "@/src/reporting/application/feed-comment-handlers";
import type { SignedInMember } from "@/src/reporting/application/feed-ports";
import {
  canSeeKind,
  projectKinds,
  recordScopes,
} from "@/src/reporting/application/record-scopes";
import { can, type MemberAccess } from "@/src/shared-kernel/access";
import { todayIn, type CalendarDate } from "@/src/shared-kernel/calendar-date";
import { companyTimezone } from "@/src/shared-kernel/company-today";

import type { EntrySources } from "./activity-entries";
import { resolvePeople, type ActivityCheckInPerson } from "./activity-people";
import { entrySources, onLiveProjects } from "./feed";
import {
  CHECK_IN_MENU,
  checkInProjectIds,
  visibleProjectIds,
} from "./labour-activity";

/** People the summary names; the count has them all. */
const PEOPLE_SHOWN = 8;
/** Project moves of one day; the count stops here. */
const MOVES_COUNTED = 1000;

/** Today beside a feed (ADR CM-0082 §7), as much of it as the viewer sees. */
export type FeedSummary = {
  date: CalendarDate;
  timeZone: string;
  /** Null without View on Team Members, and on a Project's Activity. */
  signedIn: { count: number; people: SignedInMember[] } | null;
  /** Null without View on Attendance. */
  checkedIn: {
    count: number;
    people: { person: ActivityCheckInPerson; at: Date }[];
  } | null;
  changes: number;
  comments: number;
};

export class FeedSummaryService {
  constructor(
    private readonly sources: EntrySources,
    private readonly timeZoneOf: (workspaceId: string) => Promise<string>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /**
   * `projectId`: one Project's Activity, which the caller has checked the
   * viewer may open; null for the Feed.
   */
  async today(
    access: MemberAccess,
    projectId: string | null,
  ): Promise<FeedSummary> {
    const { workspaceId } = access;
    const [timeZone, scope] = await Promise.all([
      this.timeZoneOf(workspaceId),
      onLiveProjects(this.sources.projectNames, access, projectId),
    ]);
    const date = todayIn(timeZone, this.clock());
    const day = { workspaceId, timeZone, from: date, to: date };
    const visible = visibleProjectIds(scope);
    const scopes = recordScopes(scope, {
      recordKinds: projectId == null ? null : projectKinds(null),
      visibleProjectIds: visible,
      projectId,
    });
    const checkIns = can(access, CHECK_IN_MENU, "read");
    const [signedIn, checkedIn, records, moves, comments] = await Promise.all([
      projectId == null && canSeeKind(access, "team_member")
        ? this.sources.changes.signedIn(day)
        : null,
      checkIns
        ? this.sources.labour.checkedInOn(
            {
              workspaceId,
              projectId,
              visibleProjectIds: checkInProjectIds(scope),
              noProject: access.role === "owner" && projectId == null,
            },
            date,
          )
        : null,
      this.sources.changes.count({ ...day, scopes, access: "without" }),
      this.sources.labour.companyMoves({
        ...day,
        projectId,
        visibleProjectIds: visible,
        before: null,
        limit: MOVES_COUNTED,
      }),
      this.sources.comments.count({
        ...day,
        scopes: [
          ...scopes.map((one): CommentScope => ({ ...one, kind: "record" })),
          entryScope("move", projectId, visible),
          ...(checkIns
            ? [entryScope("check_in", projectId, checkInProjectIds(scope))]
            : []),
        ],
      }),
    ]);
    const shown = (checkedIn ?? []).slice(0, PEOPLE_SHOWN);
    const people = await resolvePeople(
      this.sources.labour,
      access,
      [],
      shown.map((one) => one.person),
    );
    return {
      date,
      timeZone,
      signedIn:
        signedIn == null
          ? null
          : { count: signedIn.length, people: signedIn.slice(0, PEOPLE_SHOWN) },
      checkedIn:
        checkedIn == null
          ? null
          : {
              count: checkedIn.length,
              people: shown.map(({ person, at }) => ({
                person: people.checkInPerson(person),
                at,
              })),
            },
      changes: records + moves.length,
      comments,
    };
  }
}

function entryScope(
  kind: "move" | "check_in",
  projectId: string | null,
  visible: readonly string[] | null,
): CommentScope {
  return {
    kind,
    recordKinds: null,
    projectIds: projectId == null ? visible : [projectId],
    by: null,
  };
}

/** The Prisma-backed composition both summary routes use. */
export function createFeedSummary(deps?: {
  prisma?: PrismaClient;
}): FeedSummaryService {
  const db = deps?.prisma ?? prisma;
  return new FeedSummaryService(entrySources(db), (workspaceId) =>
    companyTimezone(db, workspaceId),
  );
}

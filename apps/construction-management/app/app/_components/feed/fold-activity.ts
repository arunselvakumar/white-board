import type { FeedEntry, ProjectActivityEntry } from "@/src/queries/activity";

/** An entry of either feed. */
export type ActivityEntry = FeedEntry | ProjectActivityEntry;
export type RecordEntry = Extract<ActivityEntry, { kind: "record" }>;
export type CheckInEntry = Extract<ActivityEntry, { kind: "check_in" }>;
export type MoveEntry = Exclude<ActivityEntry, RecordEntry | CheckInEntry>;
type Changed = RecordEntry["changed"][number];

/**
 * Entries shown as one, newest first (ADR CM-0082 §5): people who checked in
 * at one Project, or signed in, close together, one person changing the same
 * record several times over, and an Employee added with a sign-in.
 */
export type ActivityGroup<Entry extends ActivityEntry = ActivityEntry> = {
  newest: Entry;
  entries: [Entry, ...Entry[]];
};

const MINUTE = 60_000;
/** People arriving at a Project, or signing in, in one stretch. */
const TOGETHER = 60 * MINUTE;
/** One person going back to the same record. */
const AGAIN = 10 * MINUTE;
/** What one press of Save records in several steps. */
const AT_ONCE = MINUTE;

const PEOPLE_ACTIONS = ["team_member.signed_in", "team_member.signed_out"];
const REPEATED = /\.(updated|profile_updated|downloaded)$/;
/** The sign-in someone is given. */
const SIGN_IN_GIVEN = [
  "team_member.account_created",
  "team_member.account_reused",
];
const PERSON_ADDED = [
  "employee.created",
  "team_member.invited",
  ...SIGN_IN_GIVEN,
];

/** What an entry can share a group with, and how long the gap may be. */
function foldingOf(entry: ActivityEntry): { key: string; gap: number } | null {
  if (entry.kind === "check_in") {
    // A voided entry is struck through with its reason, on its own.
    if (entry.voided != null) return null;
    const project = "project" in entry ? (entry.project?.id ?? "none") : "";
    return { key: `${entry.action}|${project}`, gap: TOGETHER };
  }
  if (entry.kind !== "record") return null;
  if (PEOPLE_ACTIONS.includes(entry.action))
    return { key: entry.action, gap: TOGETHER };
  if (entry.about == null || entry.byId == null) return null;
  if (PERSON_ADDED.includes(entry.action))
    return { key: `added|${entry.byId}|${entry.about}`, gap: AT_ONCE };
  const repeated = REPEATED.exec(entry.action);
  if (repeated == null) return null;
  const verb = repeated[1] === "downloaded" ? "downloaded" : "updated";
  return { key: `${verb}|${entry.byId}|${entry.about}`, gap: AGAIN };
}

function time(entry: ActivityEntry): number {
  return Date.parse(entry.recordedAt);
}

/**
 * One day's entries, newest first, as groups. A group sits where its newest
 * entry was and may skip over others, since people sign in and check in at
 * the same time. At most one entry in a group has comments, so its thread is
 * the group's.
 */
export function foldActivity(
  entries: readonly ActivityEntry[],
): ActivityGroup[] {
  const groups: ActivityGroup[] = [];
  const open = new Map<string, ActivityGroup>();
  for (const entry of entries) {
    const folding = foldingOf(entry);
    const group = folding == null ? undefined : open.get(folding.key);
    const last = group?.entries.at(-1);
    if (
      folding != null &&
      group != null &&
      last != null &&
      time(last) - time(entry) <= folding.gap &&
      (entry.comments.count === 0 || commentedEntry(group) == null)
    ) {
      group.entries.push(entry);
      continue;
    }
    const started: ActivityGroup = { newest: entry, entries: [entry] };
    groups.push(started);
    if (folding != null) open.set(folding.key, started);
  }
  return groups;
}

/** How many times over the group's one change was made. */
export function timesChanged(group: ActivityGroup): number {
  const { newest, entries } = group;
  return newest.kind === "record" && PERSON_ADDED.includes(newest.action)
    ? 1
    : entries.length;
}

/** An Employee added together with a sign-in, which their entry then says. */
export function addedWithSignIn(group: ActivityGroup): boolean {
  const { newest, entries } = group;
  return (
    newest.kind === "record" &&
    newest.action === "employee.created" &&
    entries.some(
      (entry) =>
        entry.kind === "record" && SIGN_IN_GIVEN.includes(entry.action),
    )
  );
}

function commentedEntry(group: ActivityGroup): ActivityEntry | undefined {
  return group.entries.find((entry) => entry.comments.count > 0);
}

/** The entry a group's comments are on: the one that has some, or the newest. */
export function threadEntry(group: ActivityGroup): ActivityEntry {
  return commentedEntry(group) ?? group.newest;
}

/** What changed over a group: each field from its first value to its last. */
export function mergedChanges(entries: readonly RecordEntry[]): Changed[] {
  const merged = new Map<string, Changed>();
  for (const entry of [...entries].reverse())
    for (const change of entry.changed) {
      const before = merged.get(change.key);
      merged.set(
        change.key,
        before == null
          ? change
          : {
              ...change,
              from: before.from,
              shown: before.shown && change.shown,
            },
      );
    }
  return [...merged.values()].filter(
    (change) => !change.shown || change.from !== change.to,
  );
}

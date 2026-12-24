import {
  ArrowRightLeft,
  Building2,
  Handshake,
  HardHat,
  IndianRupee,
  KeyRound,
  Library,
  ListChecks,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Package,
  Settings,
  UserMinus,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import {
  CheckInPersonName,
  EmployeesName,
  Named,
  ProjectName,
} from "@/app/app/_components/activity/activity-people";
import { CHECKED } from "@/app/app/_components/check-in/check-in-activity";
import type { FeedType } from "@/src/reporting/domain/feed-types";

import { feedRecordHref } from "./feed-record-links";
import { minutesBetween } from "./feed-time";
import {
  addedWithSignIn,
  timesChanged,
  type ActivityEntry,
  type ActivityGroup,
  type CheckInEntry,
  type MoveEntry,
  type RecordEntry,
} from "./fold-activity";

/** The chips, and what an entry says it is about. */
export const TYPE_LABELS: Record<FeedType, string> = {
  all: "All",
  site_work: "Site work",
  materials: "Materials",
  payments: "Payments",
  people: "People",
  check_ins: "Check-In",
  sign_ins: "Sign-ins",
  sales: "Sales",
  settings: "Masters and settings",
};

const AREAS: Record<
  RecordEntry["area"],
  { type: Exclude<FeedType, "all" | "check_ins">; icon: LucideIcon }
> = {
  projects: { type: "site_work", icon: Building2 },
  site_work: { type: "site_work", icon: HardHat },
  tracking: { type: "site_work", icon: ListChecks },
  materials: { type: "materials", icon: Package },
  payments: { type: "payments", icon: IndianRupee },
  people: { type: "people", icon: Users },
  access: { type: "sign_ins", icon: KeyRound },
  sales: { type: "sales", icon: Handshake },
  marketing: { type: "sales", icon: Megaphone },
  masters: { type: "settings", icon: Library },
  company: { type: "settings", icon: Settings },
};

const MOVE_ICONS: Record<MoveEntry["kind"], LucideIcon> = {
  employee_added: UserPlus,
  employee_removed: UserMinus,
  employee_transferred: ArrowRightLeft,
  transferred_in: ArrowRightLeft,
  transferred_out: ArrowRightLeft,
};

const ACCESS_ICONS: Readonly<Record<string, LucideIcon>> = {
  "team_member.signed_in": LogIn,
  "team_member.signed_out": LogOut,
  "team_member.device_signed_out": LogOut,
  "team_member.other_devices_signed_out": LogOut,
};

export const SIGNED_IN = "team_member.signed_in";

/** The Type an entry belongs to, as its chip has it. */
export function typeOf(entry: ActivityEntry): Exclude<FeedType, "all"> {
  if (entry.kind === "check_in") return "check_ins";
  return entry.kind === "record" ? AREAS[entry.area].type : "people";
}

export function iconOf(entry: ActivityEntry): LucideIcon {
  if (entry.kind === "check_in") return MapPin;
  if (entry.kind !== "record") return MOVE_ICONS[entry.kind];
  return ACCESS_ICONS[entry.action] ?? AREAS[entry.area].icon;
}

function Person({ children }: { children: ReactNode }) {
  return <strong className="font-semibold">{children}</strong>;
}

/** Distinct people by who did it or was checked in, the first of the day first. */
function peopleIn(
  group: ActivityGroup,
): { id: string; name: string; first: ActivityEntry }[] {
  const people = new Map<string, { name: string; first: ActivityEntry }>();
  for (const entry of [...group.entries].reverse()) {
    const id =
      entry.kind === "check_in" ? entry.person.id : (entry.byId ?? "unknown");
    const name =
      entry.kind === "check_in" ? entry.person.name : (entry.by ?? "Someone");
    if (!people.has(id)) people.set(id, { name, first: entry });
  }
  return [...people].map(([id, person]) => ({ id, ...person }));
}

/** Whose picture a group shows; null when who did it is not known. */
export function faceOf(group: ActivityGroup): string | null {
  const { newest } = group;
  if (newest.kind === "check_in" || isTogether(group))
    return peopleIn(group)[0]?.name ?? null;
  return newest.by;
}

/** Several entries of different people doing one thing. */
export function isTogether(group: ActivityGroup): boolean {
  const { newest } = group;
  if (group.entries.length === 1) return false;
  return (
    newest.kind === "check_in" ||
    (newest.kind === "record" && newest.area === "access")
  );
}

function others(count: number): string {
  return count === 1 ? "1 other" : `${String(count)} others`;
}

function PeopleWords({ group }: { group: ActivityGroup }) {
  const people = peopleIn(group);
  const [first] = people;
  if (first == null) return null;
  return (
    <>
      {first.first.kind === "check_in" ? (
        <CheckInPersonName person={first.first.person} />
      ) : (
        <Person>{first.name}</Person>
      )}
      {people.length === 1 ? null : ` and ${others(people.length - 1)}`}
    </>
  );
}

/** " 3 times" when one person did it over and over. */
function timesOf(group: ActivityGroup): string {
  return group.entries.length > 1 && peopleIn(group).length === 1
    ? ` ${String(group.entries.length)} times`
    : "";
}

function checkInWords(group: ActivityGroup, entry: CheckInEntry): ReactNode {
  return (
    <>
      <PeopleWords group={group} /> {CHECKED[entry.action]}
      {timesOf(group)}
      {!("project" in entry) ? null : entry.project == null ? (
        " without a Project"
      ) : (
        <>
          {" "}
          at <ProjectName project={entry.project} />
        </>
      )}
    </>
  );
}

function moveWords(entry: MoveEntry): ReactNode {
  const who = <EmployeesName employees={entry.employees} />;
  switch (entry.kind) {
    case "employee_added":
      return (
        <>
          added {who} to{" "}
          {"project" in entry ? (
            <ProjectName project={entry.project} />
          ) : (
            "the Project"
          )}
        </>
      );
    case "employee_removed":
      return (
        <>
          removed {who} from{" "}
          {"project" in entry ? (
            <ProjectName project={entry.project} />
          ) : (
            "the Project"
          )}
        </>
      );
    case "employee_transferred":
      return (
        <>
          transferred {who} from <ProjectName project={entry.fromProject} /> to{" "}
          <ProjectName project={entry.toProject} />
        </>
      );
    case "transferred_in":
      return (
        <>
          transferred {who} in from <ProjectName project={entry.fromProject} />
        </>
      );
    case "transferred_out":
      return (
        <>
          transferred {who} out to <ProjectName project={entry.toProject} />
        </>
      );
  }
}

function recordWords(group: ActivityGroup, entry: RecordEntry): ReactNode {
  const { sentence, records } = entry;
  const [only] = records;
  const first = group.entries.at(-1) ?? entry;
  const times = timesChanged(group);
  return (
    <>
      {sentence.lead}
      {sentence.many != null ? (
        <>
          {" "}
          <strong className="font-semibold">{sentence.many}</strong>
        </>
      ) : sentence.named && only != null ? (
        <>
          {" "}
          <Named href={feedRecordHref(only)}>{only.name}</Named>
        </>
      ) : null}
      {sentence.tail === "" ? null : ` ${sentence.tail}`}
      {addedWithSignIn(group) ? " with a sign-in" : null}
      {times === 1
        ? null
        : ` ${String(times)} times ${minutesBetween(first.recordedAt, entry.recordedAt)}`}
      {entry.action === SIGNED_IN && entry.note != null
        ? ` with ${entry.note}`
        : null}
    </>
  );
}

/** What happened, starting with who did it. */
export function GroupWords({ group }: { group: ActivityGroup }) {
  const { newest } = group;
  if (newest.kind === "check_in") return checkInWords(group, newest);
  if (newest.kind === "record" && isTogether(group))
    return (
      <>
        <PeopleWords group={group} /> {newest.sentence.lead}
        {timesOf(group)}
      </>
    );
  return (
    <>
      <Person>{newest.by ?? "Someone"}</Person>{" "}
      {newest.kind === "record"
        ? recordWords(group, newest)
        : moveWords(newest)}
    </>
  );
}

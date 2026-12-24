"use client";

import { MessageCircle } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";

import {
  CheckInPersonName,
  employeePageHref,
  Named,
  ProjectName,
} from "@/app/app/_components/activity/activity-people";
import {
  CheckInPhotoPreview,
  checkInLocation,
  OpenInMaps,
} from "@/app/app/_components/check-in/check-in-entry-parts";
import { formatTime } from "@/app/app/_components/check-in/check-in-format";

import { FeedAvatar } from "./feed-avatar";
import { FeedComments } from "./feed-comments";
import { feedRecordHref } from "./feed-record-links";
import { timeOn, timeRange } from "./feed-time";
import {
  faceOf,
  GroupWords,
  iconOf,
  isTogether,
  SIGNED_IN,
  TYPE_LABELS,
  typeOf,
} from "./feed-words";
import {
  mergedChanges,
  threadEntry,
  type ActivityEntry,
  type ActivityGroup,
  type CheckInEntry,
  type MoveEntry,
  type RecordEntry,
} from "./fold-activity";

/** Names written out before the rest go behind a button. */
const NAMES_SHOWN = 3;
const PHOTOS_SHOWN = 4;

/** "Harish Babu, Chithra Devi and 5 more", which opens to all of them. */
function Names({
  names,
  more = 0,
}: {
  names: readonly { key: string; name: ReactNode }[];
  /** How many there are beyond `names`. */
  more?: number;
}) {
  const [open, setOpen] = useState(false);
  const total = names.length + more;
  const cut = !open && names.length > NAMES_SHOWN;
  const shown = cut ? names.slice(0, NAMES_SHOWN) : names;
  const rest = total - shown.length;
  return (
    <p className="text-sm break-words">
      {shown.map(({ key, name }, index) => (
        <Fragment key={key}>
          {index === 0
            ? null
            : index === shown.length - 1 && rest === 0
              ? " and "
              : ", "}
          {name}
        </Fragment>
      ))}
      {rest === 0 ? null : (
        <>
          {" and "}
          {cut ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={() => {
                setOpen(true);
              }}
            >
              {rest} more
            </Button>
          ) : (
            `${String(rest)} more`
          )}
        </>
      )}
    </p>
  );
}

function CheckInPreview({
  entry,
  timeZone,
  className,
}: {
  entry: CheckInEntry;
  timeZone: string;
  className: string;
}) {
  const place = checkInLocation(entry);
  const did = entry.action === "check_in" ? "checked in" : "checked out";
  const time = formatTime(entry.at, timeZone);
  return (
    <CheckInPhotoPreview
      entryId={entry.entryId}
      hasPhoto={entry.hasPhoto}
      label={`${entry.person.name} ${did} · ${time}`}
      description={
        <span className="inline-flex flex-wrap items-center gap-x-2">
          <span>{place}</span>
          {entry.location == null ? null : (
            <OpenInMaps location={entry.location} />
          )}
        </span>
      }
      className={className}
    />
  );
}

function CheckInBody({
  entry,
  timeZone,
}: {
  entry: CheckInEntry;
  timeZone: string;
}) {
  return (
    <div className="flex items-end gap-3.5">
      <CheckInPreview entry={entry} timeZone={timeZone} className="size-28" />
      <div className="min-w-0 space-y-0.5 text-sm">
        <p
          className={cn(
            "break-words",
            entry.voided != null && "text-muted-foreground line-through",
          )}
        >
          {checkInLocation(entry)}
        </p>
        {entry.location == null ? null : (
          <OpenInMaps location={entry.location} />
        )}
        {entry.voided == null ? null : (
          <p className="text-destructive break-words">
            Voided: {entry.voided.reason}
          </p>
        )}
      </div>
    </div>
  );
}

/** Everyone who checked in together, the first to arrive first. */
function CheckInPhotos({
  entries,
  timeZone,
}: {
  entries: readonly CheckInEntry[];
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  const people = [...entries].reverse();
  const shown = open ? people : people.slice(0, PHOTOS_SHOWN);
  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {shown.map((entry) => (
          <li key={entry.id} className="min-w-0 space-y-1.5 text-xs">
            <CheckInPreview
              entry={entry}
              timeZone={timeZone}
              className="aspect-square size-auto w-full"
            />
            <p className="truncate">
              <CheckInPersonName person={entry.person} />
            </p>
            <p className="text-muted-foreground">
              {formatTime(entry.at, timeZone)}
            </p>
            {entry.fence === "outside" ? (
              <p className="text-destructive">{checkInLocation(entry)}</p>
            ) : null}
          </li>
        ))}
      </ul>
      {shown.length === people.length ? null : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setOpen(true);
          }}
        >
          Show all {people.length}
        </Button>
      )}
    </div>
  );
}

function MoveBody({ entry }: { entry: MoveEntry }) {
  const { employees, remark } = entry;
  const [only] = employees;
  const line =
    employees.length === 1 && only != null
      ? [only.employeeCode, only.role]
          .filter((part) => part != null && part !== "")
          .join(" · ")
      : "";
  if (line === "" && employees.length === 1 && remark == null) return null;
  return (
    <div className="space-y-1.5 text-sm">
      {employees.length > 1 ? (
        <Names
          names={employees.map((employee) => ({
            key: employee.id,
            name: (
              <Named
                href={employee.canOpen ? employeePageHref(employee.id) : null}
              >
                {employee.name}
              </Named>
            ),
          }))}
        />
      ) : line === "" ? null : (
        <p className="text-muted-foreground">{line}</p>
      )}
      {remark == null || remark === "" ? null : <Note>{remark}</Note>}
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm break-words whitespace-pre-wrap">{children}</p>;
}

function ChangeTable({ changes }: { changes: RecordEntry["changed"] }) {
  return (
    <dl className="bg-muted grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 rounded-lg px-3.5 py-2.5 text-sm">
      {changes.map(({ key, label, from, to, shown }) => (
        <Fragment key={key}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words">
            {!shown ? (
              "changed"
            ) : (
              <>
                {from == null ? null : (
                  <>
                    <s className="text-muted-foreground">{from}</s>{" "}
                  </>
                )}
                {to == null ? (
                  "removed"
                ) : from == null ? (
                  to
                ) : (
                  <>
                    <span className="text-muted-foreground">to</span> {to}
                  </>
                )}
              </>
            )}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

function RecordBody({ entries }: { entries: readonly RecordEntry[] }) {
  const [entry] = entries;
  if (entry == null) return null;
  const changes = mergedChanges(entries);
  const several = entry.sentence.many != null && entry.records.length > 0;
  if (changes.length === 0 && !several && entry.note == null) return null;
  return (
    <div className="space-y-2.5">
      {several ? (
        <Names
          names={entry.records.map((record) => ({
            key: record.id,
            name: <Named href={feedRecordHref(record)}>{record.name}</Named>,
          }))}
          more={entry.moreRecords}
        />
      ) : null}
      {changes.length === 0 ? null : <ChangeTable changes={changes} />}
      {entry.note == null ? null : <Note>{entry.note}</Note>}
    </div>
  );
}

/** Who signed in, when several did, with when and on what. */
function SignInNames({
  entries,
  timeZone,
}: {
  entries: readonly RecordEntry[];
  timeZone: string;
}) {
  return (
    <ul className="space-y-1 text-sm">
      {[...entries].reverse().map((entry) => (
        <li key={entry.id} className="break-words">
          {entry.by ?? "Someone"}{" "}
          <span className="text-muted-foreground">
            {[formatTime(entry.recordedAt, timeZone), entry.note]
              .filter((part) => part != null)
              .join(", ")}
          </span>
        </li>
      ))}
    </ul>
  );
}

function isRecord(entry: ActivityEntry): entry is RecordEntry {
  return entry.kind === "record";
}

function isCheckIn(entry: ActivityEntry): entry is CheckInEntry {
  return entry.kind === "check_in";
}

function GroupBody({
  group,
  timeZone,
}: {
  group: ActivityGroup;
  timeZone: string;
}) {
  const { newest, entries } = group;
  if (newest.kind === "check_in")
    return entries.length === 1 ? (
      <CheckInBody entry={newest} timeZone={timeZone} />
    ) : (
      <CheckInPhotos entries={entries.filter(isCheckIn)} timeZone={timeZone} />
    );
  if (newest.kind === "record")
    return <RecordBody entries={entries.filter(isRecord)} />;
  return <MoveBody entry={newest} />;
}

/** "4:12 pm · Materials · Sky Towers". */
function Meta({
  group,
  timeZone,
  inProject,
}: {
  group: ActivityGroup;
  timeZone: string;
  inProject: boolean;
}) {
  const { newest, entries } = group;
  const oldest = entries.at(-1) ?? newest;
  const time = isTogether(group)
    ? timeRange(oldest.recordedAt, newest.recordedAt, timeZone)
    : timeOn(newest.recordedAt, newest.date, timeZone);
  const type = typeOf(newest);
  const device =
    newest.kind === "record" &&
    newest.area === "access" &&
    newest.action !== SIGNED_IN &&
    !isTogether(group)
      ? newest.note
      : null;
  // A check-in is about the person; who recorded it matters when it was not them.
  const recordedBy =
    newest.kind === "check_in" &&
    entries.length === 1 &&
    newest.by != null &&
    newest.byId !== newest.person.userId
      ? newest.by
      : null;
  return (
    <p className="text-muted-foreground text-[13px]">
      <time dateTime={newest.recordedAt}>{time}</time>
      {` · ${inProject && type === "people" ? "Team" : TYPE_LABELS[type]}`}
      {newest.kind === "check_in" &&
      entries.length === 1 &&
      newest.person.role != null
        ? ` · ${newest.person.role}`
        : null}
      {device == null ? null : ` · ${device}`}
      {recordedBy == null ? null : ` · recorded by ${recordedBy}`}
      {inProject ||
      newest.kind !== "record" ||
      newest.project == null ? null : (
        <>
          {" · "}
          <ProjectName project={newest.project} />
        </>
      )}
    </p>
  );
}

/**
 * One thing that happened (ADR CM-0082 §5): who, what, when and where, what
 * changed, and its comments. Work is a card; signing in and passwords are a
 * quiet line, so they do not crowd it out.
 */
export function FeedGroup({
  group,
  timeZone,
  inProject,
}: {
  group: ActivityGroup;
  timeZone: string;
  /** On a Project's Activity, which need not name the Project. */
  inProject: boolean;
}) {
  const { newest, entries } = group;
  const entry = threadEntry(group);
  const { comments } = entry;
  const [writing, setWriting] = useState(false);
  const [names, setNames] = useState(false);
  const quiet = newest.kind === "record" && newest.area === "access";
  const open = writing || comments.count > 0;
  const struck = newest.kind === "check_in" && newest.voided != null;
  const thread = open ? (
    <div className={cn("pt-3.5", quiet ? "" : "border-t")}>
      <FeedComments
        entryId={entry.id}
        comments={comments}
        timeZone={timeZone}
        startWriting={writing}
      />
    </div>
  ) : null;
  return (
    <li
      className={cn(
        "min-w-0 px-4 py-3.5 sm:px-[18px]",
        quiet ? "py-2.5" : "bg-card rounded-xl border sm:py-[18px]",
      )}
    >
      <div className="flex min-w-0 gap-3.5">
        <FeedAvatar name={faceOf(group)} icon={iconOf(newest)} />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p
            className={cn(
              "text-[15px] leading-snug break-words",
              struck && "text-muted-foreground line-through",
            )}
          >
            <GroupWords group={group} />
          </p>
          <Meta group={group} timeZone={timeZone} inProject={inProject} />
          {quiet && isTogether(group) ? (
            names ? (
              <div className="pt-1.5">
                <SignInNames
                  entries={entries.filter(isRecord)}
                  timeZone={timeZone}
                />
              </div>
            ) : (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 text-[13px]"
                onClick={() => {
                  setNames(true);
                }}
              >
                Show names
              </Button>
            )
          ) : null}
        </div>
        {quiet && !open ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Comment"
            className="text-muted-foreground -mr-1.5"
            onClick={() => {
              setWriting(true);
            }}
          >
            <MessageCircle aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <div className="empty:hidden sm:pl-[54px] [&>*]:mt-3.5">
        {quiet ? null : <GroupBody group={group} timeZone={timeZone} />}
        {thread}
        {quiet || open ? null : (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="text-muted-foreground -ml-3"
            onClick={() => {
              setWriting(true);
            }}
          >
            <MessageCircle aria-hidden="true" />
            Comment
          </Button>
        )}
      </div>
    </li>
  );
}

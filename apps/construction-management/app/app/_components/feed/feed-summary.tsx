"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { formatTime } from "@/app/app/_components/check-in/check-in-format";
import { feedSummaryQuery } from "@/src/queries/activity";

import { FeedAvatar } from "./feed-avatar";

function PeopleToday({
  heading,
  people,
  count,
}: {
  heading: string;
  people: readonly { key: string; name: string; line: ReactNode }[];
  count: number;
}) {
  if (people.length === 0) return null;
  return (
    <section aria-label={heading} className="space-y-3.5">
      <h2 className="text-[15px] font-semibold">{heading}</h2>
      <ul className="space-y-3">
        {people.map(({ key, name, line }) => (
          <li key={key} className="flex min-w-0 items-center gap-2.5">
            <FeedAvatar
              name={name}
              className="size-8 [&_[data-slot=avatar-fallback]]:text-[11px]"
            />
            <div className="min-w-0 text-[13px] leading-snug">
              <p className="truncate font-medium">{name}</p>
              <p className="text-muted-foreground truncate">{line}</p>
            </div>
          </li>
        ))}
      </ul>
      {count > people.length ? (
        <p className="text-muted-foreground text-[13px]">
          and {count - people.length} more
        </p>
      ) : null}
    </section>
  );
}

/**
 * Today beside a feed (ADR CM-0082 §7): counts, then who signed in, or on a
 * Project's Activity who checked in. It counts only what the viewer may see.
 */
export function FeedSummary({ projectId }: { projectId: string | null }) {
  const { data } = useSuspenseQuery(feedSummaryQuery(projectId));
  const { timeZone, signedIn, checkedIn } = data;
  const counts = [
    ...(signedIn == null
      ? []
      : [{ label: "Signed in", count: signedIn.count }]),
    ...(checkedIn == null
      ? []
      : [{ label: "Checked in", count: checkedIn.count }]),
    { label: "Changes", count: data.changes },
    { label: "Comments", count: data.comments },
  ];
  return (
    <aside aria-label="Today so far" className="space-y-8">
      <section className="space-y-3.5">
        <h2 className="text-[15px] font-semibold">Today so far</h2>
        <dl className="space-y-3">
          {counts.map(({ label, count }) => (
            <div key={label} className="flex items-baseline justify-between">
              <dt className="text-muted-foreground text-sm">{label}</dt>
              <dd className="text-xl leading-none font-semibold tabular-nums">
                {count.toLocaleString("en-IN")}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      {signedIn == null ? null : (
        <PeopleToday
          heading="Signed in today"
          count={signedIn.count}
          people={signedIn.people.map((one) => ({
            key: one.memberId,
            name: one.name,
            line: [formatTime(one.at, timeZone), one.device]
              .filter((part) => part != null)
              .join(", "),
          }))}
        />
      )}
      {projectId == null || checkedIn == null ? null : (
        <PeopleToday
          heading="Checked in today"
          count={checkedIn.count}
          people={checkedIn.people.map(({ person, at }) => ({
            key: `${person.kind}:${person.id}`,
            name: person.name,
            line: [formatTime(at, timeZone), person.role]
              .filter((part) => part != null)
              .join(", "),
          }))}
        />
      )}
    </aside>
  );
}

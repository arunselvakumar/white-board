"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, CircleCheck, Clock, LogIn, LogOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";

import { formatTime } from "@/app/app/_components/check-in/check-in-format";
import { ownCheckInQuery, type OwnCheckIn } from "@/src/queries/check-ins";

/** Loaded when it is opened: every page has the bar, few open the camera. */
const CheckInCaptureScreen = dynamic(
  () =>
    import("@/app/app/_components/check-in/check-in-capture-screen").then(
      (module) => module.CheckInCaptureScreen,
    ),
  { ssr: false },
);

/** "Checked in" "since 7:53 am", "Checked out" "at 5:02 pm" or "Not checked in". */
function headline({ state, timeZone }: OwnCheckIn): {
  status: string;
  time: string | null;
} {
  if (state.status === "in" && state.since != null)
    return {
      status: "Checked in",
      time: `since ${formatTime(state.since, timeZone)}`,
    };
  if (state.status === "out" && state.since != null)
    return {
      status: "Checked out",
      time: `at ${formatTime(state.since, timeZone)}`,
    };
  return { status: "Not checked in", time: null };
}

/** The Project it is about, when there is only one it can be. */
function placeName(own: OwnCheckIn): string | null {
  if (own.checkedInAt != null) return own.checkedInAt.projectName;
  return own.places.length === 1 ? (own.places[0]?.projectName ?? null) : null;
}

/**
 * The signed-in Employee's own Check In or Check Out (ADR CM-0076): a toast
 * pinned to the top of every page, with no way to close it. It takes its own
 * space, so it covers nothing until the page scrolls under it. On several
 * Projects, Check In asks which one, because that Project's day is what is
 * marked and paid. Nothing shows for someone with nothing to record, while
 * loading or on error.
 */
export function CheckInBar() {
  const { data } = useQuery({ ...ownCheckInQuery, retry: false });
  const own = data?.checkIn ?? null;
  const [capture, setCapture] = useState<{
    employeeId: string;
    projectId: string | null;
  } | null>(null);
  const close = useCallback(() => {
    setCapture(null);
  }, []);

  // The camera screen covers the window; closing it returns focus here.
  const bar = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && capture == null) bar.current?.focus();
    wasOpen.current = capture != null;
  }, [capture]);

  const checkedIn = own?.state.status === "in";
  const Icon = checkedIn ? CircleCheck : Clock;

  return (
    <>
      {own == null ? null : (
        <section
          ref={bar}
          tabIndex={-1}
          data-slot="check-in-bar"
          aria-label="Your check-in"
          className="bg-background sticky top-(--shell-top) z-20 px-3 pt-3 outline-none print:hidden"
        >
          <div className="bg-card flex h-14 items-center gap-3 rounded-2xl border px-3 shadow-md">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-xl max-[22rem]:hidden",
                checkedIn
                  ? "bg-emerald-600/12 text-emerald-700 dark:text-emerald-400"
                  : "bg-chart-4/12 text-chart-4",
              )}
            >
              <Icon className="size-5" />
            </span>
            <CheckInText {...headline(own)} place={placeName(own)} />
            <CheckInAction
              own={own}
              onChoose={(projectId) => {
                setCapture({ employeeId: own.employeeId, projectId });
              }}
            />
          </div>
        </section>
      )}
      {capture == null ? null : (
        <CheckInCaptureScreen
          projectId={capture.projectId}
          kind="employee"
          personId={capture.employeeId}
          backTo="page"
          onBack={close}
          onDone={close}
          self
        />
      )}
    </>
  );
}

/** One line; two on a phone, where a long Project name gives way to the time. */
function CheckInText({
  status,
  time,
  place,
}: {
  status: string;
  time: string | null;
  place: string | null;
}) {
  return (
    <p className="flex min-w-0 flex-1 flex-col text-sm sm:flex-row sm:items-center sm:gap-1">
      <span className="shrink-0 font-semibold">{status}</span>{" "}
      <span className="text-muted-foreground truncate">
        {time == null ? null : <span className="text-foreground">{time}</span>}
        {time == null || place == null ? null : " · "}
        {place}
      </span>
    </p>
  );
}

function CheckInAction({
  own,
  onChoose,
}: {
  own: OwnCheckIn;
  onChoose: (projectId: string | null) => void;
}) {
  const { checkedInAt, places } = own;
  if (checkedInAt != null)
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          onChoose(checkedInAt.projectId);
        }}
      >
        <LogOut aria-hidden="true" className="max-sm:hidden" />
        Check Out
      </Button>
    );
  const [only] = places;
  if (only == null) return null;
  if (places.length === 1)
    return (
      <Button
        type="button"
        onClick={() => {
          onChoose(only.projectId);
        }}
      >
        <LogIn aria-hidden="true" className="max-sm:hidden" />
        Check In
      </Button>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" />}>
        <LogIn aria-hidden="true" className="max-sm:hidden" />
        Check In
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {places.map((place) => (
          <DropdownMenuItem
            key={place.projectId}
            onClick={() => {
              onChoose(place.projectId);
            }}
          >
            <span className="min-w-0 truncate">{place.projectName}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

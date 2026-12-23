import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import {
  CHECK_IN_NAME_SEARCH_MAX,
  CHECK_INS_PATH,
  type ConstructionLabourCheckInEntryResponseModel,
  type ConstructionLabourCheckInPersonResponseModel,
  type GetConstructionLabourCheckInEmployeeDayResponseModel,
  type GetConstructionLabourCheckInPersonResponseModel,
  type GetConstructionLabourOwnCheckInResponseModel,
  type ListConstructionLabourCheckInEntriesResponseModel,
  type ListConstructionLabourCheckInPeopleResponseModel,
  type RecordConstructionLabourCheckInRequestModel,
  type RecordConstructionLabourCheckInResponseModel,
  type VoidConstructionLabourCheckInResponseModel,
} from "@/app/api/construction/labour/attendance/check-ins/check-in-models";

import { apiJson, QueryHttpError } from "./http";
import { LABOUR_ATTENDANCE_KEY } from "./labour-attendance";
import { PROJECT_ACTIVITY_KEY } from "./projects";

export { CHECK_IN_NAME_SEARCH_MAX, CHECK_INS_PATH };

export type CheckInPeople = ListConstructionLabourCheckInPeopleResponseModel;
export type CheckInPerson = ConstructionLabourCheckInPersonResponseModel;
export type CheckInPersonView = GetConstructionLabourCheckInPersonResponseModel;
/** The signed-in Employee's own check-in (ADR CM-0076). */
export type OwnCheckIn = NonNullable<
  GetConstructionLabourOwnCheckInResponseModel["checkIn"]
>;
/** An Employee's entries of one day, and what may be recorded next. */
export type CheckInEmployeeDay =
  GetConstructionLabourCheckInEmployeeDayResponseModel;
export type CheckInEntry = ConstructionLabourCheckInEntryResponseModel;
export type CheckInLogPage = ListConstructionLabourCheckInEntriesResponseModel;
export type CheckInKind = CheckInPerson["kind"];
export type CheckInAction = CheckInEntry["action"];
export type RecordCheckInInput = RecordConstructionLabourCheckInRequestModel;
export type RecordCheckInResult = RecordConstructionLabourCheckInResponseModel;
export type VoidCheckInResult = VoidConstructionLabourCheckInResponseModel;

/** Every Check-In query key starts here. */
export const CHECK_INS_KEY = ["labour", "check-ins"] as const;

export const OWN_CHECK_IN_PATH = `${CHECK_INS_PATH}/me`;

const OWN_CHECK_IN_KEY = [...CHECK_INS_KEY, "me"] as const;

/** Keys of one Project's Check-In reads (null: no Project), for invalidation. */
const projectKeys = {
  people: (projectId: string) =>
    [...CHECK_INS_KEY, "people", projectId] as const,
  person: (projectId: string | null, kind: CheckInKind, personId: string) =>
    [...CHECK_INS_KEY, "person", projectId, kind, personId] as const,
  employeeDay: (projectId: string | null, employeeId: string) =>
    [...CHECK_INS_KEY, "employee-day", projectId, employeeId] as const,
  log: (projectId: string) => [...CHECK_INS_KEY, "log", projectId] as const,
};

function search(params: Record<string, string | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value != null && value.length > 0) query.set(key, value);
  return query.toString();
}

/**
 * The Project's Employees and Vendors with where each stands
 * today. Refreshed every minute and on focus, so a device left open at the
 * gate keeps true states.
 */
export function checkInPeopleQuery(projectId: string) {
  return queryOptions({
    queryKey: projectKeys.people(projectId),
    queryFn: () =>
      apiJson<CheckInPeople>(
        `${CHECK_INS_PATH}/people?${search({ projectId })}`,
      ),
    refetchInterval: 60_000,
    refetchOnWindowFocus: "always",
  });
}

/**
 * The signed-in Employee's own check-in (ADR CM-0076), for the bar on every
 * page. Read again on focus and every five minutes: somebody else may check
 * them in or out, and a day ends while a page stays open.
 */
export const ownCheckInQuery = queryOptions({
  queryKey: OWN_CHECK_IN_KEY,
  queryFn: ({ meta }) =>
    apiJson<GetConstructionLabourOwnCheckInResponseModel>(
      OWN_CHECK_IN_PATH,
      undefined,
      meta,
    ),
  refetchInterval: 5 * 60_000,
  refetchOnWindowFocus: true,
});

/** One person, their state and today's entries: the capture screen. */
export function checkInPersonQuery(
  projectId: string | null,
  kind: CheckInKind,
  personId: string,
) {
  return queryOptions({
    queryKey: projectKeys.person(projectId, kind, personId),
    queryFn: () =>
      apiJson<CheckInPersonView>(
        `${CHECK_INS_PATH}/person?${search({ projectId, kind, personId })}`,
      ),
    // Another device may have checked them in since: read afresh each time.
    staleTime: 0,
  });
}

/** The entries behind one Employee's day at a Project, or under none. */
export function checkInEmployeeDayQuery(
  projectId: string | null,
  employeeId: string,
  date: string,
) {
  return queryOptions({
    queryKey: [...projectKeys.employeeDay(projectId, employeeId), date],
    queryFn: () =>
      apiJson<CheckInEmployeeDay>(
        `${CHECK_INS_PATH}/employee-day?${search({ projectId, employeeId, date })}`,
      ),
    // Another device may have checked them in since: read afresh each time.
    staleTime: 0,
  });
}

export type CheckInLogFilter = {
  projectId: string;
  /** `YYYY-MM-DD`; today (Company time) when null. */
  date: string | null;
  kind: CheckInKind | null;
  q: string;
};

/** A day's entries, newest first, 50 at a time ("Load more"). */
export function checkInLogQuery(filter: CheckInLogFilter) {
  const params = search({
    projectId: filter.projectId,
    date: filter.date,
    kind: filter.kind,
    q: filter.q.trim(),
  });
  return infiniteQueryOptions({
    queryKey: [...projectKeys.log(filter.projectId), params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      apiJson<CheckInLogPage>(
        `${CHECK_INS_PATH}?${pageParam == null ? params : `${params}&${search({ after: pageParam })}`}`,
      ),
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** The photo taken with an entry (Attendance Read). */
export function checkInPhotoUrl(entryId: string): string {
  return `${CHECK_INS_PATH}/${encodeURIComponent(entryId)}/photo`;
}

/** The Employee's or Vendor's photo from their record; 404 when none. */
export function checkInPersonPhotoUrl(
  projectId: string | null,
  kind: CheckInKind,
  personId: string,
): string {
  return `${CHECK_INS_PATH}/people/${kind}/${encodeURIComponent(personId)}/photo?${search({ projectId })}`;
}

function postJson<T>(url: string, body: unknown): Promise<T> {
  return apiJson<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function recordCheckIn(
  input: RecordCheckInInput,
): Promise<RecordCheckInResult> {
  return postJson(CHECK_INS_PATH, input);
}

export function voidCheckIn(input: {
  id: string;
  reason: string;
}): Promise<VoidCheckInResult> {
  return postJson(`${CHECK_INS_PATH}/${encodeURIComponent(input.id)}/void`, {
    reason: input.reason,
  });
}

/**
 * After an entry or a void: the person, the lists and the log of the
 * Project, its Activity, the viewer's own check-in (it may be theirs), and
 * Employee attendance, since an Employee's day follows their entries (ADR
 * CM-0043 §3): the Project's sheet and the company-wide ones.
 */
function invalidateAfter(
  queryClient: QueryClient,
  projectId: string | null,
  person: { kind: CheckInKind; id: string },
) {
  const keys = [
    projectKeys.person(projectId, person.kind, person.id),
    projectKeys.employeeDay(projectId, person.id),
    OWN_CHECK_IN_KEY,
    ...(projectId == null
      ? []
      : [
          projectKeys.people(projectId),
          projectKeys.log(projectId),
          [...PROJECT_ACTIVITY_KEY, projectId],
        ]),
    ...(person.kind === "employee" ? [LABOUR_ATTENDANCE_KEY] : []),
  ];
  return Promise.all(
    keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

/**
 * Records a Check In or Check Out. A refusal (`ALREADY_CHECKED_IN`,
 * `NOT_CHECKED_IN`, …) refreshes the person too, so the screen's default
 * action and "In since" line follow the server.
 */
export function useRecordCheckIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recordCheckIn,
    onSuccess: (_result, input) =>
      invalidateAfter(queryClient, input.projectId, {
        kind: input.kind,
        id: input.personId,
      }),
    onError: (error, input) => {
      if (error instanceof QueryHttpError && error.status < 500)
        void invalidateAfter(queryClient, input.projectId, {
          kind: input.kind,
          id: input.personId,
        });
    },
  });
}

export function useVoidCheckIn(projectId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: voidCheckIn,
    onSuccess: (result) =>
      invalidateAfter(queryClient, projectId, {
        kind: result.entry.kind,
        id: result.entry.personId,
      }),
  });
}

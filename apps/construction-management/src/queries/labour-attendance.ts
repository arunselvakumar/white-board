import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import type { ListConstructionLabourAttendanceRegisterResponseModel } from "@/app/api/construction/labour/attendance/labour/company/register/register-models";
import type {
  ClearConstructionLabourCompanyAttendanceRequestModel,
  ClearConstructionLabourEmployeeAttendanceRequestModel,
  ConstructionLabourEmployeeAttendanceDayResponseModel,
  GetConstructionLabourCompanyAttendanceSheetResponseModel,
  GetConstructionLabourEmployeeAttendanceMonthResponseModel,
  GetConstructionLabourEmployeeAttendanceSheetResponseModel,
  ListConstructionLabourEmployeeAttendanceResponseModel,
  MarkConstructionLabourCompanyAttendanceRequestModel,
  MarkConstructionLabourCompanyAttendanceResponseModel,
  MarkConstructionLabourEmployeeAttendanceRequestModel,
  MarkConstructionLabourEmployeeAttendanceResponseModel,
} from "@/app/api/construction/labour/attendance/labour/labour-attendance-models";

import { apiJson } from "./http";

export type EmployeeAttendanceDay =
  ConstructionLabourEmployeeAttendanceDayResponseModel;
export type EmployeeSheet =
  GetConstructionLabourEmployeeAttendanceSheetResponseModel;
export type EmployeeSheetRow = EmployeeSheet["employees"][number];
export type EmployeeAttendanceMonth =
  GetConstructionLabourEmployeeAttendanceMonthResponseModel;
export type EmployeeAttendanceList =
  ListConstructionLabourEmployeeAttendanceResponseModel;
export type MarkEmployeeDayInput =
  MarkConstructionLabourEmployeeAttendanceRequestModel;
export type ClearEmployeeDayInput =
  ClearConstructionLabourEmployeeAttendanceRequestModel;
/** The company-wide sheet (ADR CM-0057). */
export type CompanySheet =
  GetConstructionLabourCompanyAttendanceSheetResponseModel;
export type MarkCompanyDayInput =
  MarkConstructionLabourCompanyAttendanceRequestModel;
export type ClearCompanyDayInput =
  ClearConstructionLabourCompanyAttendanceRequestModel;
/** The attendance list (ADR CM-0058). */
export type AttendanceRegister =
  ListConstructionLabourAttendanceRegisterResponseModel;
export type AttendanceRegisterRow = AttendanceRegister["items"][number];
export type AttendanceStatus = EmployeeAttendanceDay["status"];

export const LABOUR_ATTENDANCE_API =
  "/api/construction/labour/attendance/labour";

/** Every labour attendance query key starts here. */
export const LABOUR_ATTENDANCE_KEY = ["labour", "labour-attendance"] as const;

function search(params: Record<string, string | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value != null && value.length > 0) query.set(key, value);
  return query.toString();
}

function postJson<T>(url: string, body: unknown): Promise<T> {
  return apiJson<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The marking sheet for a Project and date. */
export function employeeSheetQuery(projectId: string, date: string) {
  return queryOptions({
    queryKey: [...LABOUR_ATTENDANCE_KEY, "sheet", projectId, date],
    queryFn: () =>
      apiJson<EmployeeSheet>(
        `${LABOUR_ATTENDANCE_API}/sheet?${search({ projectId, date })}`,
      ),
  });
}

/** Every Employee's day the viewer may see, at each of their Projects. */
export function companySheetQuery(date: string) {
  return queryOptions({
    queryKey: [...LABOUR_ATTENDANCE_KEY, "company-sheet", date],
    queryFn: () =>
      apiJson<CompanySheet>(
        `${LABOUR_ATTENDANCE_API}/company/sheet?${search({ date })}`,
      ),
  });
}

export type AttendanceRegisterFilter = {
  from: string;
  to: string;
  status: AttendanceStatus | "not_marked" | null;
  /** An id, "none", or null for every one. */
  departmentId: string | null;
  projectId: string | null;
  q: string;
};

function registerParams(filter: AttendanceRegisterFilter): string {
  return search({
    from: filter.from,
    to: filter.to,
    status: filter.status ?? undefined,
    departmentId: filter.departmentId ?? undefined,
    projectId: filter.projectId ?? undefined,
    q: filter.q.trim(),
  });
}

/**
 * The attendance list: a date's Employees, marked or not, or the marked
 * days of a range, 50 at a time ("Load more"). A single date is refreshed
 * every minute, so the list follows the people being checked in.
 */
export function attendanceRegisterQuery(filter: AttendanceRegisterFilter) {
  const params = registerParams(filter);
  return infiniteQueryOptions({
    queryKey: [...LABOUR_ATTENDANCE_KEY, "register", params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      apiJson<AttendanceRegister>(
        `${LABOUR_ATTENDANCE_API}/company/register?${params}${pageParam == null ? "" : `&after=${encodeURIComponent(pageParam)}`}`,
      ),
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: filter.from === filter.to ? 60_000 : false,
  });
}

/** The same list as Excel (Attendance Export). */
export function attendanceRegisterExportUrl(
  filter: AttendanceRegisterFilter,
): string {
  return `${LABOUR_ATTENDANCE_API}/company/register/export?${registerParams(filter)}`;
}

/** The month grid of a Project, or of every Employee (`projectId` null). */
export function employeeAttendanceMonthQuery(
  projectId: string | null,
  month: string,
) {
  return queryOptions({
    queryKey: [...LABOUR_ATTENDANCE_KEY, "month", projectId, month],
    queryFn: () =>
      apiJson<EmployeeAttendanceMonth>(
        projectId == null
          ? `${LABOUR_ATTENDANCE_API}/company/month?${search({ month })}`
          : `${LABOUR_ATTENDANCE_API}/month?${search({ projectId, month })}`,
      ),
  });
}

export type EmployeeAttendanceListFilter = {
  projectId: string;
  from?: string;
  to?: string;
  employeeId?: string;
  status?: string;
  cursor?: { after: string } | { before: string } | null;
};

export function employeeAttendanceListQuery(
  filter: EmployeeAttendanceListFilter,
) {
  const query = search({
    projectId: filter.projectId,
    from: filter.from,
    to: filter.to,
    employeeId: filter.employeeId,
    status: filter.status,
    limit: "25",
    after:
      filter.cursor != null && "after" in filter.cursor
        ? filter.cursor.after
        : undefined,
    before:
      filter.cursor != null && "before" in filter.cursor
        ? filter.cursor.before
        : undefined,
  });
  return queryOptions({
    queryKey: [...LABOUR_ATTENDANCE_KEY, "list", query],
    queryFn: () =>
      apiJson<EmployeeAttendanceList>(`${LABOUR_ATTENDANCE_API}?${query}`),
  });
}

export function markEmployeeDay(
  input: MarkEmployeeDayInput,
): Promise<MarkConstructionLabourEmployeeAttendanceResponseModel> {
  return postJson(`${LABOUR_ATTENDANCE_API}/mark`, input);
}

export function clearEmployeeDay(input: ClearEmployeeDayInput): Promise<void> {
  return postJson(`${LABOUR_ATTENDANCE_API}/clear`, input);
}

export function markCompanyDay(
  input: MarkCompanyDayInput,
): Promise<MarkConstructionLabourCompanyAttendanceResponseModel> {
  return postJson(`${LABOUR_ATTENDANCE_API}/company/mark`, input);
}

export function clearCompanyDay(input: ClearCompanyDayInput): Promise<void> {
  return postJson(`${LABOUR_ATTENDANCE_API}/company/clear`, input);
}

export function setEmployeePaidLeave(input: {
  id: string;
  isPaidLeave: boolean;
  expectedUpdatedAt: string;
}): Promise<EmployeeAttendanceDay> {
  return postJson(
    `${LABOUR_ATTENDANCE_API}/${encodeURIComponent(input.id)}/paid-leave`,
    {
      isPaidLeave: input.isPaidLeave,
      expectedUpdatedAt: input.expectedUpdatedAt,
    },
  );
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: LABOUR_ATTENDANCE_KEY });
}

export function useMarkEmployeeDay() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: markEmployeeDay, onSuccess: invalidate });
}

export function useClearEmployeeDay() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: clearEmployeeDay, onSuccess: invalidate });
}

export function useMarkCompanyDay() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: markCompanyDay, onSuccess: invalidate });
}

export function useClearCompanyDay() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: clearCompanyDay, onSuccess: invalidate });
}

export function useSetEmployeePaidLeave() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: setEmployeePaidLeave,
    onSuccess: invalidate,
  });
}

import { StatusCodes } from "http-status-codes";

import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";

import {
  ClearConstructionLabourCompanyAttendanceRequestModel,
  ClearConstructionLabourEmployeeAttendanceRequestModel,
  ConstructionLabourEmployeeAttendanceDayResponseModel,
  ConstructionLabourEmployeeAttendanceOvertimeResponseModel,
  ConstructionLabourEmployeeAttendanceParamsModel,
  GetConstructionLabourCompanyAttendanceMonthRequestModel,
  GetConstructionLabourCompanyAttendanceSheetRequestModel,
  GetConstructionLabourCompanyAttendanceSheetResponseModel,
  GetConstructionLabourEmployeeAttendanceMonthRequestModel,
  GetConstructionLabourEmployeeAttendanceMonthResponseModel,
  GetConstructionLabourEmployeeAttendanceSheetRequestModel,
  GetConstructionLabourEmployeeAttendanceSheetResponseModel,
  LABOUR_ATTENDANCE_PATH,
  ListConstructionLabourEmployeeAttendanceRequestModel,
  ListConstructionLabourEmployeeAttendanceResponseModel,
  MarkConstructionLabourCompanyAttendanceRequestModel,
  MarkConstructionLabourCompanyAttendanceResponseModel,
  MarkConstructionLabourEmployeeAttendanceRequestModel,
  MarkConstructionLabourEmployeeAttendanceResponseModel,
  SetConstructionLabourEmployeeAttendancePaidLeaveRequestModel,
} from "./labour-attendance-models";

import { XLSX_CONTENT_TYPE } from "@/src/labour/infrastructure/employee-workbook";

import {
  ATTENDANCE_REGISTER_PATH,
  ConstructionLabourAttendanceRegisterRowResponseModel,
  ExportConstructionLabourAttendanceRegisterRequestModel,
  ListConstructionLabourAttendanceRegisterRequestModel,
  ListConstructionLabourAttendanceRegisterResponseModel,
} from "./company/register/register-models";

const LABOUR = ["Construction · Labour"];

const READ_ERRORS = [
  StatusCodes.BAD_REQUEST,
  StatusCodes.UNAUTHORIZED,
  StatusCodes.FORBIDDEN,
  StatusCodes.NOT_FOUND,
];

const WRITE_ERRORS = [
  ...READ_ERRORS,
  StatusCodes.CONFLICT,
  StatusCodes.PAYMENT_REQUIRED,
];

const BASE = LABOUR_ATTENDANCE_PATH;

/** Labour attendance models. */
export const labourAttendanceOpenApiComponents: OpenApiComponents = {
  ConstructionLabourEmployeeAttendanceOvertimeResponseModel,
  ConstructionLabourEmployeeAttendanceDayResponseModel,
  GetConstructionLabourEmployeeAttendanceSheetResponseModel,
  MarkConstructionLabourEmployeeAttendanceRequestModel,
  MarkConstructionLabourEmployeeAttendanceResponseModel,
  ClearConstructionLabourEmployeeAttendanceRequestModel,
  SetConstructionLabourEmployeeAttendancePaidLeaveRequestModel,
  ListConstructionLabourEmployeeAttendanceResponseModel,
  GetConstructionLabourEmployeeAttendanceMonthResponseModel,
  GetConstructionLabourCompanyAttendanceSheetResponseModel,
  MarkConstructionLabourCompanyAttendanceRequestModel,
  MarkConstructionLabourCompanyAttendanceResponseModel,
  ClearConstructionLabourCompanyAttendanceRequestModel,
  ConstructionLabourAttendanceRegisterRowResponseModel,
  ListConstructionLabourAttendanceRegisterResponseModel,
};

/**
 * Labour attendance routes. Menu `labour.attendance`, on the Project; the
 * `company` routes cover every Project the member may open (ADR CM-0057).
 */
export const labourAttendanceOpenApiOperations: OpenApiOperation[] = [
  {
    method: "get",
    path: BASE,
    summary:
      "Marked labour days of a Project, newest date first, by dates, Employee and status (amounts null without Labour Financial)",
    tags: LABOUR,
    query: ListConstructionLabourEmployeeAttendanceRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "A page of labour days",
    successSchema: ListConstructionLabourEmployeeAttendanceResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/sheet`,
    summary:
      "The labour marking sheet for a Project and date: every active Employee on the Project that day, their row and a pre-fill hint",
    tags: LABOUR,
    query: GetConstructionLabourEmployeeAttendanceSheetRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The marking sheet",
    successSchema: GetConstructionLabourEmployeeAttendanceSheetResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "post",
    path: `${BASE}/mark`,
    summary:
      "Mark many Employees' day in one transaction, priced and posted to the labour ledger (EMPLOYEE_INACTIVE, EMPLOYEE_NOT_ON_PROJECT, OVERTIME_ON_ABSENT_DAY, TIMES_NEED_PRESENT, CHECK_IN_REQUIRED, BREAK_TOO_LONG 400; overtime `fromTimes` hours worked out from check-in, check-out and break; ATTENDANCE_CHANGED 409 with details.employeeId; back-dated 403)",
    tags: LABOUR,
    body: MarkConstructionLabourEmployeeAttendanceRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The saved rows",
    successSchema: MarkConstructionLabourEmployeeAttendanceResponseModel,
    errors: WRITE_ERRORS,
  },
  {
    method: "post",
    path: `${BASE}/clear`,
    summary:
      "Clear Labours' marked day: tombstones and ledger reversals, all or none (needs Attendance delete; back-dated edit limit)",
    tags: LABOUR,
    body: ClearConstructionLabourEmployeeAttendanceRequestModel,
    successStatus: StatusCodes.NO_CONTENT,
    successDescription: "Cleared",
    errors: WRITE_ERRORS,
  },
  {
    method: "post",
    path: `${BASE}/{id}/paid-leave`,
    summary:
      "Mark Paid Leave: toggle Paid Leave on an On Leave day and repost its ledger entries (PAID_LEAVE_NEEDS_LEAVE 400)",
    tags: LABOUR,
    params: ConstructionLabourEmployeeAttendanceParamsModel,
    body: SetConstructionLabourEmployeeAttendancePaidLeaveRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The changed day",
    successSchema: ConstructionLabourEmployeeAttendanceDayResponseModel,
    errors: WRITE_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/month`,
    summary:
      "Month grid: Employee × day codes (P/H/A/L/PL/HO) with overtime hours and totals per Employee",
    tags: LABOUR,
    query: GetConstructionLabourEmployeeAttendanceMonthRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The month grid",
    successSchema: GetConstructionLabourEmployeeAttendanceMonthResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/company/sheet`,
    summary:
      "Every Employee's day: a row per Employee at each Project the member may open, and Employees on no Project with Employees Read",
    tags: LABOUR,
    query: GetConstructionLabourCompanyAttendanceSheetRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The company-wide sheet",
    successSchema: GetConstructionLabourCompanyAttendanceSheetResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "post",
    path: `${BASE}/company/mark`,
    summary:
      "Mark Employees at any of their Projects, or under none (`projectId` null), in one transaction (EMPLOYEE_NOT_WITHOUT_PROJECT 400 and the errors of `mark`, with details.employeeId and details.projectId)",
    tags: LABOUR,
    body: MarkConstructionLabourCompanyAttendanceRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "How many days were saved",
    successSchema: MarkConstructionLabourCompanyAttendanceResponseModel,
    errors: WRITE_ERRORS,
  },
  {
    method: "post",
    path: `${BASE}/company/clear`,
    summary:
      "Clear Employees' days at any of their Projects, or under none, all or none (needs Attendance delete; back-dated edit limit)",
    tags: LABOUR,
    body: ClearConstructionLabourCompanyAttendanceRequestModel,
    successStatus: StatusCodes.NO_CONTENT,
    successDescription: "Cleared",
    errors: WRITE_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/company/month`,
    summary:
      "Every Employee's month: Employee × day codes; a date at two Projects counts once, by the better status",
    tags: LABOUR,
    query: GetConstructionLabourCompanyAttendanceMonthRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The month grid",
    successSchema: GetConstructionLabourEmployeeAttendanceMonthResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: ATTENDANCE_REGISTER_PATH,
    summary:
      "The attendance list: on one date every Employee, marked or not; over a range the marked days, newest first. In, Out, how long and where each was recorded, by status, Department, Project and name (DATE_RANGE_INVALID, DATE_RANGE_TOO_LONG 400)",
    tags: LABOUR,
    query: ListConstructionLabourAttendanceRegisterRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The rows and the Departments to filter by",
    successSchema: ListConstructionLabourAttendanceRegisterResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: `${ATTENDANCE_REGISTER_PATH}/export`,
    summary:
      "The attendance list as Excel, every row of the filters (needs Attendance export)",
    tags: LABOUR,
    query: ExportConstructionLabourAttendanceRegisterRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The workbook",
    successBinaryContentTypes: [XLSX_CONTENT_TYPE],
    errors: READ_ERRORS,
  },
];

import { StatusCodes } from "http-status-codes";

import type {
  OpenApiComponents,
  OpenApiOperation,
} from "@/app/api/_lib/openapi";
import { IMAGE_CONTENT_TYPES } from "@/src/shared-kernel/files";

import {
  CHECK_INS_PATH,
  ConstructionLabourCheckInDayResponseModel,
  ConstructionLabourCheckInEntryResponseModel,
  ConstructionLabourCheckInParamsModel,
  ConstructionLabourCheckInPersonPhotoParamsModel,
  ConstructionLabourCheckInPersonResponseModel,
  ConstructionLabourCheckInPlaceResponseModel,
  ConstructionLabourOwnCheckInResponseModel,
  GetConstructionLabourCheckInEmployeeDayRequestModel,
  GetConstructionLabourCheckInEmployeeDayResponseModel,
  GetConstructionLabourCheckInPersonRequestModel,
  GetConstructionLabourCheckInRecordPhotoRequestModel,
  GetConstructionLabourCheckInPersonResponseModel,
  GetConstructionLabourOwnCheckInResponseModel,
  ListConstructionLabourCheckInEntriesRequestModel,
  ListConstructionLabourCheckInEntriesResponseModel,
  ListConstructionLabourCheckInPeopleRequestModel,
  ListConstructionLabourCheckInPeopleResponseModel,
  RecordConstructionLabourCheckInRequestModel,
  RecordConstructionLabourCheckInResponseModel,
  VoidConstructionLabourCheckInRequestModel,
  VoidConstructionLabourCheckInResponseModel,
} from "./check-in-models";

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

const BASE = CHECK_INS_PATH;

/** Check-In models (ADR CM-0043). */
export const checkInOpenApiComponents: OpenApiComponents = {
  ConstructionLabourCheckInPersonResponseModel,
  ConstructionLabourCheckInEntryResponseModel,
  ConstructionLabourCheckInDayResponseModel,
  ConstructionLabourCheckInPlaceResponseModel,
  ConstructionLabourOwnCheckInResponseModel,
  GetConstructionLabourOwnCheckInResponseModel,
  ListConstructionLabourCheckInPeopleResponseModel,
  GetConstructionLabourCheckInPersonResponseModel,
  GetConstructionLabourCheckInEmployeeDayResponseModel,
  ListConstructionLabourCheckInEntriesResponseModel,
  RecordConstructionLabourCheckInRequestModel,
  RecordConstructionLabourCheckInResponseModel,
  VoidConstructionLabourCheckInRequestModel,
  VoidConstructionLabourCheckInResponseModel,
};

/**
 * Check-In routes. Menu `labour.attendance` on the Project; an Employee
 * reads and records themselves without it (ADR CM-0076).
 */
export const checkInOpenApiOperations: OpenApiOperation[] = [
  {
    method: "get",
    path: `${BASE}/me`,
    summary:
      "The signed-in Employee's own check-in: whether they are in, since when and at which Project, and where they may check in today; null when they have nothing to record. Needs no menu",
    tags: LABOUR,
    successStatus: StatusCodes.OK,
    successDescription: "Their own check-in, or null",
    successSchema: GetConstructionLabourOwnCheckInResponseModel,
    errors: [StatusCodes.UNAUTHORIZED, StatusCodes.FORBIDDEN],
  },
  {
    method: "get",
    path: `${BASE}/people`,
    summary:
      "Check-In's find screen: every active Employee on the Project today (any Role) and the Vendors assigned to it, by name, each with where they stand today; the server's time, the time zone and the Site fence",
    tags: LABOUR,
    query: ListConstructionLabourCheckInPeopleRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The three groups",
    successSchema: ListConstructionLabourCheckInPeopleResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/person`,
    summary:
      "One person for the capture screen, with their entries of today and of a still open earlier day, oldest first (EMPLOYEE_INACTIVE, EMPLOYEE_NOT_ON_PROJECT, EMPLOYEE_NOT_WITHOUT_PROJECT without a Project, VENDOR_INACTIVE, VENDOR_NOT_ON_PROJECT 400; EMPLOYEE_NOT_FOUND, VENDOR_NOT_FOUND 404)",
    tags: LABOUR,
    query: GetConstructionLabourCheckInPersonRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The person and their entries",
    successSchema: GetConstructionLabourCheckInPersonResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/employee-day`,
    summary:
      "One Employee's entries of an attendance day, at a Project or under none, oldest first, and what may be recorded next (DATE_INVALID 400)",
    tags: LABOUR,
    query: GetConstructionLabourCheckInEmployeeDayRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The day's entries",
    successSchema: GetConstructionLabourCheckInEmployeeDayResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: BASE,
    summary:
      "The Check-In log: a day's entries newest first, voided ones included, by kind and part of the name, with cursors and a total (DATE_IN_FUTURE 400)",
    tags: LABOUR,
    query: ListConstructionLabourCheckInEntriesRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "A page of entries",
    successSchema: ListConstructionLabourCheckInEntriesResponseModel,
    errors: READ_ERRORS,
  },
  {
    method: "post",
    path: BASE,
    summary:
      "Record a Check In or Check Out with its photo (base64, ≤ 1 MB) and the location when there is one; 200 with `repeated` for the same action within two minutes (nothing written). An Employee's entry marks, re-times or keeps their attendance day in the same transaction (ALREADY_CHECKED_IN, NOT_CHECKED_IN, ATTENDANCE_CHANGED 409; PHOTO_INVALID, PHOTO_TOO_LARGE, LOCATION_INVALID and the person's refusals 400)",
    tags: LABOUR,
    body: RecordConstructionLabourCheckInRequestModel,
    successStatus: StatusCodes.CREATED,
    successDescription:
      "The entry, the person and what it did to an Employee's day",
    successSchema: RecordConstructionLabourCheckInResponseModel,
    errors: WRITE_ERRORS,
  },
  {
    method: "post",
    path: `${BASE}/{id}/void`,
    summary:
      "Void an entry with a reason; an Employee's day is worked out again, and cleared with its wage reversed when Check-In made it and this was its last entry (VOID_REASON_REQUIRED 400; CHECK_IN_ALREADY_VOIDED 409; needs Attendance delete)",
    tags: LABOUR,
    params: ConstructionLabourCheckInParamsModel,
    body: VoidConstructionLabourCheckInRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The voided entry, the person and the day",
    successSchema: VoidConstructionLabourCheckInResponseModel,
    errors: WRITE_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/{id}/photo`,
    summary:
      "The photo taken with an entry (PHOTO_NOT_FOUND 404 once removed after 90 days)",
    tags: LABOUR,
    params: ConstructionLabourCheckInParamsModel,
    successStatus: StatusCodes.OK,
    successDescription: "The image",
    successBinaryContentTypes: [...IMAGE_CONTENT_TYPES],
    errors: READ_ERRORS,
  },
  {
    method: "get",
    path: `${BASE}/people/{kind}/{personId}/photo`,
    summary:
      "The photo on an Employee's or Vendor's record, for someone on the Project (PHOTO_NOT_FOUND 404 when none)",
    tags: LABOUR,
    params: ConstructionLabourCheckInPersonPhotoParamsModel,
    query: GetConstructionLabourCheckInRecordPhotoRequestModel,
    successStatus: StatusCodes.OK,
    successDescription: "The image",
    successBinaryContentTypes: [...IMAGE_CONTENT_TYPES],
    errors: READ_ERRORS,
  },
];

import { z } from "zod";

import type {
  RegisterPage,
  RegisterRecord,
} from "@/src/labour/application/attendance-register";

import { LABOUR_ATTENDANCE_PATH } from "../../labour-attendance-models";

/** The attendance list of All Employees (ADR CM-0058). */
export const ATTENDANCE_REGISTER_PATH = `${LABOUR_ATTENDANCE_PATH}/company/register`;

export const REGISTER_SEARCH_MAX = 100;

const STATUSES = [
  "present",
  "half_day",
  "absent",
  "on_leave",
  "holiday",
] as const;

const idOrNone = z.union([z.uuid(), z.literal("none")]);

const filterFields = {
  /** `YYYY-MM-DD`. The same date twice lists every Employee, marked or not. */
  from: z.iso.date(),
  /** At most 366 days from `from`; a range lists marked days only. */
  to: z.iso.date(),
  /** `not_marked` finds rows on a single date only. */
  status: z.enum([...STATUSES, "not_marked"]).optional(),
  /** `none`: the Employee's Role is under no Department. */
  departmentId: idOrNone.optional(),
  /** `none`: no Project. */
  projectId: idOrNone.optional(),
  /** Part of the name or the Employee Id. */
  q: z.string().trim().max(REGISTER_SEARCH_MAX).optional(),
};

export const ExportConstructionLabourAttendanceRegisterRequestModel =
  z.object(filterFields);

export const ListConstructionLabourAttendanceRegisterRequestModel = z.object({
  ...filterFields,
  /** A range's page size; a single date comes whole. */
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  after: z.uuid().optional(),
});

const ref = z.object({ id: z.string(), name: z.string() });

/** Where a Check In or Check Out with a photo was recorded. */
const recordModel = z.object({
  /** `…/check-ins/{entryId}/photo` serves its photo. */
  entryId: z.uuid(),
  at: z.iso.datetime(),
  /** False once the photo was removed (90 days). */
  hasPhoto: z.boolean(),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      accuracyMetres: z.number().nullable(),
    })
    .nullable(),
  /** Against the Project's Site fence. */
  fence: z.enum(["inside", "outside"]).nullable(),
  metresOutside: z.int().nonnegative().nullable(),
  /** The Company's Branch or Site it was taken at, when inside one. */
  place: z.string().nullable(),
});

export const ConstructionLabourAttendanceRegisterRowResponseModel = z.object({
  employeeId: z.uuid(),
  name: z.string(),
  employeeCode: z.string().nullable(),
  /** Null once the Role was deleted. */
  role: ref.nullable(),
  /** Their Role's Department. */
  department: ref.nullable(),
  /** Null: no Project. */
  project: ref.nullable(),
  /** Rows the Employee has on a single date, one per Project. */
  places: z.int().positive(),
  date: z.iso.date(),
  /** Null: not marked. */
  status: z.enum(STATUSES).nullable(),
  isPaidLeave: z.boolean(),
  isWeeklyHoliday: z.boolean(),
  /** `HH:MM`, Company time, typed or from Check-In. */
  checkIn: z.string().nullable(),
  /** `HH:MM`; at or before `checkIn` is the next day. */
  checkOut: z.string().nullable(),
  breakMinutes: z.int().nullable(),
  /** In to Out, the break included. */
  minutes: z.int().nullable(),
  /** Decimal hours. */
  overtimeHours: z.string(),
  /** Null when that end of the day was typed by hand. */
  recorded: z.object({
    checkIn: recordModel.nullable(),
    checkOut: recordModel.nullable(),
  }),
});

export const ListConstructionLabourAttendanceRegisterResponseModel = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  items: z.array(ConstructionLabourAttendanceRegisterRowResponseModel),
  total: z.int().nonnegative(),
  nextCursor: z.string().nullable(),
  /** The Departments Employees are in, for the filter. */
  departments: z.array(ref),
  /** Attendance Export: the same list as Excel. */
  canExport: z.boolean(),
});

export type ListConstructionLabourAttendanceRegisterResponseModel = z.infer<
  typeof ListConstructionLabourAttendanceRegisterResponseModel
>;

function toRecord(record: RegisterRecord | null) {
  return record == null ? null : { ...record, at: record.at.toISOString() };
}

export function toAttendanceRegisterResponse(
  page: RegisterPage,
  canExport: boolean,
): ListConstructionLabourAttendanceRegisterResponseModel {
  return {
    ...page,
    canExport,
    items: page.items.map((row) => ({
      ...row,
      recorded: {
        checkIn: toRecord(row.recorded.checkIn),
        checkOut: toRecord(row.recorded.checkOut),
      },
    })),
  };
}

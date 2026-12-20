import ExcelJS from "exceljs";

import type {
  RegisterPage,
  RegisterRecord,
  RegisterRow,
} from "../application/attendance-register";
import type { AttendanceStatus } from "../domain/wages";

/** The attendance list as one Excel sheet (ADR CM-0058), without amounts. */

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8EEF7" },
};

const STATUS_WORDS: Record<AttendanceStatus, string> = {
  present: "Present",
  half_day: "Half Day",
  absent: "Absent",
  on_leave: "On Leave",
  holiday: "Holiday",
};

/** In words: the Branch or Site, how far outside, or the coordinates. */
function location(record: RegisterRecord | null): string | null {
  if (record?.location == null) return null;
  if (record.place != null) return record.place;
  const { latitude, longitude } = record.location;
  const point = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return record.fence === "outside"
    ? `${String(record.metresOutside ?? 0)} m outside the site fence (${point})`
    : point;
}

function status(row: RegisterRow): string {
  if (row.status == null) return "Not marked";
  if (row.status === "on_leave" && row.isPaidLeave) return "Paid Leave";
  return STATUS_WORDS[row.status];
}

const COLUMNS: {
  header: string;
  width: number;
  numFmt?: string;
  value: (row: RegisterRow) => string | number | Date | null;
}[] = [
  { header: "Employee", width: 28, value: (row) => row.name },
  { header: "Employee Id", width: 14, value: (row) => row.employeeCode },
  {
    header: "Department",
    width: 24,
    value: (row) => row.department?.name ?? null,
  },
  { header: "Role", width: 20, value: (row) => row.role?.name ?? null },
  {
    header: "Project",
    width: 24,
    value: (row) => row.project?.name ?? "No Project",
  },
  {
    header: "Date",
    width: 12,
    numFmt: "dd-mm-yyyy",
    value: (row) => new Date(`${row.date}T00:00:00.000Z`),
  },
  { header: "Status", width: 12, value: status },
  { header: "Check-In", width: 10, value: (row) => row.checkIn },
  { header: "Check-Out", width: 10, value: (row) => row.checkOut },
  {
    header: "Duration (hours)",
    width: 16,
    numFmt: "0.00",
    value: (row) => (row.minutes == null ? null : row.minutes / 60),
  },
  { header: "Break (min)", width: 12, value: (row) => row.breakMinutes },
  {
    header: "OT Hours",
    width: 10,
    numFmt: "0.00",
    value: (row) => Number(row.overtimeHours),
  },
  {
    header: "Check-In recorded at",
    width: 34,
    value: (row) => location(row.recorded.checkIn),
  },
  {
    header: "Check-Out recorded at",
    width: 34,
    value: (row) => location(row.recorded.checkOut),
  },
];

export async function attendanceRegisterWorkbook(
  page: Pick<RegisterPage, "items">,
): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Construction Management";
  const sheet = workbook.addWorksheet("Attendance");
  COLUMNS.forEach((column, index) => {
    const target = sheet.getColumn(index + 1);
    target.width = column.width;
    if (column.numFmt != null) target.numFmt = column.numFmt;
  });
  const header = sheet.addRow(COLUMNS.map((column) => column.header));
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = HEADER_FILL;
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of page.items)
    sheet.addRow(COLUMNS.map((column) => column.value(row)));
  // A Node Buffer at runtime; exceljs declares its own `Buffer` type.
  const written = (await workbook.xlsx.writeBuffer()) as unknown as Uint8Array;
  return Uint8Array.from(written);
}

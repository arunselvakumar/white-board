-- Attendance under no Project (ADR CM-0057): HRMS → Attendance → All
-- Employees marks an Employee who is on no Project. Every existing day keeps
-- its Project. The live-day index treats null Projects as distinct, so a day
-- under no Project needs an index of its own to stay one per Employee and
-- date. Touches construction_labour only (ADR-0030).

-- AlterTable
ALTER TABLE "construction_labour"."employee_attendance" ALTER COLUMN "project_id" DROP NOT NULL;

-- Partial, so Prisma's schema cannot say it (like employee_attendance_live_day_key).
CREATE UNIQUE INDEX "employee_attendance_live_no_project_key" ON "construction_labour"."employee_attendance"("employee_id", "attendance_date") WHERE "deleted_at" IS NULL AND "project_id" IS NULL;

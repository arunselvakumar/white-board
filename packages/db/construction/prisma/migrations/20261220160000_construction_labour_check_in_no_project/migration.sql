-- Check-In under no Project (ADR CM-0058): an Employee on no Project is
-- checked in with a photo from HRMS → Attendance → All Employees. Every
-- existing entry keeps its Project. Touches construction_labour only
-- (ADR-0030).

-- AlterTable
ALTER TABLE "construction_labour"."check_in_events" ALTER COLUMN "project_id" DROP NOT NULL;

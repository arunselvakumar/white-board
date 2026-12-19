-- Grades and their Levels (ADR CM-0056): the Company's own pay structure,
-- and an optional Grade and Level on each Employee. Every existing Employee
-- stays without one, and nothing else changes. Deleting a Grade or a Level
-- is a soft delete, so the app (not these keys) refuses one with live
-- Employees on it. Touches construction_labour only (ADR-0030).

-- AlterTable
ALTER TABLE "construction_labour"."employees" ADD COLUMN     "grade_id" UUID,
ADD COLUMN     "grade_level_id" UUID;

-- CreateTable
CREATE TABLE "construction_labour"."grades" (
    "id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "name" VARCHAR(20) NOT NULL,
    "description" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),
    "deleted_by" TEXT,

    CONSTRAINT "grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "construction_labour"."grade_levels" (
    "id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "grade_id" UUID NOT NULL,
    "name" VARCHAR(20) NOT NULL,
    "experience" VARCHAR(60),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "grade_levels_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grades_workspace_id_idx" ON "construction_labour"."grades"("workspace_id");

-- CreateIndex
CREATE INDEX "grade_levels_grade_id_idx" ON "construction_labour"."grade_levels"("grade_id");

-- CreateIndex
CREATE UNIQUE INDEX "grade_levels_id_grade_id_key" ON "construction_labour"."grade_levels"("id", "grade_id");

-- CreateIndex
CREATE INDEX "employees_workspace_id_grade_id_idx" ON "construction_labour"."employees"("workspace_id", "grade_id");

-- AddForeignKey
ALTER TABLE "construction_labour"."grade_levels" ADD CONSTRAINT "grade_levels_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "construction_labour"."grades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "construction_labour"."employees" ADD CONSTRAINT "employees_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "construction_labour"."grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "construction_labour"."employees" ADD CONSTRAINT "employees_grade_level_id_grade_id_fkey" FOREIGN KEY ("grade_level_id", "grade_id") REFERENCES "construction_labour"."grade_levels"("id", "grade_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A name is used once among a Company's live Grades, and once among a
-- Grade's live Levels, ignoring case.
CREATE UNIQUE INDEX "grades_live_name_key" ON "construction_labour"."grades"("workspace_id", lower("name")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "grade_levels_live_name_key" ON "construction_labour"."grade_levels"("grade_id", lower("name")) WHERE "deleted_at" IS NULL;

-- The composite key above is not checked while grade_id is null, so a Level
-- without a Grade is refused here.
ALTER TABLE "construction_labour"."employees" ADD CONSTRAINT "employees_grade_level_check" CHECK ("grade_level_id" IS NULL OR "grade_id" IS NOT NULL);

-- Where an Employee worked before joining (ADR CM-0068): a company, a start
-- and an end date per row. Every existing Employee starts with none, and the
-- years typed for them (`experience_years`) stay. Touches
-- construction_labour only (ADR-0030).

-- CreateTable
CREATE TABLE "construction_labour"."employee_experience" (
    "id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "employee_id" UUID NOT NULL,
    "company_name" VARCHAR(100) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,

    CONSTRAINT "employee_experience_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employee_experience_employee_id_idx" ON "construction_labour"."employee_experience"("employee_id");

-- AddForeignKey
ALTER TABLE "construction_labour"."employee_experience" ADD CONSTRAINT "employee_experience_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "construction_labour"."employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "construction_labour"."employee_experience" ADD CONSTRAINT "employee_experience_dates_check" CHECK ("end_date" >= "start_date");

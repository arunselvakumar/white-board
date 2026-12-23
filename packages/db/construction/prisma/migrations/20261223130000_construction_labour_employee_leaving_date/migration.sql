-- An Employee's leaving date (ADR CM-0075): their last day with the Company,
-- given when they are made Inactive. An Active Employee has none.
--
-- Business effect: everyone who is Inactive now gets the day they were last
-- marked inactive (the Company's time zone), from the activity log, but
-- never a day before they joined or before their last attendance. Someone
-- with no such entry stays without a leaving date.
--
-- Changes construction_labour only; reads the activity log and the time zone
-- from construction_organization (ADR-0030).

-- AlterTable
ALTER TABLE "construction_labour"."employees" ADD COLUMN "leaving_date" DATE;

UPDATE "construction_labour"."employees" e
   SET "leaving_date" = GREATEST(
         (last."occurred_at" AT TIME ZONE last."timezone")::date,
         e."joining_date",
         (SELECT max(a."attendance_date")
            FROM "construction_labour"."employee_attendance" a
           WHERE a."employee_id" = e."id"
             AND a."deleted_at" IS NULL))
  FROM (
        SELECT DISTINCT ON (v."workspace_id", v."entity_id")
               v."workspace_id", v."entity_id", v."occurred_at",
               COALESCE(z."name", 'Asia/Kolkata') AS "timezone"
          FROM "construction_organization"."audit_events" v
          LEFT JOIN "construction_organization"."company_profiles" p
            ON p."workspace_id" = v."workspace_id"
          LEFT JOIN pg_timezone_names z ON z."name" = p."timezone"
         WHERE v."entity_type" = 'employee'
           AND v."action" = 'employee.deactivated'
         ORDER BY v."workspace_id", v."entity_id", v."occurred_at" DESC
       ) last
 WHERE last."workspace_id" = e."workspace_id"
   AND last."entity_id" = e."id"::text
   AND NOT e."is_active";

ALTER TABLE "construction_labour"."employees" ADD CONSTRAINT "employees_leaving_date_check" CHECK ("leaving_date" IS NULL OR (NOT "is_active" AND "leaving_date" >= "joining_date"));

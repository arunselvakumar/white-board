-- Every Owner is an Employee on the Owner Role (ADR CM-0061 §4, §5).
--
-- Business effect: each Company's Owner gets an Employee, linked to their
-- sign-in (`team_member_id`), on the Owner Role made two migrations ago:
-- their name, mobile and email; joining date the day their membership was
-- made (India time); a monthly wage of 0, no overtime, 8 hours a day,
-- Sunday off. When a live Employee of the Company with no sign-in already
-- has the Owner's mobile (for example from an Excel import), that Employee
-- becomes the Owner's instead, on the Owner Role, and no second one is made.
-- Each writes an audit event (`employee.owner_linked` / `employee.created`).
--
-- Changes construction_labour only; reads the Owner and the Owner Role from
-- construction_organization (ADR-0030).

CREATE TABLE "migration_owners" (
    "workspace_id" TEXT NOT NULL PRIMARY KEY,
    "member_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "user_id" TEXT,
    "name" TEXT NOT NULL,
    "mobile" TEXT,
    "email" TEXT,
    "joined_on" DATE NOT NULL,
    "employee_id" UUID,
    "made" BOOLEAN NOT NULL DEFAULT false
);

INSERT INTO "migration_owners" ("workspace_id", "member_id", "role_id", "user_id", "name", "mobile", "email", "joined_on")
SELECT DISTINCT ON (m."workspace_id")
       m."workspace_id", m."id", r."id", m."user_id", m."name", m."mobile", m."email",
       (m."created_at" AT TIME ZONE 'Asia/Kolkata')::date
  FROM "construction_organization"."team_members" m
  JOIN "construction_organization"."roles" r
    ON r."workspace_id" = m."workspace_id"
   AND r."is_owner"
   AND r."deleted_at" IS NULL
 WHERE m."is_owner"
   AND m."deleted_at" IS NULL
 ORDER BY m."workspace_id", m."created_at";

-- An Employee who is already the Owner (no sign-in, same mobile): the
-- oldest one, if several.
UPDATE "migration_owners" o
   SET "employee_id" = (
       SELECT e."id" FROM "construction_labour"."employees" e
        WHERE e."workspace_id" = o."workspace_id"
          AND e."deleted_at" IS NULL
          AND e."team_member_id" IS NULL
          AND e."mobile" = o."mobile"
        ORDER BY e."created_at"
        LIMIT 1)
 WHERE o."mobile" IS NOT NULL;

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), o."workspace_id", 'system', 'employee.owner_linked', 'employee', o."employee_id"::text,
       jsonb_build_object('roleId', e."role_id", 'teamMemberId', NULL, 'isActive', e."is_active"),
       jsonb_build_object('roleId', o."role_id", 'teamMemberId', o."member_id", 'isActive', true),
       now()
  FROM "migration_owners" o
  JOIN "construction_labour"."employees" e ON e."id" = o."employee_id";

UPDATE "construction_labour"."employees" e
   SET "role_id" = o."role_id",
       "team_member_id" = o."member_id",
       "is_active" = true,
       "updated_at" = now(),
       "updated_by" = 'system'
  FROM "migration_owners" o
 WHERE e."id" = o."employee_id";

UPDATE "migration_owners"
   SET "employee_id" = gen_random_uuid(),
       "made" = true
 WHERE "employee_id" IS NULL;

INSERT INTO "construction_labour"."employees"
    ("id", "workspace_id", "name", "role_id", "team_member_id", "joining_date", "mobile", "email",
     "wage_type", "wage_per_month", "overtime_wage_per_hour", "working_hours_per_day", "weekly_holidays",
     "is_active", "created_by", "updated_by")
SELECT o."employee_id", o."workspace_id", o."name", o."role_id", o."member_id", o."joined_on", o."mobile", o."email",
       'monthly', 0, 0, 8, ARRAY[0],
       true, COALESCE(o."user_id", 'system'), 'system'
  FROM "migration_owners" o
 WHERE o."made";

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), o."workspace_id", 'system', 'employee.created', 'employee', o."employee_id"::text,
       NULL,
       jsonb_build_object(
         'name', o."name",
         'roleId', o."role_id",
         'teamMemberId', o."member_id",
         'joiningDate', o."joined_on",
         'wageType', 'monthly',
         'wagePerMonth', 0),
       now()
  FROM "migration_owners" o
 WHERE o."made";

DROP TABLE "migration_owners";

-- The default Site Engineer Role is under Project and Execution (ADR
-- CM-0067), in every existing Company. Touches construction_organization
-- only (ADR-0030).
--
-- Business effect: a Project's Teams has a tab for each Role under Project
-- and Execution, so the default Site Engineer Role moves there from Human
-- Resources. A Site Engineer Role an admin already moved to another
-- Department, or to none, and one the Company made itself stay where they
-- are. Its Employees move with it: an Employee's Department is read from
-- their Role. Nobody's access or Projects change.
--
-- Every change writes the audit event the screens write (`role.updated`).

CREATE TABLE "migration_companies" ("workspace_id" TEXT NOT NULL PRIMARY KEY);

INSERT INTO "migration_companies" ("workspace_id")
SELECT DISTINCT "workspace_id" FROM "construction_organization"."team_members";

CREATE TABLE "migration_site_engineer_department" (
    "role_id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "from_department_id" UUID NOT NULL,
    "to_department_id" UUID NOT NULL
);

INSERT INTO "migration_site_engineer_department" ("role_id", "workspace_id", "from_department_id", "to_department_id")
SELECT r."id", r."workspace_id", hr."id", pe."id"
  FROM "construction_organization"."roles" r
  JOIN "migration_companies" c ON c."workspace_id" = r."workspace_id"
  JOIN "construction_organization"."departments" hr
    ON hr."id" = r."department_id"
   AND hr."is_system"
   AND hr."deleted_at" IS NULL
   AND hr."name" = 'Human Resources'
  JOIN "construction_organization"."departments" pe
    ON pe."workspace_id" = r."workspace_id"
   AND pe."is_system"
   AND pe."deleted_at" IS NULL
   AND lower(pe."name") = 'project and execution'
 WHERE r."is_seed"
   AND r."deleted_at" IS NULL
   AND r."name" = 'Site Engineer';

UPDATE "construction_organization"."roles" r
   SET "department_id" = m."to_department_id",
       "updated_at" = now(),
       "updated_by" = 'system'
  FROM "migration_site_engineer_department" m
 WHERE r."id" = m."role_id";

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), m."workspace_id", 'system', 'role.updated', 'role', m."role_id"::text,
       jsonb_build_object('departmentId', m."from_department_id"),
       jsonb_build_object('departmentId', m."to_department_id"),
       now()
  FROM "migration_site_engineer_department" m;

DROP TABLE "migration_site_engineer_department";

DROP TABLE "migration_companies";

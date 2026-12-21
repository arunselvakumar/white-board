-- The Project and Execution Department, and the default Labour Role under
-- it (ADR CM-0065), in every existing Company. Touches
-- construction_organization only (ADR-0030).
--
-- Business effect:
-- 1. Every Company gets the system Department Project and Execution. A
--    Company that already has a live Department of that name (any case)
--    keeps it, marked system, so it can no longer be renamed or deleted.
-- 2. The default Labour Role moves from Human Resources to Project and
--    Execution. A Labour Role an admin already moved to another Department,
--    or one the Company made itself, stays where it is. Its Employees move
--    with it: an Employee's Department is read from their Role.
--
-- Every change writes the audit event the screens write
-- (`department.renamed`, `department.created`, `role.updated`).

-- The Companies. Every Company has a Team Member: its Owner.

CREATE TABLE "migration_companies" ("workspace_id" TEXT NOT NULL PRIMARY KEY);

INSERT INTO "migration_companies" ("workspace_id")
SELECT DISTINCT "workspace_id" FROM "construction_organization"."team_members";

-- 1. Project and Execution.

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), d."workspace_id", 'system', 'department.renamed', 'department', d."id"::text,
       jsonb_build_object('name', d."name", 'isSystem', false),
       jsonb_build_object('name', d."name", 'isSystem', true),
       now()
  FROM "construction_organization"."departments" d
  JOIN "migration_companies" c ON c."workspace_id" = d."workspace_id"
 WHERE d."deleted_at" IS NULL
   AND NOT d."is_system"
   AND lower(d."name") = 'project and execution';

UPDATE "construction_organization"."departments" d
   SET "is_system" = true,
       "updated_at" = now(),
       "updated_by" = 'system'
  FROM "migration_companies" c
 WHERE c."workspace_id" = d."workspace_id"
   AND d."deleted_at" IS NULL
   AND NOT d."is_system"
   AND lower(d."name") = 'project and execution';

CREATE TABLE "migration_project_and_execution" (
    "department_id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL
);

INSERT INTO "migration_project_and_execution" ("department_id", "workspace_id")
SELECT gen_random_uuid(), c."workspace_id"
  FROM "migration_companies" c
 WHERE NOT EXISTS (
       SELECT 1 FROM "construction_organization"."departments" d
        WHERE d."workspace_id" = c."workspace_id"
          AND d."deleted_at" IS NULL
          AND lower(d."name") = 'project and execution');

INSERT INTO "construction_organization"."departments"
    ("id", "workspace_id", "name", "is_system", "created_by", "updated_by")
SELECT m."department_id", m."workspace_id", 'Project and Execution', true, 'system', 'system'
  FROM "migration_project_and_execution" m;

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), m."workspace_id", 'system', 'department.created', 'department', m."department_id"::text,
       NULL,
       jsonb_build_object('name', 'Project and Execution', 'isSystem', true),
       now()
  FROM "migration_project_and_execution" m;

DROP TABLE "migration_project_and_execution";

-- 2. The default Labour Role, from Human Resources to Project and Execution.

CREATE TABLE "migration_labour_department" (
    "role_id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "from_department_id" UUID NOT NULL,
    "to_department_id" UUID NOT NULL
);

INSERT INTO "migration_labour_department" ("role_id", "workspace_id", "from_department_id", "to_department_id")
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
   AND r."name" = 'Labour';

UPDATE "construction_organization"."roles" r
   SET "department_id" = m."to_department_id",
       "updated_at" = now(),
       "updated_by" = 'system'
  FROM "migration_labour_department" m
 WHERE r."id" = m."role_id";

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), m."workspace_id", 'system', 'role.updated', 'role', m."role_id"::text,
       jsonb_build_object('departmentId', m."from_department_id"),
       jsonb_build_object('departmentId', m."to_department_id"),
       now()
  FROM "migration_labour_department" m;

DROP TABLE "migration_labour_department";

DROP TABLE "migration_companies";

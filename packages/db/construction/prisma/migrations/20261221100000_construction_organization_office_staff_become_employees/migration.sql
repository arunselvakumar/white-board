-- Office Staff become Employees; the Owner is an Employee on the Owner Role
-- (ADR CM-0061). Touches construction_organization only (ADR-0030); the
-- next two migrations end the removed members' memberships in `identity`
-- and give every Owner an Employee in `construction_labour`.
--
-- Business effect:
-- 1. Every Company gets the system Department Management. A Company that
--    already has a live Department of that name (any case) keeps it, marked
--    system, so it can no longer be renamed or deleted.
-- 2. Every Company gets the Owner Role under Management: a system Role held
--    only by the Owner's Employee, never given cells. A live Role already
--    named Owner (any case) is renamed "Owner (renamed)" first; its members
--    and cells stay.
-- 3. Office Staff are dropped, as the owner asked: every live Team Member
--    who is neither the Owner nor an Employee's sign-in is removed
--    (`deleted_at`), as an admin's delete on Office Staff did. A
--    `team_member.removed_office_staff` audit event keeps who they were.
--    Their Projects, HRMS records, salary slips and payments stay and show
--    their saved names.
-- 4. `team_members.employee` goes: every live Team Member is now an
--    Employee's sign-in.

-- 1. Management.

ALTER TABLE "construction_organization"."roles" ADD COLUMN "is_owner" BOOLEAN NOT NULL DEFAULT false;

-- One live Owner Role per Company.
CREATE UNIQUE INDEX "roles_live_owner_key" ON "construction_organization"."roles"("workspace_id") WHERE "is_owner" AND "deleted_at" IS NULL;

CREATE TABLE "migration_companies" ("workspace_id" TEXT NOT NULL PRIMARY KEY);

-- Every Company has a Team Member: its Owner.
INSERT INTO "migration_companies" ("workspace_id")
SELECT DISTINCT "workspace_id" FROM "construction_organization"."team_members";

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), d."workspace_id", 'system', 'department.renamed', 'department', d."id"::text,
       jsonb_build_object('name', d."name", 'isSystem', false),
       jsonb_build_object('name', d."name", 'isSystem', true),
       now()
  FROM "construction_organization"."departments" d
 WHERE d."deleted_at" IS NULL
   AND NOT d."is_system"
   AND lower(d."name") = 'management';

UPDATE "construction_organization"."departments"
   SET "is_system" = true,
       "updated_at" = now(),
       "updated_by" = 'system'
 WHERE "deleted_at" IS NULL
   AND NOT "is_system"
   AND lower("name") = 'management';

CREATE TABLE "migration_management" (
    "department_id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL
);

INSERT INTO "migration_management" ("department_id", "workspace_id")
SELECT gen_random_uuid(), c."workspace_id"
  FROM "migration_companies" c
 WHERE NOT EXISTS (
       SELECT 1 FROM "construction_organization"."departments" d
        WHERE d."workspace_id" = c."workspace_id"
          AND d."deleted_at" IS NULL
          AND lower(d."name") = 'management');

INSERT INTO "construction_organization"."departments"
    ("id", "workspace_id", "name", "is_system", "created_by", "updated_by")
SELECT m."department_id", m."workspace_id", 'Management', true, 'system', 'system'
  FROM "migration_management" m;

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), m."workspace_id", 'system', 'department.created', 'department', m."department_id"::text,
       NULL,
       jsonb_build_object('name', 'Management', 'isSystem', true),
       now()
  FROM "migration_management" m;

DROP TABLE "migration_management";

-- 2. The Owner Role.

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), r."workspace_id", 'system', 'role.updated', 'role', r."id"::text,
       jsonb_build_object('name', r."name"),
       jsonb_build_object('name', 'Owner (renamed)'),
       now()
  FROM "construction_organization"."roles" r
 WHERE r."deleted_at" IS NULL
   AND lower(r."name") = 'owner';

UPDATE "construction_organization"."roles"
   SET "name" = 'Owner (renamed)',
       "updated_at" = now(),
       "updated_by" = 'system'
 WHERE "deleted_at" IS NULL
   AND lower("name") = 'owner';

CREATE TABLE "migration_owner_roles" (
    "role_id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "department_id" UUID NOT NULL
);

INSERT INTO "migration_owner_roles" ("role_id", "workspace_id", "department_id")
SELECT gen_random_uuid(), c."workspace_id", d."id"
  FROM "migration_companies" c
  JOIN "construction_organization"."departments" d
    ON d."workspace_id" = c."workspace_id"
   AND d."deleted_at" IS NULL
   AND d."is_system"
   AND lower(d."name") = 'management';

INSERT INTO "construction_organization"."roles"
    ("id", "workspace_id", "name", "description", "is_seed", "is_owner", "department_id", "created_by", "updated_by")
SELECT m."role_id", m."workspace_id", 'Owner',
       'The Owner of the Company. They can do everything, whatever this Role holds.',
       true, true, m."department_id", 'system', 'system'
  FROM "migration_owner_roles" m;

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), m."workspace_id", 'system', 'role.created', 'role', m."role_id"::text,
       NULL,
       jsonb_build_object(
         'name', 'Owner',
         'isOwner', true,
         'departmentId', m."department_id",
         'permissions', '{}'::jsonb),
       now()
  FROM "migration_owner_roles" m;

DROP TABLE "migration_owner_roles";
DROP TABLE "migration_companies";

-- 3. Office Staff go.

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), m."workspace_id", 'system', 'team_member.removed_office_staff', 'team_member', m."id"::text,
       jsonb_build_object(
         'name', m."name",
         'mobile', m."mobile",
         'email', m."email",
         'userId', m."user_id",
         'roleId', m."role_id",
         'role', r."name",
         'memberType', m."member_type",
         'status', m."status"),
       NULL,
       now()
  FROM "construction_organization"."team_members" m
  LEFT JOIN "construction_organization"."roles" r ON r."id" = m."role_id"
 WHERE m."deleted_at" IS NULL
   AND NOT m."is_owner"
   AND NOT m."employee";

UPDATE "construction_organization"."team_members"
   SET "deleted_at" = now(),
       "updated_at" = now(),
       "updated_by" = 'system'
 WHERE "deleted_at" IS NULL
   AND NOT "is_owner"
   AND NOT "employee";

-- 4. The flag.

ALTER TABLE "construction_organization"."team_members" DROP COLUMN "employee";

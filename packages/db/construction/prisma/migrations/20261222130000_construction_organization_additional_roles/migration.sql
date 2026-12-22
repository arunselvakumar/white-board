-- A sign-in may hold several Roles (ADR CM-0070).
--
-- Business effect: none until an admin gives someone a second Role. The Role
-- each sign-in has stays in `role_id`, untouched, as their main Role; the
-- Roles they hold besides it go in the new column, empty for everyone. So
-- there is nothing to copy, and the version of the app still running while
-- this is applied keeps reading and writing `role_id` as before.
--
-- Changes construction_organization only (ADR-0030).

ALTER TABLE "construction_organization"."team_members"
    ADD COLUMN "additional_role_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

-- A Role is held once. True for a null `role_id` (the Owner) as well.
ALTER TABLE "construction_organization"."team_members"
    ADD CONSTRAINT "team_members_additional_roles_exclude_main"
    CHECK ("role_id" <> ALL ("additional_role_ids"));

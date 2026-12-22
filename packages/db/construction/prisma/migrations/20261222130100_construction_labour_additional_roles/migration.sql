-- An Employee may hold several Roles (ADR CM-0070).
--
-- Business effect: none until an admin gives someone a second Role. Every
-- Employee keeps the Role they have in `role_id`, untouched, as their main
-- Role; the Roles they hold besides it go in the new column, empty for
-- everyone.
--
-- Changes construction_labour only (ADR-0030).

ALTER TABLE "construction_labour"."employees"
    ADD COLUMN "additional_role_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

ALTER TABLE "construction_labour"."employees"
    ADD CONSTRAINT "employees_additional_roles_exclude_main"
    CHECK ("role_id" <> ALL ("additional_role_ids"));
